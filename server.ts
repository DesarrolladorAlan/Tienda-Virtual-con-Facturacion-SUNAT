import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { storeDb } from './server/db';
import { padCorrelativo } from './server/sunat';
import {
  ORDER_STATUS_META,
  type DeliveryType,
  type OrderStatus,
  type PaymentMethod,
  type SunatCompType,
  type SunatDocType,
  type SunatReceiptType,
} from './src/types';

dotenv.config();

const PORT = 3000;
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Ephemeral in-memory admin sessions (server-authoritative Bearer tokens)
const activeSessions = new Map<string, { expiresAt: number }>();
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function issueSessionToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.set(token, { expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Acceso restringido. Inicia sesión como administrador.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const session = activeSessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    activeSessions.delete(token);
    res.status(401).json({ error: 'Tu sesión expiró. Vuelve a iniciar sesión.' });
    return;
  }
  next();
}

function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/uploads/')) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const ALLOWED_IMAGE_MIMES = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_IMAGE_MIMES.get(file.mimetype);
      if (!ext) {
        cb(new Error('Formato no permitido. Usa JPG, PNG o WebP.'), '');
        return;
      }
      const uniqueName = `prod_${crypto.randomBytes(12).toString('hex')}${ext}`;
      cb(null, uniqueName);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten imágenes JPG, PNG o WebP.'));
    }
  },
});

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Serve uploaded seller product photos safely
  app.use('/uploads', express.static(UPLOADS_DIR, { dotfiles: 'deny', index: false }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const broadcastEvent = (
    event: string,
    payload: unknown,
    notification?: {
      id: string;
      title: string;
      body: string;
      trackingCode?: string;
      type: 'order' | 'shipping' | 'catalog';
      timestamp: string;
    }
  ) => {
    const message = JSON.stringify({ event, payload, notification });
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  };

  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ event: 'ws:connected', payload: { ok: true } }));
  });

  // ---------------------------------------------------------------------------
  // Admin Auth Routes (First-Run Setup or Env Passcode Override)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/status', (_req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const storedHash = storeDb.getSetting('admin_password_hash');
    res.json({
      envConfigured: envPasscode.length > 0,
      needsSetup: envPasscode.length === 0 && !storedHash,
    });
  });

  app.post('/api/admin/setup', (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      res.status(409).json({
        error: 'La contraseña de administrador está configurada mediante variable de entorno.',
      });
      return;
    }
    const existingHash = storeDb.getSetting('admin_password_hash');
    if (existingHash) {
      res.status(409).json({ error: 'El acceso administrador ya fue configurado.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (password.length < 6) {
      res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
      return;
    }
    storeDb.setSetting('admin_password_hash', hashPassword(password));
    const token = issueSessionToken();
    res.status(201).json({ token });
  });

  app.post('/api/admin/login', (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (!password) {
      res.status(400).json({ error: 'Ingresa tu contraseña de administrador.' });
      return;
    }

    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      if (!timingSafeStringEqual(password, envPasscode)) {
        res.status(401).json({ error: 'Contraseña incorrecta.' });
        return;
      }
      res.json({ token: issueSessionToken() });
      return;
    }

    const storedHash = storeDb.getSetting('admin_password_hash');
    if (!storedHash) {
      res.status(400).json({ error: 'Primero configura tu contraseña de administrador.' });
      return;
    }
    if (!verifyPassword(password, storedHash)) {
      res.status(401).json({ error: 'Contraseña incorrecta.' });
      return;
    }
    res.json({ token: issueSessionToken() });
  });

  app.post('/api/admin/logout', (req, res) => {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      activeSessions.delete(header.slice('Bearer '.length).trim());
    }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Public Storefront Routes
  // ---------------------------------------------------------------------------
  app.get('/api/products', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : undefined;
    res.json(storeDb.listProducts({ q, category, sort }));
  });

  app.get('/api/products/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID de producto inválido.' });
      return;
    }
    const product = storeDb.getProductById(id);
    if (!product) {
      res.status(404).json({ error: 'Producto no encontrado.' });
      return;
    }
    res.json(product);
  });

  app.get('/api/locales', (_req, res) => {
    res.json(storeDb.listLocales());
  });

  app.get('/api/emisor', (_req, res) => {
    res.json(storeDb.getEmisor());
  });

  app.get('/api/orders/recent-demo', (_req, res) => {
    res.json(storeDb.listRecentTrackingSummaries());
  });

  app.get('/api/orders/track/:code', (req, res) => {
    const code = String(req.params.code || '').trim();
    if (!code || code.length > 40) {
      res.status(400).json({ error: 'Código de seguimiento inválido.' });
      return;
    }
    const order = storeDb.getOrderByTrackingCode(code);
    if (!order) {
      res.status(404).json({ error: `No encontramos ningún pedido con el código "${code}".` });
      return;
    }
    res.json(order);
  });

  app.post('/api/orders', (req, res) => {
    try {
      const body = req.body || {};
      const customerName = String(body.customerName || '').trim();
      const customerEmail = String(body.customerEmail || '').trim();
      const customerPhone = String(body.customerPhone || '').trim();
      const receiptType = (['01', '03'].includes(String(body.receiptType))
        ? String(body.receiptType)
        : '03') as SunatReceiptType;
      const docType = (['1', '6', '4'].includes(String(body.docType))
        ? String(body.docType)
        : receiptType === '01'
          ? '6'
          : '1') as SunatDocType;
      const docNumber = String(body.docNumber || '').replace(/\s+/g, '').trim();
      const businessName = String(body.businessName || customerName).trim();
      const deliveryType = (['LOCAL', 'DELIVERY'].includes(String(body.deliveryType))
        ? String(body.deliveryType)
        : 'DELIVERY') as DeliveryType;
      const pickupLocalId =
        body.pickupLocalId !== null && body.pickupLocalId !== undefined && body.pickupLocalId !== ''
          ? Number(body.pickupLocalId)
          : null;
      const shippingAddress = String(body.shippingAddress || '').trim();
      const shippingDistrict = String(body.shippingDistrict || '').trim();
      const shippingReference = String(body.shippingReference || '').trim();
      const paymentMethod = String(body.paymentMethod || '') as PaymentMethod;
      const paymentDetails = String(body.paymentDetails || '').trim().slice(0, 140);
      const paymentMode = (['full', 'partial', 'cod'].includes(String(body.paymentMode))
        ? String(body.paymentMode)
        : paymentMethod === 'contra_entrega'
          ? 'cod'
          : 'full') as 'full' | 'partial' | 'cod';
      const upfrontAmount =
        body.upfrontAmount !== undefined && body.upfrontAmount !== null
          ? Number(body.upfrontAmount)
          : undefined;
      const items = Array.isArray(body.items) ? body.items : [];

      if (!customerName || !customerEmail || !customerPhone) {
        res.status(400).json({ error: 'Completa tus datos de contacto obligatorios.' });
        return;
      }

      if (receiptType === '01') {
        if (docType !== '6' || !/^(10|20)\d{9}$/.test(docNumber)) {
          res.status(400).json({
            error: 'Para Factura Electrónica (01) ingresa un RUC válido de 11 dígitos (10... o 20...).',
          });
          return;
        }
        if (!businessName) {
          res.status(400).json({ error: 'Ingresa la Razón Social de la empresa para la Factura.' });
          return;
        }
      } else {
        if (!docNumber || docNumber.length < 8) {
          res.status(400).json({
            error: 'Ingresa un número de DNI (8 dígitos) o documento válido para tu Boleta.',
          });
          return;
        }
      }

      if (deliveryType === 'DELIVERY' && (!shippingAddress || !shippingDistrict)) {
        res.status(400).json({ error: 'Completa la dirección y distrito de entrega.' });
        return;
      }
      if (deliveryType === 'LOCAL' && (!pickupLocalId || !Number.isInteger(pickupLocalId))) {
        res.status(400).json({ error: 'Selecciona la tienda o almacén donde recogerás tu pedido.' });
        return;
      }

      if (!['visa', 'credito', 'yape', 'plin', 'contra_entrega'].includes(paymentMethod)) {
        res.status(400).json({ error: 'Método de pago no válido.' });
        return;
      }

      if (items.length === 0) {
        res.status(400).json({ error: 'Tu carrito está vacío.' });
        return;
      }

      const order = storeDb.createOrder({
        customerName,
        customerEmail,
        customerPhone,
        receiptType,
        docType,
        docNumber,
        businessName,
        deliveryType,
        pickupLocalId,
        shippingAddress,
        shippingDistrict,
        shippingReference,
        paymentMethod,
        paymentDetails: paymentDetails || 'Pago verificado',
        paymentMode,
        upfrontAmount,
        items: items.map((it: { productId: number; variant?: string; quantity: number }) => ({
          productId: Number(it.productId),
          variant: String(it.variant || ''),
          quantity: Number(it.quantity || 1),
        })),
      });

      const notifSummary =
        order.balanceDueOnDelivery > 0
          ? order.paidUpfront > 0
            ? `Adelanto S/ ${order.paidUpfront.toFixed(2)} · Saldo contra entrega S/ ${order.balanceDueOnDelivery.toFixed(2)}.`
            : `Pago 100% contra entrega al recibir: S/ ${order.balanceDueOnDelivery.toFixed(2)}.`
          : `Pago total S/ ${order.total.toFixed(2)} (${order.paymentDetails}).`;

      broadcastEvent('order:created', order, {
        id: `notif_${crypto.randomBytes(6).toString('hex')}`,
        title: `Nuevo pedido ${order.trackingCode}`,
        body: `${order.customerName} · ${notifSummary}`,
        trackingCode: order.trackingCode,
        type: 'order',
        timestamp: new Date().toISOString(),
      });

      res.status(201).json(order);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo procesar el pedido.';
      res.status(400).json({ error: message });
    }
  });

  // ---------------------------------------------------------------------------
  // Protected Seller / Admin Routes
  // ---------------------------------------------------------------------------
  app.post('/api/upload', requireAdmin, (req, res) => {
    upload.single('image')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Error al subir la imagen.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No se recibió ningún archivo de imagen.' });
        return;
      }
      const resolved = path.resolve(req.file.path);
      if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Ruta de archivo inválida.' });
        return;
      }
      res.status(201).json({ imageUrl: `/uploads/${req.file.filename}` });
    });
  });

  app.post('/api/products', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      const name = String(b.name || '').trim();
      const brand = String(b.brand || 'Mercova').trim();
      const category = String(b.category || 'Accesorios').trim();
      const description = String(b.description || '').trim();
      const price = Number(b.price);
      const compareAtPrice =
        b.compareAtPrice !== null && b.compareAtPrice !== undefined && b.compareAtPrice !== ''
          ? Number(b.compareAtPrice)
          : null;
      const stock = Math.max(0, Math.floor(Number(b.stock ?? 0)));
      const imageUrl = String(b.imageUrl || '').trim();
      const shippingLabel = String(b.shippingLabel || 'Envío gratis 24h').trim();
      const sku =
        String(b.sku || '').trim() || `MRV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const specs = Array.isArray(b.specs)
        ? b.specs.map((s: unknown) => String(s).trim()).filter(Boolean)
        : [];
      const variants = Array.isArray(b.variants)
        ? b.variants.map((v: unknown) => String(v).trim()).filter(Boolean)
        : ['Estándar'];

      if (!name || !description || !Number.isFinite(price) || price <= 0) {
        res.status(400).json({ error: 'Ingresa nombre, descripción y un precio válido.' });
        return;
      }
      if (!imageUrl || !isSafeImageUrl(imageUrl)) {
        res.status(400).json({ error: 'Sube una imagen o proporciona una URL válida (https).' });
        return;
      }

      const product = storeDb.createProduct({
        sku,
        name,
        brand,
        category,
        description,
        price,
        compareAtPrice:
          compareAtPrice && Number.isFinite(compareAtPrice) && compareAtPrice > price
            ? compareAtPrice
            : null,
        stock,
        imageUrl,
        shippingLabel,
        specs: specs.length > 0 ? specs : ['Garantía oficial en tienda', 'Empaque sellado de fábrica'],
        variants: variants.length > 0 ? variants : ['Estándar'],
        featured: Boolean(b.featured),
      });

      broadcastEvent('product:created', product, {
        id: `notif_${crypto.randomBytes(6).toString('hex')}`,
        title: 'Nuevo producto publicado',
        body: `${product.name} ya está disponible en la tienda por S/ ${product.price.toFixed(2)}.`,
        type: 'catalog',
        timestamp: new Date().toISOString(),
      });

      res.status(201).json(product);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo crear el producto.';
      res.status(400).json({ error: message });
    }
  });

  app.put('/api/products/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const b = req.body || {};
    if (b.imageUrl && !isSafeImageUrl(String(b.imageUrl))) {
      res.status(400).json({ error: 'URL de imagen inválida.' });
      return;
    }

    try {
      const updated = storeDb.updateProduct(id, {
        sku: b.sku !== undefined ? String(b.sku).trim() : undefined,
        name: b.name !== undefined ? String(b.name).trim() : undefined,
        brand: b.brand !== undefined ? String(b.brand).trim() : undefined,
        category: b.category !== undefined ? String(b.category).trim() : undefined,
        description: b.description !== undefined ? String(b.description).trim() : undefined,
        price: b.price !== undefined ? Number(b.price) : undefined,
        compareAtPrice:
          b.compareAtPrice !== undefined
            ? b.compareAtPrice === null || b.compareAtPrice === ''
              ? null
              : Number(b.compareAtPrice)
            : undefined,
        stock: b.stock !== undefined ? Math.max(0, Math.floor(Number(b.stock))) : undefined,
        imageUrl: b.imageUrl !== undefined ? String(b.imageUrl).trim() : undefined,
        shippingLabel: b.shippingLabel !== undefined ? String(b.shippingLabel).trim() : undefined,
        specs: Array.isArray(b.specs)
          ? b.specs.map((s: unknown) => String(s).trim()).filter(Boolean)
          : undefined,
        variants: Array.isArray(b.variants)
          ? b.variants.map((v: unknown) => String(v).trim()).filter(Boolean)
          : undefined,
        featured: b.featured !== undefined ? Boolean(b.featured) : undefined,
      });

      if (!updated) {
        res.status(404).json({ error: 'Producto no encontrado.' });
        return;
      }

      broadcastEvent('product:updated', updated);
      res.json(updated);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo actualizar el producto.';
      res.status(400).json({ error: message });
    }
  });

  app.delete('/api/products/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const deleted = storeDb.deleteProduct(id);
    if (!deleted) {
      res.status(404).json({ error: 'Producto no encontrado.' });
      return;
    }
    broadcastEvent('product:deleted', { id });
    res.json({ ok: true, id });
  });

  app.get('/api/admin/orders', requireAdmin, (_req, res) => {
    res.json(storeDb.listOrders());
  });

  app.patch('/api/admin/orders/:id/status', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const status = String(req.body?.status || '') as OrderStatus;
    if (!Number.isInteger(id) || id <= 0 || !(status in ORDER_STATUS_META)) {
      res.status(400).json({ error: 'Estado o ID de pedido inválido.' });
      return;
    }
    const meta = ORDER_STATUS_META[status];
    const title = String(req.body?.title || meta.defaultTitle).trim();
    const location = String(req.body?.location || meta.defaultLocation).trim();
    const description = String(
      req.body?.description || `Actualización en vivo: ${meta.label}.`
    ).trim();
    const courier = String(req.body?.courier || 'Mercova Express GPS').trim();

    const updated = storeDb.updateOrderStatus(id, {
      status,
      title,
      location,
      description,
      courier,
      progressPercent: meta.progress,
    });

    if (!updated) {
      res.status(404).json({ error: 'Pedido no encontrado.' });
      return;
    }

    broadcastEvent('order:updated', updated, {
      id: `notif_${crypto.randomBytes(6).toString('hex')}`,
      title: `Envío ${updated.trackingCode}: ${meta.label}`,
      body: `${title} · ${location}`,
      trackingCode: updated.trackingCode,
      type: 'shipping',
      timestamp: new Date().toISOString(),
    });

    res.json(updated);
  });

  app.get('/api/admin/stats', requireAdmin, (_req, res) => {
    res.json(storeDb.getStats());
  });

  // ---------------------------------------------------------------------------
  // SUNAT Electronic Billing Routes (Proforma -> Factura/Boleta, GRE 09, NC 07)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/emisor', requireAdmin, (_req, res) => {
    res.json(storeDb.getEmisor());
  });

  app.put('/api/admin/emisor', requireAdmin, (req, res) => {
    try {
      const updated = storeDb.updateEmisor(req.body || {});
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Datos de emisor inválidos.' });
    }
  });

  app.get('/api/admin/series', requireAdmin, (req, res) => {
    const tipocomp = typeof req.query.tipocomp === 'string' ? (req.query.tipocomp as SunatCompType) : undefined;
    res.json(storeDb.listSeries(tipocomp));
  });

  app.get('/api/admin/ubigeos', requireAdmin, (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json(storeDb.searchUbigeos(q));
  });

  app.patch('/api/admin/orders/:id/verify-payment', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID de pedido inválido.' });
      return;
    }
    const verified = req.body?.verified !== undefined ? Boolean(req.body.verified) : true;
    const updated = storeDb.verifyOrderPayment(id, verified);
    if (!updated) {
      res.status(404).json({ error: 'Pedido no encontrado.' });
      return;
    }
    broadcastEvent('order:updated', updated);
    res.json(updated);
  });

  app.post('/api/admin/orders/:id/emit-sunat', requireAdmin, (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID de proforma inválido.' });
        return;
      }
      const b = req.body || {};
      const tipocomp = b.tipocomp === '01' ? '01' : b.tipocomp === '03' ? '03' : null;
      if (!tipocomp) {
        res.status(400).json({ error: 'Selecciona Factura (01) o Boleta (03).' });
        return;
      }

      const result = storeDb.emitComprobanteFromProforma(id, {
        tipocomp,
        idserie: b.idserie ? Number(b.idserie) : null,
        docType: b.docType ? (String(b.docType) as SunatDocType) : undefined,
        docNumber: b.docNumber !== undefined ? String(b.docNumber) : undefined,
        businessName: b.businessName !== undefined ? String(b.businessName) : undefined,
      });

      const docLabel = tipocomp === '01' ? 'Factura Electrónica' : 'Boleta de Venta';
      const code = `${result.comprobante.serie}-${padCorrelativo(result.comprobante.correlativo)}`;

      broadcastEvent('order:updated', result.proforma, {
        id: `notif_${crypto.randomBytes(6).toString('hex')}`,
        title: `${docLabel} ${code} emitida`,
        body: `Comprobante generado para ${result.comprobante.businessName || result.comprobante.customerName}.`,
        trackingCode: result.proforma.trackingCode,
        type: 'order',
        timestamp: new Date().toISOString(),
      });

      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo emitir el comprobante SUNAT.',
      });
    }
  });

  app.get('/api/admin/guias', requireAdmin, (_req, res) => {
    res.json(storeDb.listGuias());
  });

  app.post('/api/admin/guias', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      const guia = storeDb.createGuiaRemision({
        idserie: b.idserie ? Number(b.idserie) : null,
        fechaTraslado: String(b.fechaTraslado || ''),
        codmotivo: String(b.codmotivo || '01'),
        modalidadTransporte: b.modalidadTransporte === 'PUBLICO' ? 'PUBLICO' : 'PRIVADO',
        pesoTotal: Number(b.pesoTotal),
        unidadPeso: b.unidadPeso === 'TNE' ? 'TNE' : 'KGM',
        numBultos: b.numBultos ? Number(b.numBultos) : null,
        tipodocDestinatario: (String(b.tipodocDestinatario || '6') as SunatDocType),
        rucDestinatario: String(b.rucDestinatario || ''),
        razonSocialDestinatario: String(b.razonSocialDestinatario || ''),
        direccionDestinatario: String(b.direccionDestinatario || ''),
        ubigeoPartida: String(b.ubigeoPartida || ''),
        direccionPartida: String(b.direccionPartida || ''),
        ubigeoLlegada: String(b.ubigeoLlegada || ''),
        direccionLlegada: String(b.direccionLlegada || ''),
        docReferenciaTipo: String(b.docReferenciaTipo || ''),
        docReferenciaSerie: String(b.docReferenciaSerie || ''),
        docReferenciaNumero: b.docReferenciaNumero ? Number(b.docReferenciaNumero) : null,
        vehiculoPlaca: String(b.vehiculoPlaca || ''),
        conductorTipoDoc: String(b.conductorTipoDoc || '1'),
        conductorNroDoc: String(b.conductorNroDoc || ''),
        conductorNombre: String(b.conductorNombre || ''),
        conductorLicencia: String(b.conductorLicencia || ''),
        transportistaRuc: String(b.transportistaRuc || ''),
        transportistaRazonSocial: String(b.transportistaRazonSocial || ''),
        transportistaRegistroMtc: String(b.transportistaRegistroMtc || ''),
        observaciones: String(b.observaciones || ''),
        items: Array.isArray(b.items) ? b.items : [],
      });
      res.status(201).json(guia);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo emitir la Guía de Remisión.',
      });
    }
  });

  app.get('/api/admin/notas-credito', requireAdmin, (_req, res) => {
    res.json(storeDb.listNotasCredito());
  });

  app.post('/api/admin/notas-credito', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      const nota = storeDb.createNotaCredito({
        ventaRefId: Number(b.ventaRefId),
        codmotivo: String(b.codmotivo || '01'),
        motivoExtra: b.motivoExtra ? String(b.motivoExtra) : undefined,
      });
      broadcastEvent('product:updated', { refresh: true });
      res.status(201).json(nota);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo emitir la Nota de Crédito.',
      });
    }
  });

  app.get('/api/admin/xml/:kind/:id', requireAdmin, (req, res) => {
    const kind = String(req.params.kind || '');
    const id = Number(req.params.id);
    if (!['venta', 'guia', 'nc'].includes(kind) || !Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Solicitud de XML inválida.' });
      return;
    }
    const xmlDoc = storeDb.getXmlDocument(kind as 'venta' | 'guia' | 'nc', id);
    if (!xmlDoc) {
      res.status(404).json({ error: 'Este documento aún no tiene XML UBL 2.1 generado.' });
      return;
    }
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${xmlDoc.filename}"`);
    res.send(xmlDoc.content);
  });

  app.get('/api/admin/export-sql', requireAdmin, (_req, res) => {
    const sqlDump = storeDb.generateHostingerSqlDump();
    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="tienda_extension_weallytumex.sql"'
    );
    res.send(sqlDump);
  });

  const BRIDGE_ALLOWLIST: Record<string, { filename: string; contentType: string }> = {
    'tienda_extension.sql': {
      filename: 'tienda_extension.sql',
      contentType: 'application/sql; charset=utf-8',
    },
    'config_tienda.php': {
      filename: 'config_tienda.php',
      contentType: 'application/x-httpd-php; charset=utf-8',
    },
    'api.php': {
      filename: 'api.php',
      contentType: 'application/x-httpd-php; charset=utf-8',
    },
    '.htaccess': {
      filename: '.htaccess',
      contentType: 'text/plain; charset=utf-8',
    },
    'README_HOSTINGER.md': {
      filename: 'README_HOSTINGER.md',
      contentType: 'text/markdown; charset=utf-8',
    },
  };

  app.get('/api/admin/hostinger-bridge/:file', requireAdmin, (req, res) => {
    const requested = String(req.params.file || '');
    const entry = Object.prototype.hasOwnProperty.call(BRIDGE_ALLOWLIST, requested)
      ? BRIDGE_ALLOWLIST[requested]
      : null;
    if (!entry) {
      res.status(404).json({ error: 'Archivo de integración no encontrado.' });
      return;
    }
    const bridgeDir = path.resolve(process.cwd(), 'hostinger_php_bridge');
    const filePath = path.resolve(bridgeDir, entry.filename);
    if (!filePath.startsWith(bridgeDir + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Archivo aún no disponible.' });
      return;
    }
    res.setHeader('Content-Type', entry.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${entry.filename}"`);
    res.sendFile(filePath);
  });

  // ---------------------------------------------------------------------------
  // Frontend Mounting (Vite middleware in dev, dist in production)
  // ---------------------------------------------------------------------------
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Mercova server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Mercova server:', err);
  process.exit(1);
});
