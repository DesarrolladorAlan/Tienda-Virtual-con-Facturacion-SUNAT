import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import type {
  DeliveryType,
  EmisorConfig,
  GuiaRemision,
  GuiaRemisionItem,
  NotaCredito,
  NotaCreditoItem,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  StoreLocal,
  StoreStats,
  SunatCompType,
  SunatDocType,
  SunatEstado,
  SunatReceiptType,
  SunatSeries,
  TrackingEvent,
  UbigeoEntry,
} from '../src/types';
import { SUNAT_GRE_MOTIVOS, SUNAT_NC_MOTIVOS } from '../src/types';
import {
  buildCreditNoteXml,
  buildDespatchAdviceXml,
  buildInvoiceXml,
  padCorrelativo,
  type SunatVentaDetalleXmlItem,
} from './sunat';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'mercova.db');
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Initialize relational schema aligned with Hostinger MySQL u619026678_weallytumex
db.exec(`
  CREATE TABLE IF NOT EXISTS locales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE,
    tipo TEXT NOT NULL DEFAULT 'TIENDA',
    direccion TEXT NOT NULL,
    telefono TEXT NOT NULL DEFAULT '',
    numero_serie INTEGER NOT NULL DEFAULT 1,
    estado INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS emisor_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    tipodoc TEXT NOT NULL DEFAULT '6',
    ruc TEXT NOT NULL,
    razon_social TEXT NOT NULL,
    nombre_comercial TEXT NOT NULL DEFAULT '',
    direccion TEXT NOT NULL,
    pais TEXT NOT NULL DEFAULT 'PE',
    departamento TEXT NOT NULL DEFAULT 'LIMA',
    provincia TEXT NOT NULL DEFAULT 'LIMA',
    distrito TEXT NOT NULL DEFAULT 'MIRAFLORES',
    ubigeo TEXT NOT NULL DEFAULT '150122',
    telefono TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS sunat_series (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tipocomp TEXT NOT NULL,
    serie TEXT NOT NULL,
    correlativo INTEGER NOT NULL DEFAULT 0,
    local_id INTEGER NOT NULL DEFAULT 1,
    UNIQUE(tipocomp, serie)
  );

  CREATE TABLE IF NOT EXISTS ubigeos (
    ubigeo TEXT PRIMARY KEY,
    distrito TEXT NOT NULL,
    provincia TEXT NOT NULL,
    departamento TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sku TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    brand TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    price REAL NOT NULL,
    compare_at_price REAL,
    stock INTEGER NOT NULL DEFAULT 0,
    image_url TEXT NOT NULL,
    image_position TEXT DEFAULT 'center',
    rating REAL NOT NULL DEFAULT 4.9,
    review_count INTEGER NOT NULL DEFAULT 0,
    shipping_label TEXT NOT NULL DEFAULT 'Envío gratis 24h',
    specs_json TEXT NOT NULL,
    variants_json TEXT NOT NULL,
    featured INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tracking_code TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    receipt_type TEXT NOT NULL DEFAULT '03',
    doc_type TEXT NOT NULL DEFAULT '1',
    doc_number TEXT NOT NULL DEFAULT '',
    business_name TEXT NOT NULL DEFAULT '',
    delivery_type TEXT NOT NULL DEFAULT 'DELIVERY',
    pickup_local_id INTEGER,
    pickup_local_name TEXT NOT NULL DEFAULT '',
    shipping_address TEXT NOT NULL,
    shipping_district TEXT NOT NULL,
    shipping_reference TEXT DEFAULT '',
    payment_method TEXT NOT NULL,
    payment_details TEXT NOT NULL,
    subtotal REAL NOT NULL,
    op_gravadas REAL NOT NULL DEFAULT 0,
    igv_amount REAL NOT NULL DEFAULT 0,
    shipping_cost REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL,
    paid_upfront REAL NOT NULL DEFAULT 0,
    balance_due REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'confirmado',
    courier TEXT NOT NULL DEFAULT 'Mercova Express',
    estimated_delivery TEXT NOT NULL,
    tipocomp TEXT NOT NULL DEFAULT '10',
    serie TEXT NOT NULL DEFAULT 'P001',
    correlativo INTEGER NOT NULL DEFAULT 1,
    estado_sunat TEXT NOT NULL DEFAULT 'pendiente',
    pago_verificado INTEGER NOT NULL DEFAULT 0,
    proforma_origen_id INTEGER,
    venta_convertida_id INTEGER,
    xml_filename TEXT NOT NULL DEFAULT '',
    xml_content TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    image_url TEXT NOT NULL,
    variant TEXT NOT NULL,
    unit_price REAL NOT NULL,
    quantity INTEGER NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS tracking_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    status TEXT NOT NULL,
    title TEXT NOT NULL,
    location TEXT NOT NULL,
    description TEXT NOT NULL,
    courier TEXT NOT NULL,
    progress_percent INTEGER NOT NULL DEFAULT 15,
    timestamp TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS guias_remision (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    serie TEXT NOT NULL,
    correlativo INTEGER NOT NULL,
    fecha_emision TEXT NOT NULL,
    hora_emision TEXT NOT NULL,
    fecha_traslado TEXT NOT NULL,
    codmotivo TEXT NOT NULL,
    descripcion_motivo TEXT NOT NULL,
    modalidad_transporte TEXT NOT NULL DEFAULT 'PRIVADO',
    peso_total REAL NOT NULL,
    unidad_peso TEXT NOT NULL DEFAULT 'KGM',
    num_bultos INTEGER,
    tipodoc_destinatario TEXT NOT NULL DEFAULT '6',
    ruc_destinatario TEXT NOT NULL,
    razon_social_destinatario TEXT NOT NULL,
    direccion_destinatario TEXT NOT NULL DEFAULT '',
    ubigeo_partida TEXT NOT NULL,
    direccion_partida TEXT NOT NULL,
    ubigeo_llegada TEXT NOT NULL,
    direccion_llegada TEXT NOT NULL,
    doc_referencia_tipo TEXT NOT NULL DEFAULT '',
    doc_referencia_serie TEXT NOT NULL DEFAULT '',
    doc_referencia_numero INTEGER,
    vehiculo_placa TEXT NOT NULL DEFAULT '',
    conductor_tipo_doc TEXT NOT NULL DEFAULT '1',
    conductor_nro_doc TEXT NOT NULL DEFAULT '',
    conductor_nombre TEXT NOT NULL DEFAULT '',
    conductor_licencia TEXT NOT NULL DEFAULT '',
    transportista_ruc TEXT NOT NULL DEFAULT '',
    transportista_razon_social TEXT NOT NULL DEFAULT '',
    transportista_registro_mtc TEXT NOT NULL DEFAULT '',
    observaciones TEXT NOT NULL DEFAULT '',
    estado_sunat TEXT NOT NULL DEFAULT 'aceptada',
    xml_filename TEXT NOT NULL DEFAULT '',
    xml_content TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS guia_remision_detalle (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guia_id INTEGER NOT NULL,
    item INTEGER NOT NULL,
    codigo_producto TEXT NOT NULL DEFAULT '',
    descripcion TEXT NOT NULL,
    cantidad REAL NOT NULL,
    unidad TEXT NOT NULL DEFAULT 'NIU',
    FOREIGN KEY (guia_id) REFERENCES guias_remision(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS notas_credito (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    serie TEXT NOT NULL,
    correlativo INTEGER NOT NULL,
    fecha_emision TEXT NOT NULL,
    codmoneda TEXT NOT NULL DEFAULT 'PEN',
    op_gravadas REAL NOT NULL,
    igv REAL NOT NULL,
    total REAL NOT NULL,
    doc_type TEXT NOT NULL,
    doc_number TEXT NOT NULL,
    razon_social TEXT NOT NULL,
    direccion TEXT NOT NULL,
    venta_ref_id INTEGER,
    tipocomp_ref TEXT NOT NULL,
    serie_ref TEXT NOT NULL,
    correlativo_ref INTEGER NOT NULL,
    codmotivo TEXT NOT NULL,
    motivo_descripcion TEXT NOT NULL,
    estado_sunat TEXT NOT NULL DEFAULT 'aceptada',
    xml_filename TEXT NOT NULL DEFAULT '',
    xml_content TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS nota_credito_detalle (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nota_id INTEGER NOT NULL,
    item INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    descripcion TEXT NOT NULL,
    cantidad REAL NOT NULL,
    valor_unitario REAL NOT NULL,
    precio_unitario REAL NOT NULL,
    igv REAL NOT NULL,
    valor_total REAL NOT NULL,
    importe_total REAL NOT NULL,
    unidad TEXT NOT NULL DEFAULT 'NIU',
    FOREIGN KEY (nota_id) REFERENCES notas_credito(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS settings (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Safe migrations for existing SQLite databases
const localCols = db.prepare('PRAGMA table_info(locales)').all() as Array<{ name: string }>;
if (!localCols.some((c) => c.name === 'numero_serie')) {
  db.exec('ALTER TABLE locales ADD COLUMN numero_serie INTEGER NOT NULL DEFAULT 1');
}

const orderCols = db.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>;
const colNames = new Set(orderCols.map((c) => c.name));
const missingOrderCols: Array<[string, string]> = [
  ['paid_upfront', 'REAL NOT NULL DEFAULT 0'],
  ['balance_due', 'REAL NOT NULL DEFAULT 0'],
  ['receipt_type', "TEXT NOT NULL DEFAULT '03'"],
  ['doc_type', "TEXT NOT NULL DEFAULT '1'"],
  ['doc_number', "TEXT NOT NULL DEFAULT ''"],
  ['business_name', "TEXT NOT NULL DEFAULT ''"],
  ['delivery_type', "TEXT NOT NULL DEFAULT 'DELIVERY'"],
  ['pickup_local_id', 'INTEGER'],
  ['pickup_local_name', "TEXT NOT NULL DEFAULT ''"],
  ['op_gravadas', 'REAL NOT NULL DEFAULT 0'],
  ['igv_amount', 'REAL NOT NULL DEFAULT 0'],
  ['tipocomp', "TEXT NOT NULL DEFAULT '10'"],
  ['serie', "TEXT NOT NULL DEFAULT 'P001'"],
  ['correlativo', 'INTEGER NOT NULL DEFAULT 1'],
  ['estado_sunat', "TEXT NOT NULL DEFAULT 'pendiente'"],
  ['pago_verificado', 'INTEGER NOT NULL DEFAULT 0'],
  ['proforma_origen_id', 'INTEGER'],
  ['venta_convertida_id', 'INTEGER'],
  ['xml_filename', "TEXT NOT NULL DEFAULT ''"],
  ['xml_content', "TEXT NOT NULL DEFAULT ''"],
];
for (const [col, def] of missingOrderCols) {
  if (!colNames.has(col)) {
    db.exec(`ALTER TABLE orders ADD COLUMN ${col} ${def}`);
  }
}
db.exec(
  "UPDATE orders SET paid_upfront = total, balance_due = 0 WHERE paid_upfront = 0 AND balance_due = 0 AND total > 0 AND payment_method != 'contra_entrega'"
);
db.exec(
  'UPDATE orders SET op_gravadas = ROUND(total / 1.18, 2), igv_amount = ROUND(total - (total / 1.18), 2) WHERE op_gravadas = 0 AND total > 0'
);

function mapEmisorRow(row: Record<string, unknown>): EmisorConfig {
  return {
    id: Number(row.id),
    tipodoc: String(row.tipodoc || '6'),
    ruc: String(row.ruc),
    razonSocial: String(row.razon_social),
    nombreComercial: String(row.nombre_comercial || ''),
    direccion: String(row.direccion),
    pais: String(row.pais || 'PE'),
    departamento: String(row.departamento || ''),
    provincia: String(row.provincia || ''),
    distrito: String(row.distrito || ''),
    ubigeo: String(row.ubigeo || '150122'),
    telefono: String(row.telefono || ''),
  };
}

function mapProductRow(row: Record<string, unknown>): Product {
  return {
    id: Number(row.id),
    sku: String(row.sku),
    name: String(row.name),
    brand: String(row.brand),
    category: String(row.category),
    description: String(row.description),
    price: Number(row.price),
    compareAtPrice: row.compare_at_price != null ? Number(row.compare_at_price) : null,
    stock: Number(row.stock),
    imageUrl: String(row.image_url),
    imagePosition: row.image_position ? String(row.image_position) : 'center',
    rating: Number(row.rating),
    reviewCount: Number(row.review_count),
    shippingLabel: String(row.shipping_label),
    specs: JSON.parse(String(row.specs_json || '[]')) as string[],
    variants: JSON.parse(String(row.variants_json || '[]')) as string[],
    featured: Boolean(row.featured),
    createdAt: String(row.created_at),
  };
}

function mapOrderRow(row: Record<string, unknown>): Order {
  const orderId = Number(row.id);
  const itemRows = db
    .prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC')
    .all(orderId) as Record<string, unknown>[];
  const eventRows = db
    .prepare('SELECT * FROM tracking_events WHERE order_id = ? ORDER BY id ASC')
    .all(orderId) as Record<string, unknown>[];

  const items: OrderItem[] = itemRows.map((ir) => ({
    id: Number(ir.id),
    productId: Number(ir.product_id),
    name: String(ir.name),
    imageUrl: String(ir.image_url),
    variant: String(ir.variant),
    unitPrice: Number(ir.unit_price),
    quantity: Number(ir.quantity),
  }));

  const trackingEvents: TrackingEvent[] = eventRows.map((er) => ({
    id: Number(er.id),
    orderId: Number(er.order_id),
    status: String(er.status) as OrderStatus,
    title: String(er.title),
    location: String(er.location),
    description: String(er.description),
    courier: String(er.courier),
    progressPercent: Number(er.progress_percent),
    timestamp: String(er.timestamp),
  }));

  const total = Number(row.total);
  const opGravadas =
    row.op_gravadas && Number(row.op_gravadas) > 0
      ? Number(row.op_gravadas)
      : Number((total / 1.18).toFixed(2));
  const igvAmount =
    row.igv_amount && Number(row.igv_amount) > 0
      ? Number(row.igv_amount)
      : Number((total - opGravadas).toFixed(2));

  const xmlFilename = String(row.xml_filename || '');
  const xmlContent = String(row.xml_content || '');

  return {
    id: orderId,
    trackingCode: String(row.tracking_code),
    customerName: String(row.customer_name),
    customerEmail: String(row.customer_email),
    customerPhone: String(row.customer_phone),
    receiptType: String(row.receipt_type || '03') as SunatReceiptType,
    docType: String(row.doc_type || '1') as SunatDocType,
    docNumber: String(row.doc_number || ''),
    businessName: String(row.business_name || row.customer_name),
    deliveryType: String(row.delivery_type || 'DELIVERY') as DeliveryType,
    pickupLocalId: row.pickup_local_id != null ? Number(row.pickup_local_id) : null,
    pickupLocalName: String(row.pickup_local_name || ''),
    shippingAddress: String(row.shipping_address),
    shippingDistrict: String(row.shipping_district),
    shippingReference: String(row.shipping_reference || ''),
    paymentMethod: String(row.payment_method) as PaymentMethod,
    paymentDetails: String(row.payment_details),
    subtotal: Number(row.subtotal),
    opGravadas,
    igvAmount,
    shippingCost: Number(row.shipping_cost),
    total,
    paidUpfront: row.paid_upfront != null ? Number(row.paid_upfront) : total,
    balanceDueOnDelivery: row.balance_due != null ? Number(row.balance_due) : 0,
    status: String(row.status) as OrderStatus,
    courier: String(row.courier),
    estimatedDelivery: String(row.estimated_delivery),
    tipocomp: (['10', '01', '03'].includes(String(row.tipocomp))
      ? String(row.tipocomp)
      : '10') as '10' | '01' | '03',
    serie: String(row.serie || 'P001'),
    correlativo: Number(row.correlativo || orderId),
    estadoSunat: String(row.estado_sunat || 'pendiente') as SunatEstado,
    pagoVerificado: Boolean(row.pago_verificado),
    proformaOrigenId: row.proforma_origen_id != null ? Number(row.proforma_origen_id) : null,
    ventaConvertidaId: row.venta_convertida_id != null ? Number(row.venta_convertida_id) : null,
    xmlFilename,
    hasXml: xmlFilename.length > 0 && xmlContent.length > 0,
    items,
    trackingEvents,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapGuiaRow(row: Record<string, unknown>): GuiaRemision {
  const guiaId = Number(row.id);
  const itemRows = db
    .prepare('SELECT * FROM guia_remision_detalle WHERE guia_id = ? ORDER BY item ASC')
    .all(guiaId) as Record<string, unknown>[];

  const items: GuiaRemisionItem[] = itemRows.map((ir) => ({
    id: Number(ir.id),
    item: Number(ir.item),
    codigoProducto: String(ir.codigo_producto || ''),
    descripcion: String(ir.descripcion),
    cantidad: Number(ir.cantidad),
    unidad: String(ir.unidad || 'NIU'),
  }));

  return {
    id: guiaId,
    serie: String(row.serie),
    correlativo: Number(row.correlativo),
    fechaEmision: String(row.fecha_emision),
    horaEmision: String(row.hora_emision),
    fechaTraslado: String(row.fecha_traslado),
    codmotivo: String(row.codmotivo),
    descripcionMotivo: String(row.descripcion_motivo),
    modalidadTransporte: String(row.modalidad_transporte) as 'PRIVADO' | 'PUBLICO',
    pesoTotal: Number(row.peso_total),
    unidadPeso: String(row.unidad_peso || 'KGM') as 'KGM' | 'TNE',
    numBultos: row.num_bultos != null ? Number(row.num_bultos) : null,
    tipodocDestinatario: String(row.tipodoc_destinatario || '6') as SunatDocType,
    rucDestinatario: String(row.ruc_destinatario),
    razonSocialDestinatario: String(row.razon_social_destinatario),
    direccionDestinatario: String(row.direccion_destinatario || ''),
    ubigeoPartida: String(row.ubigeo_partida),
    direccionPartida: String(row.direccion_partida),
    ubigeoLlegada: String(row.ubigeo_llegada),
    direccionLlegada: String(row.direccion_llegada),
    docReferenciaTipo: String(row.doc_referencia_tipo || ''),
    docReferenciaSerie: String(row.doc_referencia_serie || ''),
    docReferenciaNumero:
      row.doc_referencia_numero != null ? Number(row.doc_referencia_numero) : null,
    vehiculoPlaca: String(row.vehiculo_placa || ''),
    conductorTipoDoc: String(row.conductor_tipo_doc || '1'),
    conductorNroDoc: String(row.conductor_nro_doc || ''),
    conductorNombre: String(row.conductor_nombre || ''),
    conductorLicencia: String(row.conductor_licencia || ''),
    transportistaRuc: String(row.transportista_ruc || ''),
    transportistaRazonSocial: String(row.transportista_razon_social || ''),
    transportistaRegistroMtc: String(row.transportista_registro_mtc || ''),
    observaciones: String(row.observaciones || ''),
    estadoSunat: String(row.estado_sunat || 'aceptada') as SunatEstado,
    xmlFilename: String(row.xml_filename || ''),
    items,
    createdAt: String(row.created_at),
  };
}

function mapNotaCreditoRow(row: Record<string, unknown>): NotaCredito {
  const notaId = Number(row.id);
  const itemRows = db
    .prepare('SELECT * FROM nota_credito_detalle WHERE nota_id = ? ORDER BY item ASC')
    .all(notaId) as Record<string, unknown>[];

  const items: NotaCreditoItem[] = itemRows.map((ir) => ({
    id: Number(ir.id),
    item: Number(ir.item),
    productId: Number(ir.product_id),
    descripcion: String(ir.descripcion),
    cantidad: Number(ir.cantidad),
    valorUnitario: Number(ir.valor_unitario),
    precioUnitario: Number(ir.precio_unitario),
    igv: Number(ir.igv),
    valorTotal: Number(ir.valor_total),
    importeTotal: Number(ir.importe_total),
    unidad: String(ir.unidad || 'NIU'),
  }));

  return {
    id: notaId,
    serie: String(row.serie),
    correlativo: Number(row.correlativo),
    fechaEmision: String(row.fecha_emision),
    codmoneda: String(row.codmoneda || 'PEN'),
    opGravadas: Number(row.op_gravadas),
    igv: Number(row.igv),
    total: Number(row.total),
    docType: String(row.doc_type) as SunatDocType,
    docNumber: String(row.doc_number),
    razonSocial: String(row.razon_social),
    direccion: String(row.direccion),
    ventaRefId: row.venta_ref_id != null ? Number(row.venta_ref_id) : null,
    tipocompRef: String(row.tipocomp_ref) as '01' | '03',
    serieRef: String(row.serie_ref),
    correlativoRef: Number(row.correlativo_ref),
    codmotivo: String(row.codmotivo),
    motivoDescripcion: String(row.motivo_descripcion),
    estadoSunat: String(row.estado_sunat || 'aceptada') as SunatEstado,
    xmlFilename: String(row.xml_filename || ''),
    items,
    createdAt: String(row.created_at),
  };
}

function buildOrderXmlItems(order: Order): SunatVentaDetalleXmlItem[] {
  const lines: SunatVentaDetalleXmlItem[] = order.items.map((it, idx) => {
    const qty = it.quantity;
    const precioUnit = Number(it.unitPrice.toFixed(2));
    const valorUnit = Number((precioUnit / 1.18).toFixed(2));
    const impLine = Number((precioUnit * qty).toFixed(2));
    const valLine = Number((impLine / 1.18).toFixed(2));
    const igvLine = Number((impLine - valLine).toFixed(2));
    return {
      item: idx + 1,
      codigo: String(it.productId),
      descripcion: `${it.name} (${it.variant})`,
      cantidad: qty,
      unidad: 'NIU',
      valorUnitario: valorUnit,
      precioUnitario: precioUnit,
      igv: igvLine,
      valorTotal: valLine,
      porcentajeIgv: 18,
    };
  });

  if (order.shippingCost > 0) {
    const shipTotal = Number(order.shippingCost.toFixed(2));
    const shipVal = Number((shipTotal / 1.18).toFixed(2));
    const shipIgv = Number((shipTotal - shipVal).toFixed(2));
    lines.push({
      item: lines.length + 1,
      codigo: 'ENVIO',
      descripcion: 'Servicio de Envío Express',
      cantidad: 1,
      unidad: 'ZZ',
      valorUnitario: shipVal,
      precioUnitario: shipTotal,
      igv: shipIgv,
      valorTotal: shipVal,
      porcentajeIgv: 18,
    });
  }
  return lines;
}

function seedInitialData(): void {
  const emisorCount = db.prepare('SELECT COUNT(*) as count FROM emisor_config').get() as {
    count: number;
  };
  if (emisorCount.count === 0) {
    db.prepare(
      `INSERT INTO emisor_config (
        id, tipodoc, ruc, razon_social, nombre_comercial, direccion, pais,
        departamento, provincia, distrito, ubigeo, telefono
      ) VALUES (1, '6', ?, ?, ?, ?, 'PE', ?, ?, ?, ?, ?)`
    ).run(
      '20604519821',
      'MERCOVA COMERCIAL S.A.C.',
      'MERCOVA PERÚ',
      'Av. José Larco 1150, Miraflores, Lima',
      'LIMA',
      'LIMA',
      'MIRAFLORES',
      '150122',
      '(01) 445-8920'
    );
  }

  const localCount = db.prepare('SELECT COUNT(*) as count FROM locales').get() as {
    count: number;
  };
  if (localCount.count === 0) {
    const insertLocal = db.prepare(
      'INSERT INTO locales (nombre, tipo, direccion, telefono, numero_serie, estado) VALUES (?, ?, ?, ?, ?, 1)'
    );
    insertLocal.run(
      'Tienda Principal — Miraflores',
      'TIENDA',
      'Av. José Larco 1150, Miraflores, Lima',
      '(01) 445-8920',
      1
    );
    insertLocal.run(
      'Sucursal Centro Comercial — San Isidro',
      'TIENDA',
      'Av. Javier Prado Este 1420, San Isidro, Lima',
      '(01) 421-3340',
      2
    );
    insertLocal.run(
      'Almacén Central — Surquillo',
      'ALMACEN',
      'Av. Tomás Marsano 890, Surquillo, Lima',
      '(01) 271-5510',
      3
    );
  }

  const seriesCount = db.prepare('SELECT COUNT(*) as count FROM sunat_series').get() as {
    count: number;
  };
  if (seriesCount.count === 0) {
    const insSerie = db.prepare(
      'INSERT INTO sunat_series (tipocomp, serie, correlativo, local_id) VALUES (?, ?, ?, ?)'
    );
    const seedSeries: Array<[string, string, number, number]> = [
      ['10', 'P001', 0, 1],
      ['01', 'F001', 0, 1],
      ['03', 'B001', 0, 1],
      ['09', 'T001', 0, 1],
      ['07', 'FC01', 0, 1],
      ['07', 'BC01', 0, 1],
      ['10', 'P002', 0, 2],
      ['01', 'F002', 0, 2],
      ['03', 'B002', 0, 2],
      ['09', 'T002', 0, 2],
      ['07', 'FC02', 0, 2],
      ['07', 'BC02', 0, 2],
    ];
    for (const row of seedSeries) {
      insSerie.run(...row);
    }
  }

  const ubigeoCount = db.prepare('SELECT COUNT(*) as count FROM ubigeos').get() as {
    count: number;
  };
  if (ubigeoCount.count === 0) {
    const insUbi = db.prepare(
      'INSERT INTO ubigeos (ubigeo, distrito, provincia, departamento) VALUES (?, ?, ?, ?)'
    );
    const commonUbigeos: Array<[string, string, string, string]> = [
      ['150101', 'LIMA', 'LIMA', 'LIMA'],
      ['150103', 'ATE', 'LIMA', 'LIMA'],
      ['150104', 'BARRANCO', 'LIMA', 'LIMA'],
      ['150105', 'BREÑA', 'LIMA', 'LIMA'],
      ['150108', 'CHORRILLOS', 'LIMA', 'LIMA'],
      ['150110', 'COMAS', 'LIMA', 'LIMA'],
      ['150112', 'INDEPENDENCIA', 'LIMA', 'LIMA'],
      ['150113', 'JESÚS MARÍA', 'LIMA', 'LIMA'],
      ['150114', 'LA MOLINA', 'LIMA', 'LIMA'],
      ['150115', 'LA VICTORIA', 'LIMA', 'LIMA'],
      ['150116', 'LINCE', 'LIMA', 'LIMA'],
      ['150117', 'LOS OLIVOS', 'LIMA', 'LIMA'],
      ['150120', 'MAGDALENA DEL MAR', 'LIMA', 'LIMA'],
      ['150121', 'PUEBLO LIBRE', 'LIMA', 'LIMA'],
      ['150122', 'MIRAFLORES', 'LIMA', 'LIMA'],
      ['150130', 'SAN BORJA', 'LIMA', 'LIMA'],
      ['150131', 'SAN ISIDRO', 'LIMA', 'LIMA'],
      ['150132', 'SAN JUAN DE LURIGANCHO', 'LIMA', 'LIMA'],
      ['150133', 'SAN JUAN DE MIRAFLORES', 'LIMA', 'LIMA'],
      ['150134', 'SAN LUIS', 'LIMA', 'LIMA'],
      ['150135', 'SAN MARTÍN DE PORRES', 'LIMA', 'LIMA'],
      ['150136', 'SAN MIGUEL', 'LIMA', 'LIMA'],
      ['150140', 'SANTIAGO DE SURCO', 'LIMA', 'LIMA'],
      ['150141', 'SURQUILLO', 'LIMA', 'LIMA'],
      ['150142', 'VILLA EL SALVADOR', 'LIMA', 'LIMA'],
      ['070101', 'CALLAO', 'CALLAO', 'CALLAO'],
      ['070102', 'BELLAVISTA', 'CALLAO', 'CALLAO'],
      ['040101', 'AREQUIPA', 'AREQUIPA', 'AREQUIPA'],
      ['040129', 'YANAHUARA', 'AREQUIPA', 'AREQUIPA'],
      ['130101', 'TRUJILLO', 'TRUJILLO', 'LA LIBERTAD'],
      ['080101', 'CUSCO', 'CUSCO', 'CUSCO'],
      ['140101', 'CHICLAYO', 'CHICLAYO', 'LAMBAYEQUE'],
      ['200101', 'PIURA', 'PIURA', 'PIURA'],
      ['120101', 'HUANCAYO', 'HUANCAYO', 'JUNÍN'],
    ];
    for (const u of commonUbigeos) {
      insUbi.run(...u);
    }
  }

  const productCount = db.prepare('SELECT COUNT(*) as count FROM products').get() as {
    count: number;
  };
  if (productCount.count === 0) {
    const insertProduct = db.prepare(`
      INSERT INTO products (
        sku, name, brand, category, description, price, compare_at_price,
        stock, image_url, image_position, rating, review_count, shipping_label,
        specs_json, variants_json, featured
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const initialProducts = [
      {
        sku: 'MRV-AUD-001',
        name: 'Audífonos Studio ANC Pro',
        brand: 'Kora Acoustic',
        category: 'Audio',
        description:
          'Cancelación activa híbrida de 48 dB con transductores de 40 mm, bisagras de aluminio cepillado y hasta 45 horas de reproducción continua con carga rápida USB-C.',
        price: 899.0,
        compareAtPrice: 1099.0,
        stock: 24,
        imageUrl: '/src/assets/images/product_wireless_headphones_1797557707750.jpg',
        imagePosition: 'center',
        rating: 4.9,
        reviewCount: 318,
        shippingLabel: 'Envío gratis hoy',
        specs: [
          'Cancelación activa adaptativa (ANC)',
          '45 h de batería · Carga rápida 10 min = 5 h',
          'Bluetooth 5.4 multipunto + audio Hi-Res',
          'Almohadillas de espuma viscoelástica',
        ],
        variants: ['Obsidiana Mate', 'Titanio Plata'],
        featured: 1,
      },
      {
        sku: 'MRV-WRB-002',
        name: 'Reloj Inteligente Apex Titanio',
        brand: 'Veloce Labs',
        category: 'Wearables',
        description:
          'Caja en titanio grado 5 con cristal de zafiro, GPS multibanda de alta precisión, monitoreo biométrico avanzado y resistencia al agua 5 ATM.',
        price: 1249.0,
        compareAtPrice: 1450.0,
        stock: 16,
        imageUrl: '/src/assets/images/product_smartwatch_titanium_1797557708611.jpg',
        imagePosition: 'center',
        rating: 4.9,
        reviewCount: 204,
        shippingLabel: 'Envío gratis 24h',
        specs: [
          'Caja de titanio 44 mm y cristal de zafiro',
          'GPS doble banda + sensor SpO2 y ECG',
          'Autonomía de hasta 7 días en uso mixto',
          'Compatible con iOS y Android',
        ],
        variants: ['44mm Grafito', '44mm Arena'],
        featured: 1,
      },
      {
        sku: 'MRV-CAF-003',
        name: 'Cafetera Espresso Barista Aura',
        brand: 'Aura Roasters',
        category: 'Café y Hogar',
        description:
          'Caldera térmica PID de calentamiento en 30 segundos, bomba italiana de 15 bares, manómetro frontal analógico y portafiltro profesional de 58 mm con mango de nogal.',
        price: 2190.0,
        compareAtPrice: 2490.0,
        stock: 9,
        imageUrl: '/src/assets/images/product_espresso_machine_1797557709481.jpg',
        imagePosition: 'center',
        rating: 5.0,
        reviewCount: 142,
        shippingLabel: 'Envío asegurado gratis',
        specs: [
          'Control térmico PID de precisión',
          'Portafiltro comercial 58 mm en nogal',
          'Lanza de vapor profesional para microespuma',
          'Garantía directa de 2 años en Perú',
        ],
        variants: ['Blanco Mate + Nogal', 'Acero Cepillado'],
        featured: 1,
      },
      {
        sku: 'MRV-CMP-004',
        name: 'Teclado Mecánico Verve 75% Aluminio',
        brand: 'Verve Gear',
        category: 'Computación',
        description:
          'Chasis CNC de aluminio anodizado con montaje gasket, perilla metálica programable, switches táctiles lubricados de fábrica y conectividad tri-modo inalámbrica.',
        price: 549.0,
        compareAtPrice: 649.0,
        stock: 31,
        imageUrl: '/src/assets/images/product_mechanical_keyboard_1797557710254.jpg',
        imagePosition: 'center',
        rating: 4.8,
        reviewCount: 276,
        shippingLabel: 'Envío gratis 24h',
        specs: [
          'Formato compacto 75% con perilla rotatoria',
          'Aluminio CNC + sistema Hot-Swap 5 pines',
          'Tri-modo: Bluetooth 5.3, 2.4 GHz y USB-C',
          'Batería 4000 mAh con keycaps PBT',
        ],
        variants: ['Switch Táctil Silencioso', 'Switch Lineal Suave'],
        featured: 1,
      },
      {
        sku: 'MRV-ACC-005',
        name: 'Mochila Ejecutiva Cuero Urbanism',
        brand: 'Urbanism Studio',
        category: 'Accesorios',
        description:
          'Confeccionada en cuero vacuno grano completo resistente a salpicaduras, compartimento acolchado para laptop de hasta 16 pulgadas y bolsillo oculto con cierre impermeable.',
        price: 469.0,
        compareAtPrice: 540.0,
        stock: 19,
        imageUrl: '/src/assets/images/product_leather_backpack_1797557708249.jpg',
        imagePosition: 'center',
        rating: 4.9,
        reviewCount: 189,
        shippingLabel: 'Envío gratis 24h',
        specs: [
          'Cuero grano completo color carbón mate',
          'Compartimento independiente laptop 16"',
          'Bolsillo lateral magnético para termo',
          'Banda trasera adaptable a maleta de viaje',
        ],
        variants: ['Carbón Mate (20L)', 'Carbón Mate (24L)'],
        featured: 1,
      },
      {
        sku: 'MRV-ILU-006',
        name: 'Lámpara Arquitectónica LED Mono',
        brand: 'Nordic Form',
        category: 'Iluminación',
        description:
          'Brazo articulado de aluminio extruido con iluminación asimétrica libre de reflejos en pantalla, CRI 97+ de fidelidad cromática y atenuación táctil progresiva.',
        price: 389.0,
        compareAtPrice: 449.0,
        stock: 22,
        imageUrl: '/src/assets/images/hero_modern_commerce_1797557708516.jpg',
        imagePosition: 'left',
        rating: 4.8,
        reviewCount: 95,
        shippingLabel: 'Envío gratis 24h',
        specs: [
          'Índice de reproducción cromática CRI 97+',
          'Temperatura regulable 2700K – 5500K',
          'Base ponderada de acero con cable trenzado',
          'Vida útil LED estimada de 50,000 horas',
        ],
        variants: ['Negro Arquitectónico', 'Aluminio Anodizado'],
        featured: 0,
      },
    ];

    const seedProductsTx = db.transaction(() => {
      for (const p of initialProducts) {
        insertProduct.run(
          p.sku,
          p.name,
          p.brand,
          p.category,
          p.description,
          p.price,
          p.compareAtPrice,
          p.stock,
          p.imageUrl,
          p.imagePosition,
          p.rating,
          p.reviewCount,
          p.shippingLabel,
          JSON.stringify(p.specs),
          JSON.stringify(p.variants),
          p.featured
        );
      }
    });
    seedProductsTx();
  }

  const orderCount = db.prepare('SELECT COUNT(*) as count FROM orders').get() as { count: number };
  const emisor = mapEmisorRow(
    db.prepare('SELECT * FROM emisor_config WHERE id = 1').get() as Record<string, unknown>
  );

  if (orderCount.count === 0) {
    const seedOrdersTx = db.transaction(() => {
      const insertOrder = db.prepare(`
        INSERT INTO orders (
          tracking_code, customer_name, customer_email, customer_phone,
          receipt_type, doc_type, doc_number, business_name,
          delivery_type, pickup_local_id, pickup_local_name,
          shipping_address, shipping_district, shipping_reference,
          payment_method, payment_details, subtotal, op_gravadas, igv_amount, shipping_cost, total,
          paid_upfront, balance_due,
          status, courier, estimated_delivery,
          tipocomp, serie, correlativo, estado_sunat, pago_verificado,
          xml_filename, xml_content, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const insertItem = db.prepare(`
        INSERT INTO order_items (order_id, product_id, name, image_url, variant, unit_price, quantity)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      const insertTracking = db.prepare(`
        INSERT INTO tracking_events (order_id, status, title, location, description, courier, progress_percent, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      // Order 1: Proforma Web P001-1 (Boleta DNI solicitada, lista para emitir Boleta/Factura desde panel)
      const o1Grav = Number((1448.0 / 1.18).toFixed(2));
      const o1Igv = Number((1448.0 - o1Grav).toFixed(2));
      const o1 = insertOrder.run(
        'MRV-2026-1042',
        'Camila Mendoza Ríos',
        'camila.mendoza@correo.pe',
        '+51 987 441 209',
        '03',
        '1',
        '46821904',
        'Camila Mendoza Ríos',
        'DELIVERY',
        null,
        '',
        'Av. Pardo y Aliaga 640, Dpto. 902',
        'San Isidro, Lima',
        'Frente al parque El Olivar, portería 24h',
        'yape',
        'Yape verificado · Cód. 492817',
        1448.0,
        o1Grav,
        o1Igv,
        0,
        1448.0,
        1448.0,
        0,
        'en_transito',
        'Mercova Express GPS',
        'Hoy entre 16:00 y 19:00',
        '10',
        'P001',
        1,
        'pendiente',
        1,
        '',
        '',
        '2026-12-17 09:15:00',
        '2026-12-17 14:40:00'
      );
      const orderId1 = Number(o1.lastInsertRowid);
      insertItem.run(
        orderId1,
        1,
        'Audífonos Studio ANC Pro',
        '/src/assets/images/product_wireless_headphones_1797557707750.jpg',
        'Obsidiana Mate',
        899.0,
        1
      );
      insertItem.run(
        orderId1,
        4,
        'Teclado Mecánico Verve 75% Aluminio',
        '/src/assets/images/product_mechanical_keyboard_1797557710254.jpg',
        'Switch Táctil Silencioso',
        549.0,
        1
      );
      insertTracking.run(
        orderId1,
        'confirmado',
        'Proforma Web P001-00000001 registrada · Yape verificado',
        'Plataforma Mercova — Lima',
        'Pedido validado y registrado como Proforma SUNAT (Boleta 03 solicitada).',
        'Mercova Express GPS',
        15,
        '2026-12-17 09:15:00'
      );
      insertTracking.run(
        orderId1,
        'preparando',
        'Control de calidad y embalaje sellado',
        'Almacén Central — Surquillo, Lima',
        'Productos inspeccionados con sello de seguridad y guía generada.',
        'Mercova Express GPS',
        38,
        '2026-12-17 11:20:00'
      );
      insertTracking.run(
        orderId1,
        'en_transito',
        'Despachado hacia hub de reparto San Isidro',
        'Hub Logístico Express — Av. Javier Prado',
        'Unidad en ruta hacia el centro de distribución de tu distrito.',
        'Mercova Express GPS',
        65,
        '2026-12-17 14:40:00'
      );

      // Order 2: Factura Electrónica F001-1 ya emitida con XML UBL 2.1
      const o2Grav = Number((1249.0 / 1.18).toFixed(2));
      const o2Igv = Number((1249.0 - o2Grav).toFixed(2));
      const f2XmlName = `${emisor.ruc}-01-F001-00000001.XML`;
      const f2XmlContent = buildInvoiceXml(
        emisor,
        {
          tipodoc: '6',
          nrodoc: '20604519821',
          razonSocial: 'INVERSIONES ANDINA LABS S.A.C.',
          direccion: 'Calle Los Laureles 215, Oficina 401',
        },
        {
          tipocomp: '01',
          serie: 'F001',
          correlativo: 1,
          fechaEmision: '2026-12-16',
          horaEmision: '10:05:00',
          opGravadas: o2Grav,
          igv: o2Igv,
          total: 1249.0,
          formaPagoTipo: 'Contado',
        },
        [
          {
            item: 1,
            codigo: '2',
            descripcion: 'Reloj Inteligente Apex Titanio (44mm Grafito)',
            cantidad: 1,
            unidad: 'NIU',
            valorUnitario: o2Grav,
            precioUnitario: 1249.0,
            igv: o2Igv,
            valorTotal: o2Grav,
            porcentajeIgv: 18,
          },
        ]
      );

      const o2 = insertOrder.run(
        'MRV-2026-1039',
        'Diego Paredes Chávez',
        'diego.paredes@empresa.pe',
        '+51 945 210 883',
        '01',
        '6',
        '20604519821',
        'INVERSIONES ANDINA LABS S.A.C.',
        'DELIVERY',
        null,
        '',
        'Calle Los Laureles 215, Oficina 401',
        'Miraflores, Lima',
        'A dos cuadras del óvalo Gutiérrez',
        'visa',
        'Visa •••• 4242 · 3 cuotas sin interés',
        1249.0,
        o2Grav,
        o2Igv,
        0,
        1249.0,
        1249.0,
        0,
        'entregado',
        'Mercova Express GPS',
        'Entregado el 16 Dic',
        '01',
        'F001',
        1,
        'aceptada',
        1,
        f2XmlName,
        f2XmlContent,
        '2026-12-16 10:05:00',
        '2026-12-16 17:22:00'
      );
      const orderId2 = Number(o2.lastInsertRowid);
      insertItem.run(
        orderId2,
        2,
        'Reloj Inteligente Apex Titanio',
        '/src/assets/images/product_smartwatch_titanium_1797557708611.jpg',
        '44mm Grafito',
        1249.0,
        1
      );
      insertTracking.run(
        orderId2,
        'confirmado',
        'Factura Electrónica F001-00000001 emitida y aceptada',
        'Plataforma Mercova — Lima',
        'Autorización bancaria completada · Factura 01 asignada a RUC 20604519821.',
        'Mercova Express GPS',
        15,
        '2026-12-16 10:05:00'
      );
      insertTracking.run(
        orderId2,
        'en_reparto',
        'Repartidor en camino a Miraflores',
        'Av. Pardo — Miraflores, Lima',
        'Tu pedido está a menos de 15 minutos de tu dirección.',
        'Mercova Express GPS',
        88,
        '2026-12-16 16:45:00'
      );
      insertTracking.run(
        orderId2,
        'entregado',
        'Entregado en recepción con firma digital',
        'Calle Los Laureles 215 — Miraflores',
        'Recibido conforme por Diego Paredes.',
        'Mercova Express GPS',
        100,
        '2026-12-16 17:22:00'
      );

      db.prepare("UPDATE sunat_series SET correlativo = 1 WHERE tipocomp = '10' AND serie = 'P001'").run();
      db.prepare("UPDATE sunat_series SET correlativo = 1 WHERE tipocomp = '01' AND serie = 'F001'").run();
    });
    seedOrdersTx();
  } else {
    // Sync correlativos for pre-existing DBs migrated from older versions
    const maxP = db
      .prepare("SELECT COALESCE(MAX(correlativo), 0) as m FROM orders WHERE tipocomp = '10'")
      .get() as { m: number };
    db.prepare(
      "UPDATE sunat_series SET correlativo = MAX(correlativo, ?) WHERE tipocomp = '10' AND serie = 'P001'"
    ).run(maxP.m);

    // Ensure Order 2 with receipt_type '01' and empty xml gets clean SUNAT F001 if still unmigrated
    const legacyRows = db
      .prepare("SELECT * FROM orders WHERE xml_content = '' AND tipocomp = '10'")
      .all() as Record<string, unknown>[];
    legacyRows.forEach((lr, idx) => {
      db.prepare('UPDATE orders SET correlativo = ? WHERE id = ? AND correlativo = 1').run(
        idx + 1,
        Number(lr.id)
      );
    });
    db.prepare(
      "UPDATE sunat_series SET correlativo = MAX(correlativo, ?) WHERE tipocomp = '10' AND serie = 'P001'"
    ).run(legacyRows.length);
  }
}

seedInitialData();

function allocateNextCorrelativo(
  tipocomp: SunatCompType,
  preferredSeriesId?: number | null,
  seriesPrefix?: string
): SunatSeries {
  let row: Record<string, unknown> | undefined;
  if (preferredSeriesId) {
    row = db
      .prepare('SELECT * FROM sunat_series WHERE id = ? AND tipocomp = ?')
      .get(preferredSeriesId, tipocomp) as Record<string, unknown> | undefined;
  }
  if (!row && seriesPrefix) {
    row = db
      .prepare('SELECT * FROM sunat_series WHERE tipocomp = ? AND serie LIKE ? ORDER BY id ASC LIMIT 1')
      .get(tipocomp, `${seriesPrefix}%`) as Record<string, unknown> | undefined;
  }
  if (!row) {
    row = db
      .prepare('SELECT * FROM sunat_series WHERE tipocomp = ? ORDER BY local_id ASC, id ASC LIMIT 1')
      .get(tipocomp) as Record<string, unknown> | undefined;
  }
  if (!row) {
    throw new Error(`No hay serie SUNAT configurada para el tipo de comprobante ${tipocomp}.`);
  }
  const nextCorr = Number(row.correlativo) + 1;
  db.prepare('UPDATE sunat_series SET correlativo = ? WHERE id = ?').run(nextCorr, Number(row.id));
  return {
    id: Number(row.id),
    tipocomp: String(row.tipocomp) as SunatCompType,
    serie: String(row.serie),
    correlativo: nextCorr,
    localId: Number(row.local_id),
  };
}

export const storeDb = {
  getSetting(key: string): string | null {
    const row = db
      .prepare('SELECT setting_value FROM settings WHERE setting_key = ?')
      .get(key) as { setting_value: string } | undefined;
    return row ? row.setting_value : null;
  },

  setSetting(key: string, value: string): void {
    db.prepare(
      `INSERT INTO settings (setting_key, setting_value, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = datetime('now')`
    ).run(key, value);
  },

  getEmisor(): EmisorConfig {
    const row = db.prepare('SELECT * FROM emisor_config WHERE id = 1').get() as Record<
      string,
      unknown
    >;
    return mapEmisorRow(row);
  },

  updateEmisor(payload: Partial<Omit<EmisorConfig, 'id'>>): EmisorConfig {
    const current = this.getEmisor();
    const ruc = (payload.ruc ?? current.ruc).replace(/\s+/g, '').trim();
    if (!/^(10|20)\d{9}$/.test(ruc)) {
      throw new Error('El RUC del emisor debe tener 11 dígitos válidos (10... o 20...).');
    }
    const razonSocial = (payload.razonSocial ?? current.razonSocial).trim();
    const direccion = (payload.direccion ?? current.direccion).trim();
    const ubigeo = (payload.ubigeo ?? current.ubigeo).trim();
    if (!razonSocial || !direccion || !/^\d{6}$/.test(ubigeo)) {
      throw new Error('Completa Razón Social, Dirección y Ubigeo (6 dígitos) del emisor.');
    }

    db.prepare(
      `UPDATE emisor_config SET
        ruc = ?, razon_social = ?, nombre_comercial = ?, direccion = ?,
        departamento = ?, provincia = ?, distrito = ?, ubigeo = ?, telefono = ?
       WHERE id = 1`
    ).run(
      ruc,
      razonSocial,
      (payload.nombreComercial ?? current.nombreComercial).trim(),
      direccion,
      (payload.departamento ?? current.departamento).trim().toUpperCase(),
      (payload.provincia ?? current.provincia).trim().toUpperCase(),
      (payload.distrito ?? current.distrito).trim().toUpperCase(),
      ubigeo,
      (payload.telefono ?? current.telefono).trim()
    );
    return this.getEmisor();
  },

  listSeries(tipocomp?: SunatCompType): SunatSeries[] {
    const rows = tipocomp
      ? (db
          .prepare('SELECT * FROM sunat_series WHERE tipocomp = ? ORDER BY local_id ASC, id ASC')
          .all(tipocomp) as Record<string, unknown>[])
      : (db
          .prepare('SELECT * FROM sunat_series ORDER BY tipocomp ASC, local_id ASC, id ASC')
          .all() as Record<string, unknown>[]);
    return rows.map((r) => ({
      id: Number(r.id),
      tipocomp: String(r.tipocomp) as SunatCompType,
      serie: String(r.serie),
      correlativo: Number(r.correlativo),
      localId: Number(r.local_id),
    }));
  },

  searchUbigeos(q?: string): UbigeoEntry[] {
    const query = (q || '').trim();
    const rows = query
      ? (db
          .prepare(
            `SELECT * FROM ubigeos
             WHERE ubigeo LIKE ? OR distrito LIKE ? OR provincia LIKE ? OR departamento LIKE ?
             ORDER BY ubigeo ASC LIMIT 25`
          )
          .all(`%${query}%`, `%${query}%`, `%${query}%`, `%${query}%`) as Record<string, unknown>[])
      : (db.prepare('SELECT * FROM ubigeos ORDER BY ubigeo ASC LIMIT 35').all() as Record<
          string,
          unknown
        >[]);
    return rows.map((r) => ({
      ubigeo: String(r.ubigeo),
      distrito: String(r.distrito),
      provincia: String(r.provincia),
      departamento: String(r.departamento),
    }));
  },

  listLocales(): StoreLocal[] {
    const rows = db
      .prepare(
        'SELECT id, nombre, tipo, direccion, telefono, numero_serie FROM locales WHERE estado = 1 ORDER BY id ASC'
      )
      .all() as Record<string, unknown>[];
    return rows.map((r) => ({
      id: Number(r.id),
      nombre: String(r.nombre),
      tipo: String(r.tipo) as 'ALMACEN' | 'TIENDA',
      direccion: String(r.direccion),
      telefono: String(r.telefono || ''),
      numeroSerie: Number(r.numero_serie || 1),
    }));
  },

  getLocalById(id: number): StoreLocal | null {
    const r = db
      .prepare(
        'SELECT id, nombre, tipo, direccion, telefono, numero_serie FROM locales WHERE id = ? AND estado = 1'
      )
      .get(id) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: Number(r.id),
      nombre: String(r.nombre),
      tipo: String(r.tipo) as 'ALMACEN' | 'TIENDA',
      direccion: String(r.direccion),
      telefono: String(r.telefono || ''),
      numeroSerie: Number(r.numero_serie || 1),
    };
  },

  listProducts(filters?: { q?: string; category?: string; sort?: string }): Product[] {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (filters?.category && filters.category !== 'Todos') {
      clauses.push('category = ?');
      params.push(filters.category);
    }
    if (filters?.q && filters.q.trim().length > 0) {
      const pattern = `%${filters.q.trim()}%`;
      clauses.push(
        '(name LIKE ? OR brand LIKE ? OR category LIKE ? OR description LIKE ? OR sku LIKE ?)'
      );
      params.push(pattern, pattern, pattern, pattern, pattern);
    }

    let orderBy = 'featured DESC, id DESC';
    if (filters?.sort === 'price_asc') orderBy = 'price ASC';
    if (filters?.sort === 'price_desc') orderBy = 'price DESC';
    if (filters?.sort === 'newest') orderBy = 'id DESC';

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM products ${whereSql} ORDER BY ${orderBy}`)
      .all(...params) as Record<string, unknown>[];
    return rows.map(mapProductRow);
  },

  getProductById(id: number): Product | null {
    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? mapProductRow(row) : null;
  },

  createProduct(data: {
    sku: string;
    name: string;
    brand: string;
    category: string;
    description: string;
    price: number;
    compareAtPrice: number | null;
    stock: number;
    imageUrl: string;
    shippingLabel: string;
    specs: string[];
    variants: string[];
    featured: boolean;
  }): Product {
    const result = db
      .prepare(
        `INSERT INTO products (
          sku, name, brand, category, description, price, compare_at_price,
          stock, image_url, image_position, rating, review_count, shipping_label,
          specs_json, variants_json, featured
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'center', 5.0, 1, ?, ?, ?, ?)`
      )
      .run(
        data.sku,
        data.name,
        data.brand,
        data.category,
        data.description,
        data.price,
        data.compareAtPrice,
        data.stock,
        data.imageUrl,
        data.shippingLabel,
        JSON.stringify(data.specs),
        JSON.stringify(data.variants),
        data.featured ? 1 : 0
      );
    return this.getProductById(Number(result.lastInsertRowid))!;
  },

  updateProduct(
    id: number,
    data: Partial<{
      sku: string;
      name: string;
      brand: string;
      category: string;
      description: string;
      price: number;
      compareAtPrice: number | null;
      stock: number;
      imageUrl: string;
      shippingLabel: string;
      specs: string[];
      variants: string[];
      featured: boolean;
    }>
  ): Product | null {
    const existing = this.getProductById(id);
    if (!existing) return null;

    db.prepare(
      `UPDATE products SET
        sku = ?, name = ?, brand = ?, category = ?, description = ?,
        price = ?, compare_at_price = ?, stock = ?, image_url = ?,
        shipping_label = ?, specs_json = ?, variants_json = ?, featured = ?
       WHERE id = ?`
    ).run(
      data.sku ?? existing.sku,
      data.name ?? existing.name,
      data.brand ?? existing.brand,
      data.category ?? existing.category,
      data.description ?? existing.description,
      data.price ?? existing.price,
      data.compareAtPrice !== undefined ? data.compareAtPrice : existing.compareAtPrice,
      data.stock ?? existing.stock,
      data.imageUrl ?? existing.imageUrl,
      data.shippingLabel ?? existing.shippingLabel,
      JSON.stringify(data.specs ?? existing.specs),
      JSON.stringify(data.variants ?? existing.variants),
      data.featured !== undefined ? (data.featured ? 1 : 0) : existing.featured ? 1 : 0,
      id
    );

    return this.getProductById(id);
  },

  deleteProduct(id: number): boolean {
    const res = db.prepare('DELETE FROM products WHERE id = ?').run(id);
    return res.changes > 0;
  },

  createOrder(input: {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    receiptType: SunatReceiptType;
    docType: SunatDocType;
    docNumber: string;
    businessName: string;
    deliveryType: DeliveryType;
    pickupLocalId: number | null;
    shippingAddress: string;
    shippingDistrict: string;
    shippingReference: string;
    paymentMethod: PaymentMethod;
    paymentDetails: string;
    paymentMode?: 'full' | 'partial' | 'cod';
    upfrontAmount?: number;
    items: Array<{ productId: number; variant: string; quantity: number }>;
  }): Order {
    const createTx = db.transaction(() => {
      let subtotal = 0;
      const verifiedItems: Array<{
        productId: number;
        name: string;
        imageUrl: string;
        variant: string;
        unitPrice: number;
        quantity: number;
      }> = [];

      for (const reqItem of input.items) {
        const product = this.getProductById(reqItem.productId);
        if (!product) {
          throw new Error(`Producto #${reqItem.productId} no encontrado.`);
        }
        const qty = Math.max(1, Math.floor(reqItem.quantity));
        if (product.stock < qty) {
          throw new Error(
            `Stock insuficiente para ${product.name} (disponible: ${product.stock}).`
          );
        }
        subtotal += product.price * qty;
        verifiedItems.push({
          productId: product.id,
          name: product.name,
          imageUrl: product.imageUrl,
          variant: reqItem.variant || product.variants[0] || 'Estándar',
          unitPrice: product.price,
          quantity: qty,
        });
      }

      let resolvedAddress = input.shippingAddress;
      let resolvedDistrict = input.shippingDistrict;
      let pickupLocalName = '';
      if (input.deliveryType === 'LOCAL') {
        const local = input.pickupLocalId ? this.getLocalById(input.pickupLocalId) : null;
        if (!local) {
          throw new Error('Selecciona una tienda válida para el recojo en local.');
        }
        pickupLocalName = local.nombre;
        resolvedAddress = `Recojo en ${local.nombre} (${local.direccion})`;
        resolvedDistrict = 'Recojo en tienda';
      }

      const shippingCost = input.deliveryType === 'LOCAL' || subtotal >= 250 ? 0 : 18.0;
      const total = Number((subtotal + shippingCost).toFixed(2));
      const opGravadas = Number((total / 1.18).toFixed(2));
      const igvAmount = Number((total - opGravadas).toFixed(2));

      let paidUpfront = total;
      let balanceDue = 0;

      if (input.paymentMethod === 'contra_entrega' || input.paymentMode === 'cod') {
        paidUpfront = 0;
        balanceDue = total;
      } else if (input.paymentMode === 'partial') {
        const requested = Number(input.upfrontAmount);
        if (!Number.isFinite(requested) || requested < 10 || requested >= total) {
          throw new Error(
            `El adelanto inicial debe ser al menos S/ 10.00 y menor al total (S/ ${total.toFixed(2)}).`
          );
        }
        paidUpfront = Number(requested.toFixed(2));
        balanceDue = Number((total - paidUpfront).toFixed(2));
      }

      // Allocate SUNAT Proforma series & correlativo (tipocomp = '10', e.g. P001)
      const profSerie = allocateNextCorrelativo('10', null, 'P001');
      const pagoVerificado = input.paymentMethod !== 'contra_entrega' ? 1 : 0;

      const randomNum = Math.floor(1000 + Math.random() * 8999);
      const trackingCode = `MRV-2026-${randomNum}`;
      const courier =
        input.deliveryType === 'LOCAL' ? `Recojo en ${pickupLocalName}` : 'Mercova Express GPS';
      const estimatedDelivery =
        input.deliveryType === 'LOCAL'
          ? 'Listo para recoger en 2 horas'
          : 'Mañana entre 10:00 y 18:00';

      const orderRes = db
        .prepare(
          `INSERT INTO orders (
            tracking_code, customer_name, customer_email, customer_phone,
            receipt_type, doc_type, doc_number, business_name,
            delivery_type, pickup_local_id, pickup_local_name,
            shipping_address, shipping_district, shipping_reference,
            payment_method, payment_details, subtotal, op_gravadas, igv_amount, shipping_cost, total,
            paid_upfront, balance_due,
            status, courier, estimated_delivery,
            tipocomp, serie, correlativo, estado_sunat, pago_verificado
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmado', ?, ?, '10', ?, ?, 'pendiente', ?)`
        )
        .run(
          trackingCode,
          input.customerName,
          input.customerEmail,
          input.customerPhone,
          input.receiptType,
          input.docType,
          input.docNumber,
          input.businessName,
          input.deliveryType,
          input.pickupLocalId,
          pickupLocalName,
          resolvedAddress,
          resolvedDistrict,
          input.shippingReference,
          input.paymentMethod,
          input.paymentDetails,
          Number(subtotal.toFixed(2)),
          opGravadas,
          igvAmount,
          shippingCost,
          total,
          paidUpfront,
          balanceDue,
          courier,
          estimatedDelivery,
          profSerie.serie,
          profSerie.correlativo,
          pagoVerificado
        );

      const orderId = Number(orderRes.lastInsertRowid);

      const insertItem = db.prepare(
        `INSERT INTO order_items (order_id, product_id, name, image_url, variant, unit_price, quantity)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      const decrementStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');

      for (const vi of verifiedItems) {
        insertItem.run(
          orderId,
          vi.productId,
          vi.name,
          vi.imageUrl,
          vi.variant,
          vi.unitPrice,
          vi.quantity
        );
        decrementStock.run(vi.quantity, vi.productId);
      }

      const sunatDesc =
        input.receiptType === '01'
          ? `Factura 01 solicitada · RUC ${input.docNumber}`
          : `Boleta 03 solicitada · Doc. ${input.docNumber}`;

      const paymentLabel =
        input.paymentMethod === 'contra_entrega'
          ? `Proforma ${profSerie.serie}-${padCorrelativo(profSerie.correlativo)} · Contra entrega (S/ ${balanceDue.toFixed(2)})`
          : balanceDue > 0
            ? `Proforma ${profSerie.serie}-${padCorrelativo(profSerie.correlativo)} · Adelanto S/ ${paidUpfront.toFixed(2)} · Saldo S/ ${balanceDue.toFixed(2)}`
            : `Proforma ${profSerie.serie}-${padCorrelativo(profSerie.correlativo)} · Pago verificado`;

      db.prepare(
        `INSERT INTO tracking_events (order_id, status, title, location, description, courier, progress_percent)
         VALUES (?, 'confirmado', ?, ?, ?, ?, 15)`
      ).run(
        orderId,
        paymentLabel,
        'Centro de Pedidos Mercova — Lima',
        `Pedido ${trackingCode} registrado como Proforma SUNAT (${sunatDesc}). ${
          input.deliveryType === 'LOCAL'
            ? `Preparando para recojo en ${pickupLocalName}.`
            : `Preparando despacho hacia ${resolvedDistrict}.`
        }`,
        courier
      );

      return orderId;
    });

    const newOrderId = createTx();
    return this.getOrderById(newOrderId)!;
  },

  verifyOrderPayment(orderId: number, verified: boolean): Order | null {
    const existing = this.getOrderById(orderId);
    if (!existing) return null;
    db.prepare("UPDATE orders SET pago_verificado = ?, updated_at = datetime('now') WHERE id = ?").run(
      verified ? 1 : 0,
      orderId
    );
    return this.getOrderById(orderId);
  },

  emitComprobanteFromProforma(
    proformaId: number,
    input: {
      tipocomp: '01' | '03';
      idserie?: number | null;
      docType?: SunatDocType;
      docNumber?: string;
      businessName?: string;
    }
  ): { proforma: Order; comprobante: Order } {
    const tx = db.transaction(() => {
      const proforma = this.getOrderById(proformaId);
      if (!proforma) {
        throw new Error('Proforma no encontrada.');
      }
      if (proforma.tipocomp !== '10') {
        throw new Error('Este documento ya es un comprobante electrónico emitido.');
      }
      if (proforma.ventaConvertidaId || proforma.estadoSunat === 'convertida') {
        throw new Error('Esta Proforma ya fue convertida en comprobante SUNAT.');
      }

      const targetTipocomp = input.tipocomp;
      const docNumber = (input.docNumber ?? proforma.docNumber).replace(/\s+/g, '').trim();
      const docType = (
        input.docType ?? (targetTipocomp === '01' ? '6' : proforma.docType)
      ) as SunatDocType;
      const businessName = (
        input.businessName ??
        proforma.businessName ??
        proforma.customerName
      ).trim();

      if (targetTipocomp === '01') {
        if (docType !== '6' || !/^(10|20)\d{9}$/.test(docNumber)) {
          throw new Error(
            'Para emitir Factura Electrónica (01) se requiere RUC válido de 11 dígitos (10... o 20...).'
          );
        }
        if (!businessName) {
          throw new Error('Ingresa la Razón Social del cliente para emitir Factura (01).');
        }
      } else if (!docNumber || docNumber.length < 8) {
        throw new Error('Para emitir Boleta Electrónica (03) ingresa un DNI o documento válido.');
      }

      const allocated = allocateNextCorrelativo(targetTipocomp, input.idserie ?? null);
      const emisor = this.getEmisor();
      const now = new Date();
      const fechaEmision = now.toISOString().slice(0, 10);
      const horaEmision = now.toISOString().slice(11, 19);

      const xmlFilename = `${emisor.ruc}-${targetTipocomp}-${allocated.serie}-${padCorrelativo(allocated.correlativo)}.XML`;
      const xmlItems = buildOrderXmlItems(proforma);
      const xmlContent = buildInvoiceXml(
        emisor,
        {
          tipodoc: docType,
          nrodoc: docNumber,
          razonSocial: businessName,
          direccion: proforma.shippingAddress || 'Lima',
        },
        {
          tipocomp: targetTipocomp,
          serie: allocated.serie,
          correlativo: allocated.correlativo,
          fechaEmision,
          horaEmision,
          moneda: 'PEN',
          opGravadas: proforma.opGravadas,
          igv: proforma.igvAmount,
          total: proforma.total,
          formaPagoTipo: proforma.balanceDueOnDelivery > 0 ? 'Credito' : 'Contado',
          montoPendiente: proforma.balanceDueOnDelivery,
        },
        xmlItems
      );

      const newTrackingCode = `${allocated.serie}-${padCorrelativo(allocated.correlativo)}`;
      const res = db
        .prepare(
          `INSERT INTO orders (
            tracking_code, customer_name, customer_email, customer_phone,
            receipt_type, doc_type, doc_number, business_name,
            delivery_type, pickup_local_id, pickup_local_name,
            shipping_address, shipping_district, shipping_reference,
            payment_method, payment_details, subtotal, op_gravadas, igv_amount, shipping_cost, total,
            paid_upfront, balance_due,
            status, courier, estimated_delivery,
            tipocomp, serie, correlativo, estado_sunat, pago_verificado,
            proforma_origen_id, xml_filename, xml_content
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'aceptada', 1, ?, ?, ?)`
        )
        .run(
          newTrackingCode,
          proforma.customerName,
          proforma.customerEmail,
          proforma.customerPhone,
          targetTipocomp,
          docType,
          docNumber,
          businessName,
          proforma.deliveryType,
          proforma.pickupLocalId,
          proforma.pickupLocalName,
          proforma.shippingAddress,
          proforma.shippingDistrict,
          proforma.shippingReference,
          proforma.paymentMethod,
          proforma.paymentDetails,
          proforma.subtotal,
          proforma.opGravadas,
          proforma.igvAmount,
          proforma.shippingCost,
          proforma.total,
          proforma.paidUpfront,
          proforma.balanceDueOnDelivery,
          proforma.status,
          proforma.courier,
          proforma.estimatedDelivery,
          targetTipocomp,
          allocated.serie,
          allocated.correlativo,
          proformaId,
          xmlFilename,
          xmlContent
        );

      const comprobanteId = Number(res.lastInsertRowid);

      const insertItem = db.prepare(
        `INSERT INTO order_items (order_id, product_id, name, image_url, variant, unit_price, quantity)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const it of proforma.items) {
        insertItem.run(
          comprobanteId,
          it.productId,
          it.name,
          it.imageUrl,
          it.variant,
          it.unitPrice,
          it.quantity
        );
      }

      const compLabel =
        targetTipocomp === '01' ? 'Factura Electrónica' : 'Boleta de Venta Electrónica';
      const compCode = `${allocated.serie}-${padCorrelativo(allocated.correlativo)}`;

      // Copy existing tracking history + SUNAT emission event to comprobante
      const insEv = db.prepare(
        `INSERT INTO tracking_events (order_id, status, title, location, description, courier, progress_percent, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const ev of proforma.trackingEvents) {
        insEv.run(
          comprobanteId,
          ev.status,
          ev.title,
          ev.location,
          ev.description,
          ev.courier,
          ev.progressPercent,
          ev.timestamp
        );
      }
      const latestProgress =
        proforma.trackingEvents[proforma.trackingEvents.length - 1]?.progressPercent ?? 15;
      insEv.run(
        comprobanteId,
        proforma.status,
        `${compLabel} ${compCode} emitida (SUNAT UBL 2.1)`,
        'Facturación Electrónica Mercova',
        `Comprobante generado desde Proforma ${proforma.serie}-${padCorrelativo(proforma.correlativo)}.`,
        proforma.courier,
        latestProgress,
        now.toISOString().replace('T', ' ').slice(0, 19)
      );

      // Mark Proforma as converted & append event on Proforma too so customer tracking sees it
      db.prepare(
        `UPDATE orders SET
          estado_sunat = 'convertida',
          venta_convertida_id = ?,
          pago_verificado = 1,
          receipt_type = ?,
          doc_type = ?,
          doc_number = ?,
          business_name = ?,
          updated_at = datetime('now')
         WHERE id = ?`
      ).run(comprobanteId, targetTipocomp, docType, docNumber, businessName, proformaId);

      insEv.run(
        proformaId,
        proforma.status,
        `${compLabel} ${compCode} emitida`,
        'Facturación Electrónica Mercova',
        `Tu Proforma ${proforma.serie}-${padCorrelativo(proforma.correlativo)} fue convertida a ${compLabel} ${compCode}.`,
        proforma.courier,
        latestProgress,
        now.toISOString().replace('T', ' ').slice(0, 19)
      );

      return { proformaId, comprobanteId };
    });

    const ids = tx();
    return {
      proforma: this.getOrderById(ids.proformaId)!,
      comprobante: this.getOrderById(ids.comprobanteId)!,
    };
  },

  getOrderById(id: number): Order | null {
    const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? mapOrderRow(row) : null;
  },

  getOrderByTrackingCode(code: string): Order | null {
    const row = db
      .prepare('SELECT * FROM orders WHERE UPPER(tracking_code) = UPPER(?)')
      .get(code.trim()) as Record<string, unknown> | undefined;
    return row ? mapOrderRow(row) : null;
  },

  listOrders(): Order[] {
    const rows = db.prepare('SELECT * FROM orders ORDER BY id DESC').all() as Record<
      string,
      unknown
    >[];
    return rows.map(mapOrderRow);
  },

  listRecentTrackingSummaries(): Array<{
    trackingCode: string;
    status: OrderStatus;
    district: string;
    total: number;
    createdAt: string;
  }> {
    const rows = db
      .prepare(
        "SELECT tracking_code, status, shipping_district, total, created_at FROM orders WHERE tipocomp = '10' OR proforma_origen_id IS NULL ORDER BY id DESC LIMIT 5"
      )
      .all() as Record<string, unknown>[];
    return rows.map((r) => ({
      trackingCode: String(r.tracking_code),
      status: String(r.status) as OrderStatus,
      district: String(r.shipping_district),
      total: Number(r.total),
      createdAt: String(r.created_at),
    }));
  },

  updateOrderStatus(
    orderId: number,
    payload: {
      status: OrderStatus;
      title: string;
      location: string;
      description: string;
      courier: string;
      progressPercent: number;
    }
  ): Order | null {
    const existing = this.getOrderById(orderId);
    if (!existing) return null;

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE orders SET status = ?, courier = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(payload.status, payload.courier || existing.courier, orderId);

      db.prepare(
        `INSERT INTO tracking_events (order_id, status, title, location, description, courier, progress_percent)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        orderId,
        payload.status,
        payload.title,
        payload.location,
        payload.description,
        payload.courier || existing.courier,
        payload.progressPercent
      );

      // Sync linked proforma/comprobante if applicable
      const linkedId = existing.ventaConvertidaId || existing.proformaOrigenId;
      if (linkedId) {
        db.prepare(
          `UPDATE orders SET status = ?, courier = ?, updated_at = datetime('now') WHERE id = ?`
        ).run(payload.status, payload.courier || existing.courier, linkedId);
        db.prepare(
          `INSERT INTO tracking_events (order_id, status, title, location, description, courier, progress_percent)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(
          linkedId,
          payload.status,
          payload.title,
          payload.location,
          payload.description,
          payload.courier || existing.courier,
          payload.progressPercent
        );
      }
    });

    tx();
    return this.getOrderById(orderId);
  },

  // ---------------------------------------------------------------------------
  // Guías de Remisión Electrónica (09)
  // ---------------------------------------------------------------------------
  listGuias(): GuiaRemision[] {
    const rows = db.prepare('SELECT * FROM guias_remision ORDER BY id DESC').all() as Record<
      string,
      unknown
    >[];
    return rows.map(mapGuiaRow);
  },

  getGuiaById(id: number): GuiaRemision | null {
    const row = db.prepare('SELECT * FROM guias_remision WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? mapGuiaRow(row) : null;
  },

  createGuiaRemision(input: {
    idserie?: number | null;
    fechaTraslado: string;
    codmotivo: string;
    modalidadTransporte: 'PRIVADO' | 'PUBLICO';
    pesoTotal: number;
    unidadPeso: 'KGM' | 'TNE';
    numBultos?: number | null;
    tipodocDestinatario: SunatDocType;
    rucDestinatario: string;
    razonSocialDestinatario: string;
    direccionDestinatario?: string;
    ubigeoPartida: string;
    direccionPartida: string;
    ubigeoLlegada: string;
    direccionLlegada: string;
    docReferenciaTipo?: string;
    docReferenciaSerie?: string;
    docReferenciaNumero?: number | null;
    vehiculoPlaca?: string;
    conductorTipoDoc?: string;
    conductorNroDoc?: string;
    conductorNombre?: string;
    conductorLicencia?: string;
    transportistaRuc?: string;
    transportistaRazonSocial?: string;
    transportistaRegistroMtc?: string;
    observaciones?: string;
    items: Array<{
      codigoProducto?: string;
      descripcion: string;
      cantidad: number;
      unidad?: string;
    }>;
  }): GuiaRemision {
    const tx = db.transaction(() => {
      if (!input.fechaTraslado) {
        throw new Error('Ingresa la fecha de inicio de traslado.');
      }
      if (!input.rucDestinatario || !input.razonSocialDestinatario) {
        throw new Error('Completa el documento y Razón Social/Nombre del destinatario.');
      }
      if (!/^\d{6}$/.test(input.ubigeoPartida) || !input.direccionPartida.trim()) {
        throw new Error('Ingresa un Ubigeo de partida válido (6 dígitos) y dirección.');
      }
      if (!/^\d{6}$/.test(input.ubigeoLlegada) || !input.direccionLlegada.trim()) {
        throw new Error('Ingresa un Ubigeo de llegada válido (6 dígitos) y dirección.');
      }
      if (!Number.isFinite(input.pesoTotal) || input.pesoTotal <= 0) {
        throw new Error('El peso bruto total debe ser mayor a 0.');
      }
      if (!Array.isArray(input.items) || input.items.length === 0) {
        throw new Error('Agrega al menos un bien a trasladar en la Guía de Remisión.');
      }

      const motivoObj = SUNAT_GRE_MOTIVOS.find((m) => m.codigo === input.codmotivo);
      if (!motivoObj) {
        throw new Error('Motivo de traslado SUNAT (Catálogo 20) inválido.');
      }

      // SUNAT regla: motivo 14 limpia documento de referencia
      let docRefTipo = (input.docReferenciaTipo || '').trim();
      let docRefSerie = (input.docReferenciaSerie || '').trim().toUpperCase();
      let docRefNum = input.docReferenciaNumero ?? null;
      if (input.codmotivo === '14') {
        docRefTipo = '';
        docRefSerie = '';
        docRefNum = null;
      }

      const modalidad = input.modalidadTransporte === 'PUBLICO' ? 'PUBLICO' : 'PRIVADO';
      let vehiculoPlaca = (input.vehiculoPlaca || '').trim().toUpperCase();
      let conductorTipoDoc = (input.conductorTipoDoc || '1').trim();
      let conductorNroDoc = (input.conductorNroDoc || '').trim();
      let conductorNombre = (input.conductorNombre || '').trim();
      let conductorLicencia = (input.conductorLicencia || '').trim().toUpperCase();
      let transportistaRuc = (input.transportistaRuc || '').trim();
      let transportistaRazon = (input.transportistaRazonSocial || '').trim();
      let transportistaMtc = (input.transportistaRegistroMtc || '').trim();

      if (modalidad === 'PRIVADO') {
        if (!vehiculoPlaca || !conductorNroDoc || !conductorNombre || !conductorLicencia) {
          throw new Error(
            'Para Transporte Privado (02) completa placa, DNI/doc, nombre y licencia del conductor.'
          );
        }
        transportistaRuc = '';
        transportistaRazon = '';
        transportistaMtc = '';
      } else {
        if (!/^(10|20)\d{9}$/.test(transportistaRuc) || !transportistaRazon) {
          throw new Error(
            'Para Transporte Público (01) ingresa el RUC (11 dígitos) y Razón Social de la empresa transportista.'
          );
        }
        vehiculoPlaca = '';
        conductorNroDoc = '';
        conductorNombre = '';
        conductorLicencia = '';
      }

      const allocated = allocateNextCorrelativo('09', input.idserie ?? null, 'T001');
      const emisor = this.getEmisor();
      const now = new Date();
      const fechaEmision = now.toISOString().slice(0, 10);
      const horaEmision = now.toISOString().slice(11, 19);

      const detalleNorm: GuiaRemisionItem[] = input.items.map((it, idx) => ({
        item: idx + 1,
        codigoProducto: String(it.codigoProducto || idx + 1),
        descripcion: String(it.descripcion || '').trim(),
        cantidad: Math.max(0.01, Number(it.cantidad || 1)),
        unidad: String(it.unidad || 'NIU'),
      }));

      const xmlFilename = `${emisor.ruc}-09-${allocated.serie}-${padCorrelativo(allocated.correlativo)}.XML`;
      const xmlContent = buildDespatchAdviceXml(
        emisor,
        {
          serie: allocated.serie,
          correlativo: allocated.correlativo,
          fechaEmision,
          horaEmision,
          fechaTraslado: input.fechaTraslado,
          codmotivo: input.codmotivo,
          descripcionMotivo: motivoObj.descripcion,
          modalidadTransporte: modalidad,
          pesoTotal: input.pesoTotal,
          unidadPeso: input.unidadPeso === 'TNE' ? 'TNE' : 'KGM',
          numBultos: input.numBultos ?? null,
          tipodocDestinatario: input.tipodocDestinatario,
          rucDestinatario: input.rucDestinatario.trim(),
          razonSocialDestinatario: input.razonSocialDestinatario.trim(),
          ubigeoPartida: input.ubigeoPartida.trim(),
          direccionPartida: input.direccionPartida.trim(),
          ubigeoLlegada: input.ubigeoLlegada.trim(),
          direccionLlegada: input.direccionLlegada.trim(),
          vehiculoPlaca,
          conductorTipoDoc,
          conductorNroDoc,
          conductorNombre,
          conductorLicencia,
          transportistaRuc,
          transportistaRazonSocial: transportistaRazon,
          observaciones: (input.observaciones || '').trim(),
        },
        detalleNorm
      );

      const res = db
        .prepare(
          `INSERT INTO guias_remision (
            serie, correlativo, fecha_emision, hora_emision, fecha_traslado,
            codmotivo, descripcion_motivo, modalidad_transporte, peso_total, unidad_peso, num_bultos,
            tipodoc_destinatario, ruc_destinatario, razon_social_destinatario, direccion_destinatario,
            ubigeo_partida, direccion_partida, ubigeo_llegada, direccion_llegada,
            doc_referencia_tipo, doc_referencia_serie, doc_referencia_numero,
            vehiculo_placa, conductor_tipo_doc, conductor_nro_doc, conductor_nombre, conductor_licencia,
            transportista_ruc, transportista_razon_social, transportista_registro_mtc,
            observaciones, estado_sunat, xml_filename, xml_content
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'aceptada', ?, ?)`
        )
        .run(
          allocated.serie,
          allocated.correlativo,
          fechaEmision,
          horaEmision,
          input.fechaTraslado,
          input.codmotivo,
          motivoObj.descripcion,
          modalidad,
          Number(input.pesoTotal),
          input.unidadPeso === 'TNE' ? 'TNE' : 'KGM',
          input.numBultos ?? null,
          input.tipodocDestinatario,
          input.rucDestinatario.trim(),
          input.razonSocialDestinatario.trim(),
          (input.direccionDestinatario || input.direccionLlegada).trim(),
          input.ubigeoPartida.trim(),
          input.direccionPartida.trim(),
          input.ubigeoLlegada.trim(),
          input.direccionLlegada.trim(),
          docRefTipo,
          docRefSerie,
          docRefNum,
          vehiculoPlaca,
          conductorTipoDoc,
          conductorNroDoc,
          conductorNombre,
          conductorLicencia,
          transportistaRuc,
          transportistaRazon,
          transportistaMtc,
          (input.observaciones || '').trim(),
          xmlFilename,
          xmlContent
        );

      const guiaId = Number(res.lastInsertRowid);
      const insDet = db.prepare(
        `INSERT INTO guia_remision_detalle (guia_id, item, codigo_producto, descripcion, cantidad, unidad)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const d of detalleNorm) {
        insDet.run(guiaId, d.item, d.codigoProducto, d.descripcion, d.cantidad, d.unidad);
      }
      return guiaId;
    });

    const id = tx();
    return this.getGuiaById(id)!;
  },

  // ---------------------------------------------------------------------------
  // Notas de Crédito Electrónica (07)
  // ---------------------------------------------------------------------------
  listNotasCredito(): NotaCredito[] {
    const rows = db.prepare('SELECT * FROM notas_credito ORDER BY id DESC').all() as Record<
      string,
      unknown
    >[];
    return rows.map(mapNotaCreditoRow);
  },

  getNotaCreditoById(id: number): NotaCredito | null {
    const row = db.prepare('SELECT * FROM notas_credito WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? mapNotaCreditoRow(row) : null;
  },

  createNotaCredito(input: { ventaRefId: number; codmotivo: string; motivoExtra?: string }): NotaCredito {
    const tx = db.transaction(() => {
      const refOrder = this.getOrderById(input.ventaRefId);
      if (!refOrder) {
        throw new Error('Comprobante de referencia no encontrado.');
      }
      if (refOrder.tipocomp !== '01' && refOrder.tipocomp !== '03') {
        throw new Error(
          'Solo se puede emitir Nota de Crédito sobre una Factura (01) o Boleta (03) emitida.'
        );
      }
      if (refOrder.estadoSunat === 'anulada') {
        throw new Error(
          `El comprobante ${refOrder.serie}-${padCorrelativo(refOrder.correlativo)} ya fue anulado mediante Nota de Crédito.`
        );
      }

      const motivoObj = SUNAT_NC_MOTIVOS.find((m) => m.codigo === input.codmotivo);
      if (!motivoObj) {
        throw new Error('Motivo de Nota de Crédito (Catálogo 09) inválido.');
      }

      const seriesPrefix = refOrder.tipocomp === '01' ? 'FC' : 'BC';
      const allocated = allocateNextCorrelativo('07', null, seriesPrefix);
      const emisor = this.getEmisor();
      const fechaEmision = new Date().toISOString().slice(0, 10);
      const motivoDesc = input.motivoExtra?.trim()
        ? `${motivoObj.descripcion} — ${input.motivoExtra.trim()}`
        : motivoObj.descripcion;

      const detalleItems: NotaCreditoItem[] = refOrder.items.map((it, idx) => {
        const precioUnit = Number(it.unitPrice.toFixed(2));
        const valorUnit = Number((precioUnit / 1.18).toFixed(2));
        const impLine = Number((precioUnit * it.quantity).toFixed(2));
        const valLine = Number((impLine / 1.18).toFixed(2));
        const igvLine = Number((impLine - valLine).toFixed(2));
        return {
          item: idx + 1,
          productId: it.productId,
          descripcion: `${it.name} (${it.variant})`,
          cantidad: it.quantity,
          valorUnitario: valorUnit,
          precioUnitario: precioUnit,
          igv: igvLine,
          valorTotal: valLine,
          importeTotal: impLine,
          unidad: 'NIU',
        };
      });

      const xmlFilename = `${emisor.ruc}-07-${allocated.serie}-${padCorrelativo(allocated.correlativo)}.XML`;
      const xmlContent = buildCreditNoteXml(
        emisor,
        {
          tipodoc: refOrder.docType,
          nrodoc: refOrder.docNumber,
          razonSocial: refOrder.businessName || refOrder.customerName,
          direccion: refOrder.shippingAddress || 'Lima',
        },
        {
          serie: allocated.serie,
          correlativo: allocated.correlativo,
          fechaEmision,
          moneda: 'PEN',
          serieRef: refOrder.serie,
          correlativoRef: refOrder.correlativo,
          tipodocRef: refOrder.tipocomp,
          codmotivo: input.codmotivo,
          motivoDescripcion: motivoDesc,
          opGravadas: refOrder.opGravadas,
          igv: refOrder.igvAmount,
          total: refOrder.total,
        },
        detalleItems
      );

      const res = db
        .prepare(
          `INSERT INTO notas_credito (
            serie, correlativo, fecha_emision, codmoneda, op_gravadas, igv, total,
            doc_type, doc_number, razon_social, direccion,
            venta_ref_id, tipocomp_ref, serie_ref, correlativo_ref,
            codmotivo, motivo_descripcion, estado_sunat, xml_filename, xml_content
          ) VALUES (?, ?, ?, 'PEN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'aceptada', ?, ?)`
        )
        .run(
          allocated.serie,
          allocated.correlativo,
          fechaEmision,
          refOrder.opGravadas,
          refOrder.igvAmount,
          refOrder.total,
          refOrder.docType,
          refOrder.docNumber,
          refOrder.businessName || refOrder.customerName,
          refOrder.shippingAddress || 'Lima',
          refOrder.id,
          refOrder.tipocomp,
          refOrder.serie,
          refOrder.correlativo,
          input.codmotivo,
          motivoDesc,
          xmlFilename,
          xmlContent
        );

      const notaId = Number(res.lastInsertRowid);
      const insDet = db.prepare(
        `INSERT INTO nota_credito_detalle (
          nota_id, item, product_id, descripcion, cantidad, valor_unitario, precio_unitario,
          igv, valor_total, importe_total, unidad
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const restoreStock = db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?');

      for (const d of detalleItems) {
        insDet.run(
          notaId,
          d.item,
          d.productId,
          d.descripcion,
          d.cantidad,
          d.valorUnitario,
          d.precioUnitario,
          d.igv,
          d.valorTotal,
          d.importeTotal,
          d.unidad
        );
        restoreStock.run(d.cantidad, d.productId);
      }

      // Mark referenced invoice as anulada
      db.prepare("UPDATE orders SET estado_sunat = 'anulada', updated_at = datetime('now') WHERE id = ?").run(
        refOrder.id
      );

      return notaId;
    });

    const id = tx();
    return this.getNotaCreditoById(id)!;
  },

  getXmlDocument(
    kind: 'venta' | 'guia' | 'nc',
    id: number
  ): { filename: string; content: string } | null {
    const table =
      kind === 'venta'
        ? 'orders'
        : kind === 'guia'
          ? 'guias_remision'
          : 'notas_credito';
    const row = db
      .prepare(`SELECT xml_filename, xml_content FROM ${table} WHERE id = ?`)
      .get(id) as { xml_filename: string; xml_content: string } | undefined;
    if (!row || !row.xml_filename || !row.xml_content) return null;
    return { filename: row.xml_filename, content: row.xml_content };
  },

  getStats(): StoreStats {
    const revRow = db
      .prepare(
        "SELECT COALESCE(SUM(total), 0) as rev, COUNT(*) as cnt FROM orders WHERE estado_sunat NOT IN ('convertida', 'anulada')"
      )
      .get() as { rev: number; cnt: number };
    const activeRow = db
      .prepare(
        "SELECT COUNT(*) as cnt FROM orders WHERE status != 'entregado' AND estado_sunat != 'convertida'"
      )
      .get() as { cnt: number };
    const prodRow = db
      .prepare(
        'SELECT COUNT(*) as cnt, SUM(CASE WHEN stock <= 5 THEN 1 ELSE 0 END) as low_stock FROM products'
      )
      .get() as { cnt: number; low_stock: number | null };
    const profRow = db
      .prepare(
        "SELECT COUNT(*) as cnt FROM orders WHERE tipocomp = '10' AND estado_sunat = 'pendiente'"
      )
      .get() as { cnt: number };
    const invRow = db
      .prepare(
        "SELECT COUNT(*) as cnt FROM orders WHERE tipocomp IN ('01', '03') AND estado_sunat = 'aceptada'"
      )
      .get() as { cnt: number };

    const totalOrders = Number(revRow.cnt || 0);
    const totalRevenue = Number(revRow.rev || 0);

    return {
      totalRevenue,
      totalOrders,
      activeShipments: Number(activeRow.cnt || 0),
      totalProducts: Number(prodRow.cnt || 0),
      lowStockCount: Number(prodRow.low_stock || 0),
      averageTicket: totalOrders > 0 ? totalRevenue / totalOrders : 0,
      pendingProformas: Number(profRow.cnt || 0),
      emittedInvoices: Number(invRow.cnt || 0),
      dbEngine: 'SQLite (Local) / MySQL u619026678_weallytumex (Hostinger)',
      hostingerCompatible: 'Compatible 1:1 con tu ERP PHP + MySQL SUNAT',
    };
  },

  generateHostingerSqlDump(): string {
    const extPath = path.resolve(process.cwd(), 'hostinger_php_bridge', 'tienda_extension.sql');
    const extSql = fs.existsSync(extPath) ? fs.readFileSync(extPath, 'utf8') : '';

    const esc = (val: string | number | null | undefined): string => {
      if (val === null || val === undefined) return 'NULL';
      if (typeof val === 'number') return String(val);
      return `'${String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
    };

    const lines: string[] = [
      '-- ============================================================================',
      '-- SCRIPT DE INTEGRACION CON TU BASE DE DATOS SUNAT: u619026678_weallytumex',
      `-- Generado: ${new Date().toISOString()}`,
      '-- ============================================================================',
      extSql,
      '',
      '-- Sincronización opcional de productos iniciales en tabla `producto` (solo si faltan)',
      'SET FOREIGN_KEY_CHECKS = 0;',
      '',
    ];

    const products = this.listProducts();
    for (const p of products) {
      lines.push(
        `INSERT INTO \`producto\` (\`codigointerno\`, \`nombre\`, \`precio\`, \`tipo_precio\`, \`precio_incluye_igv\`, \`codigoafectacion\`, \`unidad\`, \`cantidad_presentacion\`, \`requiere_serie\`, \`stock_actual\`, \`descripcion\`, \`categoria\`, \`stock_minimo\`, \`imagen\`, \`estado\`) VALUES (${esc(p.sku)}, ${esc(p.name)}, ${p.price.toFixed(2)}, '01', 1, '10', 'NIU', 1, 0, ${p.stock.toFixed(2)}, ${esc(p.description)}, ${esc(p.category)}, 2, ${esc(p.imageUrl)}, 1) ON DUPLICATE KEY UPDATE \`nombre\`=VALUES(\`nombre\`), \`precio\`=VALUES(\`precio\`), \`stock_actual\`=VALUES(\`stock_actual\`), \`imagen\`=VALUES(\`imagen\`);`
      );
    }

    lines.push('', 'SET FOREIGN_KEY_CHECKS = 1;', '');
    return lines.join('\n');
  },
};
