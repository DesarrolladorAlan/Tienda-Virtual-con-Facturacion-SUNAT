import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRightLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FilePlus2,
  HandCoins,
  Loader2,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Store,
  Trash2,
  Truck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  formatPEN,
  formatSunatCorrelativo,
  SUNAT_DOC_LABELS,
  type ClienteErp,
  type CompraErp,
  type ConductorErp,
  type CreditoErp,
  type DocumentoLookupResult,
  type EmisorConfig,
  type KardexMovimiento,
  type Order,
  type PagoRecibido,
  type PaymentMethod,
  type Product,
  type ProveedorErp,
  type StoreLocal,
  type SunatDocType,
  type TransportistaErp,
  type TrasladoErp,
  type UsuarioErp,
} from '../types';
import type { SunatModalDocument } from './SunatDocumentModal';

export type ErpSectionId =
  | 'productos'
  | 'pedidos'
  | 'pos_proforma'
  | 'guias_notas'
  | 'pagos_recibidos'
  | 'creditos_registro'
  | 'creditos_consulta'
  | 'creditos_vencimientos'
  | 'compras'
  | 'stock_general'
  | 'kardex'
  | 'locales'
  | 'traslados'
  | 'clientes'
  | 'proveedores'
  | 'transportistas'
  | 'usuarios'
  | 'hostinger';

interface ErpModulesProps {
  section: ErpSectionId;
  adminToken: string;
  products: Product[];
  orders: Order[];
  locales: StoreLocal[];
  emisor: EmisorConfig | null;
  onRefreshAll: () => Promise<void>;
  onOpenDocModal: (doc: SunatModalDocument) => void;
  onFeedback: (msg: string) => void;
}

export const ErpModulesTabs: React.FC<ErpModulesProps> = ({
  section,
  adminToken,
  products,
  orders,
  locales,
  onRefreshAll,
  onOpenDocModal,
  onFeedback,
}) => {
  const [clientes, setClientes] = useState<ClienteErp[]>([]);
  const [proveedores, setProveedores] = useState<ProveedorErp[]>([]);
  const [transportistas, setTransportistas] = useState<TransportistaErp[]>([]);
  const [conductores, setConductores] = useState<ConductorErp[]>([]);
  const [compras, setCompras] = useState<CompraErp[]>([]);
  const [kardex, setKardex] = useState<KardexMovimiento[]>([]);
  const [pagos, setPagos] = useState<PagoRecibido[]>([]);
  const [creditos, setCreditos] = useState<CreditoErp[]>([]);
  const [traslados, setTraslados] = useState<TrasladoErp[]>([]);
  const [usuarios, setUsuarios] = useState<UsuarioErp[]>([]);
  const [loading, setLoading] = useState(false);

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    }),
    [adminToken]
  );

  const loadSectionData = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    try {
      const fetchJson = async <T,>(url: string): Promise<T | null> => {
        const res = await fetch(url, { headers: { Authorization: `Bearer ${adminToken}` } });
        return res.ok ? ((await res.json()) as T) : null;
      };

      if (section === 'clientes' || section === 'pos_proforma') {
        const data = await fetchJson<ClienteErp[]>('/api/admin/clientes');
        if (data) setClientes(data);
      }
      if (section === 'proveedores' || section === 'compras') {
        const data = await fetchJson<ProveedorErp[]>('/api/admin/proveedores');
        if (data) setProveedores(data);
      }
      if (section === 'transportistas') {
        const [t, c] = await Promise.all([
          fetchJson<TransportistaErp[]>('/api/admin/transportistas'),
          fetchJson<ConductorErp[]>('/api/admin/conductores'),
        ]);
        if (t) setTransportistas(t);
        if (c) setConductores(c);
      }
      if (section === 'compras') {
        const data = await fetchJson<CompraErp[]>('/api/admin/compras');
        if (data) setCompras(data);
      }
      if (section === 'kardex') {
        const data = await fetchJson<KardexMovimiento[]>('/api/admin/kardex');
        if (data) setKardex(data);
      }
      if (section === 'pagos_recibidos') {
        const data = await fetchJson<PagoRecibido[]>('/api/admin/pagos-recibidos');
        if (data) setPagos(data);
      }
      if (
        section === 'creditos_registro' ||
        section === 'creditos_consulta' ||
        section === 'creditos_vencimientos'
      ) {
        const data = await fetchJson<CreditoErp[]>('/api/admin/creditos');
        if (data) setCreditos(data);
      }
      if (section === 'traslados') {
        const data = await fetchJson<TrasladoErp[]>('/api/admin/traslados');
        if (data) setTraslados(data);
      }
      if (section === 'usuarios') {
        const data = await fetchJson<UsuarioErp[]>('/api/admin/usuarios');
        if (data) setUsuarios(data);
      }
    } finally {
      setLoading(false);
    }
  }, [adminToken, section]);

  useEffect(() => {
    loadSectionData();
  }, [loadSectionData]);

  // -------------------------------------------------------------------------
  // 1. POS / Nueva Proforma, Boleta o Factura Directa
  // -------------------------------------------------------------------------
  const [posComp, setPosComp] = useState<'10' | '03' | '01'>('10');
  const [posDocType, setPosDocType] = useState<SunatDocType>('1');
  const [posDocNumber, setPosDocNumber] = useState('');
  const [posName, setPosName] = useState('');
  const [posDireccion, setPosDireccion] = useState('');
  const [posUbigeo, setPosUbigeo] = useState('');
  const [posLocalId, setPosLocalId] = useState<number>(locales[0]?.id || 1);
  const [posFormaPago, setPosFormaPago] = useState<'Contado' | 'Credito'>('Contado');
  const [posMetodoPago, setPosMetodoPago] = useState<PaymentMethod>('contra_entrega');
  const [posCuotas, setPosCuotas] = useState('3');
  const [posFrecuencia, setPosFrecuencia] = useState<'semanal' | 'quincenal' | 'mensual'>('mensual');
  const [posCuotaInicial, setPosCuotaInicial] = useState('0');
  const [posItems, setPosItems] = useState<Array<{ productId: number; quantity: number }>>([]);
  const [posSelProd, setPosSelProd] = useState<number>(products[0]?.id || 0);
  const [posSelQty, setPosSelQty] = useState('1');
  const [posLookupBusy, setPosLookupBusy] = useState(false);

  const handlePosDocLookup = async (overrideType?: SunatDocType, overrideNum?: string) => {
    const t = overrideType || posDocType;
    const n = (overrideNum || posDocNumber).trim();
    if (n.length < 8) return;
    setPosLookupBusy(true);
    try {
      const res = await fetch('/api/consulta-documento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipodoc: t, nrodoc: n }),
      });
      const data = (await res.json()) as DocumentoLookupResult;
      if (data.found) {
        setPosName(data.nombreCompleto || data.razonSocial);
        if (data.direccion) setPosDireccion(data.direccion);
        if (data.ubigeo) setPosUbigeo(data.ubigeo);
        onFeedback(`Datos cargados desde ${data.source}: ${data.nombreCompleto || data.razonSocial}`);
      } else {
        onFeedback('No se encontraron datos automáticos; ingresa manualmente.');
      }
    } finally {
      setPosLookupBusy(false);
    }
  };

  const handleCreateStaffSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (posItems.length === 0) {
      onFeedback('Agrega al menos un producto al comprobante.');
      return;
    }
    const res = await fetch('/api/admin/staff-sales', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        tipocomp: posComp,
        docType: posDocType,
        docNumber: posDocNumber,
        businessName: posName,
        direccion: posDireccion,
        ubigeo: posUbigeo,
        localId: posLocalId,
        formaPago: posFormaPago,
        metodoPago: posMetodoPago,
        cuotas: Number(posCuotas || 1),
        frecuencia: posFrecuencia,
        cuotaInicial: Number(posCuotaInicial || 0),
        items: posItems,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al emitir documento.');
      return;
    }
    setPosItems([]);
    setPosDocNumber('');
    setPosName('');
    setPosDireccion('');
    setPosUbigeo('');
    await onRefreshAll();
    onOpenDocModal({ kind: 'venta', doc: data as Order });
    onFeedback(`Documento ${data.serie}-${formatSunatCorrelativo(data.correlativo)} emitido.`);
  };

  // -------------------------------------------------------------------------
  // 2. Pagos Recibidos State
  // -------------------------------------------------------------------------
  const [pagoFilter, setPagoFilter] = useState('');
  const [pagoOrderId, setPagoOrderId] = useState<string>('');
  const [pagoMonto, setPagoMonto] = useState('');
  const [pagoMetodo, setPagoMetodo] = useState('Efectivo');
  const [pagoObs, setPagoObs] = useState('');

  const handleAddPago = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/pagos-recibidos', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        orderId: Number(pagoOrderId),
        monto: Number(pagoMonto),
        metodoPago: pagoMetodo,
        observacion: pagoObs,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al registrar cobro.');
      return;
    }
    setPagoMonto('');
    setPagoObs('');
    await Promise.all([loadSectionData(), onRefreshAll()]);
    onFeedback('Cobro registrado y saldo del pedido actualizado.');
  };

  // -------------------------------------------------------------------------
  // 3. Créditos State
  // -------------------------------------------------------------------------
  const [credOrderId, setCredOrderId] = useState('');
  const [credInicial, setCredInicial] = useState('0');
  const [credCuotas, setCredCuotas] = useState('3');
  const [credFreq, setCredFreq] = useState<'semanal' | 'quincenal' | 'mensual'>('mensual');

  const handleCreateCredito = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/creditos', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        orderId: Number(credOrderId),
        cuotaInicial: Number(credInicial || 0),
        numCuotas: Number(credCuotas || 1),
        frecuencia: credFreq,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al registrar crédito.');
      return;
    }
    await loadSectionData();
    onFeedback(`Crédito #${data.id} generado con ${data.numCuotas} cuotas.`);
  };

  const handlePayCuota = async (creditoId: number, cuotaId: number, monto: number) => {
    const res = await fetch(`/api/admin/creditos/${creditoId}/pagar`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ cuotaId, monto, metodoPago: 'Efectivo' }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al pagar cuota.');
      return;
    }
    await loadSectionData();
    onFeedback(`Cuota abonada al crédito #${creditoId}.`);
  };

  // -------------------------------------------------------------------------
  // 4. Compras State
  // -------------------------------------------------------------------------
  const [compTipoDoc, setCompTipoDoc] = useState('Factura');
  const [compSerie, setCompSerie] = useState('F001');
  const [compNumero, setCompNumero] = useState('');
  const [compProvId, setCompProvId] = useState('');
  const [compLocalId, setCompLocalId] = useState<number>(locales[0]?.id || 1);
  const [compItems, setCompItems] = useState<
    Array<{ productId: number; cantidad: number; precioConIgv: number }>
  >([]);
  const [compProdId, setCompProdId] = useState<number>(products[0]?.id || 0);
  const [compQty, setCompQty] = useState('5');
  const [compPrice, setCompPrice] = useState('120');

  const handleCreateCompra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (compItems.length === 0) {
      onFeedback('Agrega al menos un producto a la compra.');
      return;
    }
    const res = await fetch('/api/admin/compras', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        tipoDocumento: compTipoDoc,
        serie: compSerie,
        numero: compNumero || '0001',
        fechaEmision: new Date().toISOString().slice(0, 10),
        proveedorId: compProvId ? Number(compProvId) : null,
        localId: compLocalId,
        items: compItems,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al registrar compra.');
      return;
    }
    setCompItems([]);
    setCompNumero('');
    await Promise.all([loadSectionData(), onRefreshAll()]);
    onFeedback(`Compra #${data.id} registrada. Stock y Kardex actualizados.`);
  };

  // -------------------------------------------------------------------------
  // 5. Kardex / Stock Filter
  // -------------------------------------------------------------------------
  const [kardexProdFilter, setKardexProdFilter] = useState<string>('0');
  const [stockSearch, setStockSearch] = useState('');

  // -------------------------------------------------------------------------
  // 6. Locales & Traslados State
  // -------------------------------------------------------------------------
  const [locNombre, setLocNombre] = useState('');
  const [locTipo, setLocTipo] = useState<'TIENDA' | 'ALMACEN'>('TIENDA');
  const [locDireccion, setLocDireccion] = useState('');
  const [locTelefono, setLocTelefono] = useState('');

  const handleCreateLocal = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/locales', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        nombre: locNombre,
        tipo: locTipo,
        direccion: locDireccion,
        telefono: locTelefono,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al crear local.');
      return;
    }
    setLocNombre('');
    setLocDireccion('');
    setLocTelefono('');
    await onRefreshAll();
    onFeedback(`Local "${data.nombre}" creado.`);
  };

  const [trOrigen, setTrOrigen] = useState<number>(locales[0]?.id || 1);
  const [trDestino, setTrDestino] = useState<number>(locales[1]?.id || locales[0]?.id || 2);
  const [trObs, setTrObs] = useState('');
  const [trProdId, setTrProdId] = useState<number>(products[0]?.id || 0);
  const [trQty, setTrQty] = useState('1');
  const [trItems, setTrItems] = useState<Array<{ productId: number; cantidad: number }>>([]);

  const handleCreateTraslado = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/traslados', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        fecha: new Date().toISOString().slice(0, 10),
        origenLocalId: trOrigen,
        destinoLocalId: trDestino,
        observaciones: trObs,
        items: trItems,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al registrar traslado.');
      return;
    }
    setTrItems([]);
    setTrObs('');
    await loadSectionData();
    onFeedback(`Traslado TR-${String(data.id).padStart(6, '0')} registrado en Kardex.`);
  };

  // -------------------------------------------------------------------------
  // 7. Clientes, Proveedores, Transportistas, Usuarios State
  // -------------------------------------------------------------------------
  const [cliTipodoc, setCliTipodoc] = useState<SunatDocType>('1');
  const [cliNrodoc, setCliNrodoc] = useState('');
  const [cliNombre, setCliNombre] = useState('');
  const [cliDir, setCliDir] = useState('');
  const [cliUbigeo, setCliUbigeo] = useState('');
  const [cliTel, setCliTel] = useState('');
  const [cliEmail, setCliEmail] = useState('');

  const handleLookupCliente = async () => {
    const res = await fetch('/api/consulta-documento', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tipodoc: cliTipodoc, nrodoc: cliNrodoc }),
    });
    const d = (await res.json()) as DocumentoLookupResult;
    if (d.found) {
      setCliNombre(d.nombreCompleto || d.razonSocial);
      if (d.direccion) setCliDir(d.direccion);
      if (d.ubigeo) setCliUbigeo(d.ubigeo);
      onFeedback(`Datos RENIEC/SUNAT cargados (${d.source}).`);
    } else {
      onFeedback('Documento no encontrado en el padrón.');
    }
  };

  const handleSaveCliente = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/clientes', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        tipodoc: cliTipodoc,
        nrodoc: cliNrodoc,
        razonSocial: cliNombre,
        direccion: cliDir,
        ubigeo: cliUbigeo,
        telefono: cliTel,
        email: cliEmail,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al guardar cliente.');
      return;
    }
    setCliNrodoc('');
    setCliNombre('');
    setCliDir('');
    setCliUbigeo('');
    setCliTel('');
    setCliEmail('');
    await loadSectionData();
    onFeedback(`Cliente ${data.razonSocial} guardado.`);
  };

  const [provRuc, setProvRuc] = useState('');
  const [provNombre, setProvNombre] = useState('');
  const [provDir, setProvDir] = useState('');
  const [provTel, setProvTel] = useState('');

  const handleLookupProvRuc = async () => {
    const res = await fetch('/api/consulta-documento', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tipodoc: '6', nrodoc: provRuc }),
    });
    const d = (await res.json()) as DocumentoLookupResult;
    if (d.found) {
      setProvNombre(d.razonSocial || d.nombreCompleto);
      if (d.direccion) setProvDir(d.direccion);
      onFeedback('RUC de proveedor consultado en SUNAT.');
    }
  };

  const handleSaveProveedor = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/proveedores', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        ruc: provRuc,
        razonSocial: provNombre,
        direccion: provDir,
        telefono: provTel,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al guardar proveedor.');
      return;
    }
    setProvRuc('');
    setProvNombre('');
    setProvDir('');
    setProvTel('');
    await loadSectionData();
    onFeedback(`Proveedor ${data.razonSocial} guardado.`);
  };

  const [trpRuc, setTrpRuc] = useState('');
  const [trpNombre, setTrpNombre] = useState('');
  const [trpMtc, setTrpMtc] = useState('');
  const [condDni, setCondDni] = useState('');
  const [condNombre, setCondNombre] = useState('');
  const [condLic, setCondLic] = useState('');
  const [condPlaca, setCondPlaca] = useState('');

  const handleSaveTransportista = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/transportistas', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ ruc: trpRuc, razonSocial: trpNombre, registroMtc: trpMtc }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al guardar transportista.');
      return;
    }
    setTrpRuc('');
    setTrpNombre('');
    setTrpMtc('');
    await loadSectionData();
    onFeedback(`Transportista ${data.razonSocial} guardado.`);
  };

  const handleSaveConductor = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/conductores', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        nroDoc: condDni,
        nombre: condNombre,
        licencia: condLic,
        placa: condPlaca,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al guardar conductor.');
      return;
    }
    setCondDni('');
    setCondNombre('');
    setCondLic('');
    setCondPlaca('');
    await loadSectionData();
    onFeedback(`Conductor ${data.nombre} guardado.`);
  };

  const [usrNombre, setUsrNombre] = useState('');
  const [usrUsuario, setUsrUsuario] = useState('');
  const [usrEmail, setUsrEmail] = useState('');
  const [usrRol, setUsrRol] = useState<'admin' | 'vendedor'>('vendedor');
  const [usrLocalId, setUsrLocalId] = useState<number>(locales[0]?.id || 1);

  const handleCreateUsuario = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/usuarios', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        nombre: usrNombre,
        usuario: usrUsuario,
        email: usrEmail,
        rol: usrRol,
        localId: usrLocalId,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al crear usuario.');
      return;
    }
    setUsrNombre('');
    setUsrUsuario('');
    setUsrEmail('');
    await loadSectionData();
    onFeedback(`Usuario ${data.usuario} (${data.rol}) creado.`);
  };

  // =========================================================================
  // RENDERERS BY SECTION
  // =========================================================================

  if (section === 'pos_proforma') {
    const posTotal = posItems.reduce((acc, it) => {
      const p = products.find((x) => x.id === it.productId);
      return acc + (p ? p.price * it.quantity : 0);
    }, 0);

    return (
      <div className="space-y-6">
        <form
          onSubmit={handleCreateStaffSale}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <FilePlus2 className="w-4 h-4 text-[#1D4ED8]" />
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Emisión directa (Proforma, Boleta o Factura de mostrador)
              </h2>
            </div>
            <div className="inline-flex p-1 bg-slate-100 rounded-xl">
              {(
                [
                  { id: '10', label: 'Proforma (10)' },
                  { id: '03', label: 'Boleta (03)' },
                  { id: '01', label: 'Factura (01)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setPosComp(opt.id);
                    if (opt.id === '01') setPosDocType('6');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
                    posComp === opt.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Tipo Doc.</label>
              <select
                value={posDocType}
                onChange={(e) => setPosDocType(e.target.value as SunatDocType)}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                <option value="1">DNI (1)</option>
                <option value="6">RUC (6)</option>
                <option value="4">CE (4)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Nro. Documento (RENIEC/SUNAT)
              </label>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={posDocNumber}
                  onChange={(e) => {
                    const v = e.target.value.replace(/[^0-9A-Za-z]/g, '');
                    setPosDocNumber(v);
                    if (
                      (posDocType === '1' && /^\d{8}$/.test(v)) ||
                      (posDocType === '6' && /^(10|20)\d{9}$/.test(v))
                    ) {
                      handlePosDocLookup(posDocType, v);
                    }
                  }}
                  placeholder={posDocType === '6' ? '20604519821' : '40986913'}
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => handlePosDocLookup()}
                  disabled={posLookupBusy}
                  className="px-2.5 py-2 bg-slate-900 text-white rounded-lg text-xs inline-flex items-center"
                >
                  {posLookupBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Nombre / Razón Social
              </label>
              <input
                type="text"
                required
                value={posName}
                onChange={(e) => setPosName(e.target.value)}
                placeholder="Se autocompleta al escribir DNI o RUC"
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Dirección</label>
              <input
                type="text"
                value={posDireccion}
                onChange={(e) => setPosDireccion(e.target.value)}
                placeholder="Av. / Jr. / Calle"
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Ubigeo</label>
              <input
                type="text"
                value={posUbigeo}
                onChange={(e) => setPosUbigeo(e.target.value)}
                placeholder="150122"
                className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Local</label>
              <select
                value={posLocalId}
                onChange={(e) => setPosLocalId(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                {locales.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <p className="text-xs font-semibold text-slate-900">Detalle de productos</p>
            <div className="flex flex-wrap gap-2">
              <select
                value={posSelProd || products[0]?.id || 0}
                onChange={(e) => setPosSelProd(Number(e.target.value))}
                className="flex-1 min-w-[220px] px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} · {p.name} ({formatPEN(p.price)} · Stock: {p.stock})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                value={posSelQty}
                onChange={(e) => setPosSelQty(e.target.value)}
                className="w-20 px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
              <button
                type="button"
                onClick={() => {
                  const pid = posSelProd || products[0]?.id;
                  if (!pid) return;
                  const qty = Math.max(1, Number(posSelQty || 1));
                  setPosItems((prev) => {
                    const idx = prev.findIndex((x) => x.productId === pid);
                    if (idx >= 0) {
                      const copy = [...prev];
                      copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + qty };
                      return copy;
                    }
                    return [...prev, { productId: pid, quantity: qty }];
                  });
                }}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar
              </button>
            </div>

            {posItems.length > 0 && (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="text-left px-3 py-2">Producto</th>
                      <th className="text-right px-3 py-2">Cant.</th>
                      <th className="text-right px-3 py-2">P. Unit</th>
                      <th className="text-right px-3 py-2">Subtotal</th>
                      <th className="px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {posItems.map((it) => {
                      const prod = products.find((p) => p.id === it.productId);
                      if (!prod) return null;
                      return (
                        <tr key={it.productId}>
                          <td className="px-3 py-2 font-medium text-slate-900">{prod.name}</td>
                          <td className="px-3 py-2 text-right font-mono">{it.quantity}</td>
                          <td className="px-3 py-2 text-right font-mono">{formatPEN(prod.price)}</td>
                          <td className="px-3 py-2 text-right font-mono font-semibold">
                            {formatPEN(prod.price * it.quantity)}
                          </td>
                          <td className="px-2 py-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setPosItems((prev) => prev.filter((x) => x.productId !== it.productId))
                              }
                              className="text-rose-600 hover:underline"
                            >
                              Quitar
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Condición</label>
              <select
                value={posFormaPago}
                onChange={(e) => setPosFormaPago(e.target.value as 'Contado' | 'Credito')}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                <option value="Contado">Contado</option>
                <option value="Credito">Crédito en cuotas</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Método de pago
              </label>
              <select
                value={posMetodoPago}
                onChange={(e) => setPosMetodoPago(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                <option value="contra_entrega">Efectivo</option>
                <option value="yape">Yape</option>
                <option value="plin">Plin</option>
                <option value="visa">Visa</option>
                <option value="credito">Mastercard / Amex</option>
              </select>
            </div>
            {posFormaPago === 'Credito' && (
              <>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Inicial (S/) / Cuotas
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      step="0.01"
                      value={posCuotaInicial}
                      onChange={(e) => setPosCuotaInicial(e.target.value)}
                      className="w-1/2 px-2 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
                    />
                    <input
                      type="number"
                      min="1"
                      value={posCuotas}
                      onChange={(e) => setPosCuotas(e.target.value)}
                      className="w-1/2 px-2 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Frecuencia
                  </label>
                  <select
                    value={posFrecuencia}
                    onChange={(e) =>
                      setPosFrecuencia(e.target.value as 'semanal' | 'quincenal' | 'mensual')
                    }
                    className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
                  >
                    <option value="semanal">Semanal</option>
                    <option value="quincenal">Quincenal</option>
                    <option value="mensual">Mensual</option>
                  </select>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <div className="text-xs text-slate-600">
              Total con IGV:{' '}
              <strong className="font-mono text-base text-slate-900">{formatPEN(posTotal)}</strong>
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl inline-flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Emitir {posComp === '10' ? 'Proforma' : posComp === '01' ? 'Factura' : 'Boleta'}</span>
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (section === 'pagos_recibidos') {
    const filteredPagos = pagos.filter((p) => {
      const q = pagoFilter.trim().toLowerCase();
      if (!q) return true;
      return (
        p.clienteNombre.toLowerCase().includes(q) ||
        p.clienteDoc.toLowerCase().includes(q) ||
        p.comprobanteRef.toLowerCase().includes(q)
      );
    });
    const pendingOrders = orders.filter((o) => o.balanceDueOnDelivery > 0 && o.estadoSunat !== 'convertida');

    return (
      <div className="space-y-6">
        <form
          onSubmit={handleAddPago}
          className="bg-white border border-slate-200 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
        >
          <div className="md:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Registrar cobro a pedido / comprobante
            </label>
            <select
              required
              value={pagoOrderId}
              onChange={(e) => {
                setPagoOrderId(e.target.value);
                const found = orders.find((o) => o.id === Number(e.target.value));
                if (found && found.balanceDueOnDelivery > 0) {
                  setPagoMonto(found.balanceDueOnDelivery.toFixed(2));
                }
              }}
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            >
              <option value="">Selecciona pedido o comprobante...</option>
              {(pendingOrders.length > 0 ? pendingOrders : orders).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.serie}-{formatSunatCorrelativo(o.correlativo)} · {o.businessName || o.customerName} (Saldo:{' '}
                  {formatPEN(o.balanceDueOnDelivery)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Monto (S/)</label>
            <input
              type="number"
              step="0.01"
              required
              value={pagoMonto}
              onChange={(e) => setPagoMonto(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Método</label>
            <select
              value={pagoMetodo}
              onChange={(e) => setPagoMetodo(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            >
              <option value="Efectivo">Efectivo</option>
              <option value="Yape">Yape</option>
              <option value="Plin">Plin</option>
              <option value="Visa">Visa / Tarjeta</option>
              <option value="Transferencia">Transferencia</option>
            </select>
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg inline-flex items-center justify-center gap-1.5"
          >
            <HandCoins className="w-3.5 h-3.5" />
            Registrar pago
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Historial de Pagos Recibidos ({filteredPagos.length})
            </h2>
            <input
              type="text"
              value={pagoFilter}
              onChange={(e) => setPagoFilter(e.target.value)}
              placeholder="Filtrar por cliente, DNI/RUC o serie..."
              className="px-3 py-1.5 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg w-64"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="text-left px-3 py-2">Fecha</th>
                  <th className="text-left px-3 py-2">Comprobante</th>
                  <th className="text-left px-3 py-2">Cliente</th>
                  <th className="text-left px-3 py-2">Tipo</th>
                  <th className="text-left px-3 py-2">Método</th>
                  <th className="text-right px-3 py-2">Monto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPagos.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2 font-mono text-slate-500">
                      {new Date(p.fechaPago).toLocaleDateString('es-PE')}
                    </td>
                    <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                      {p.comprobanteRef || '-'}
                    </td>
                    <td className="px-3 py-2">
                      {p.clienteNombre}{' '}
                      <span className="font-mono text-slate-400">{p.clienteDoc}</span>
                    </td>
                    <td className="px-3 py-2">{p.tipo}</td>
                    <td className="px-3 py-2">{p.metodoPago}</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-700">
                      {formatPEN(p.monto)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (
    section === 'creditos_registro' ||
    section === 'creditos_consulta' ||
    section === 'creditos_vencimientos'
  ) {
    const today = new Date().toISOString().slice(0, 10);
    const dueRows = creditos.flatMap((c) =>
      c.cuotas
        .filter((q) => q.estado !== 'pagada' && q.estado !== 'anulada')
        .map((q) => ({ credito: c, cuota: q }))
    );

    return (
      <div className="space-y-6">
        {section === 'creditos_registro' && (
          <form
            onSubmit={handleCreateCredito}
            className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <CreditCard className="w-4 h-4 text-[#1D4ED8]" />
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Registrar Crédito y Cronograma de Cuotas
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Comprobante / Pedido
                </label>
                <select
                  required
                  value={credOrderId}
                  onChange={(e) => setCredOrderId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
                >
                  <option value="">Selecciona pedido o factura...</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.serie}-{formatSunatCorrelativo(o.correlativo)} · {o.businessName || o.customerName} (
                      {formatPEN(o.total)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Cuota inicial (S/)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={credInicial}
                  onChange={(e) => setCredInicial(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Cuotas</label>
                  <input
                    type="number"
                    min="1"
                    max="36"
                    value={credCuotas}
                    onChange={(e) => setCredCuotas(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Frecuencia
                  </label>
                  <select
                    value={credFreq}
                    onChange={(e) =>
                      setCredFreq(e.target.value as 'semanal' | 'quincenal' | 'mensual')
                    }
                    className="w-full px-2 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
                  >
                    <option value="semanal">Semanal</option>
                    <option value="quincenal">Quincenal</option>
                    <option value="mensual">Mensual</option>
                  </select>
                </div>
              </div>
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-xl"
            >
              Generar crédito y cuotas
            </button>
          </form>
        )}

        {section === 'creditos_vencimientos' ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-amber-600" />
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Reporte de Vencimientos de Cuotas ({dueRows.length})
              </h2>
            </div>
            {dueRows.length === 0 ? (
              <p className="text-xs text-slate-500">No hay cuotas pendientes de vencimiento.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="text-left px-3 py-2">Vencimiento</th>
                      <th className="text-left px-3 py-2">Cliente</th>
                      <th className="text-left px-3 py-2">Comprobante</th>
                      <th className="text-center px-3 py-2">Cuota</th>
                      <th className="text-right px-3 py-2">Saldo</th>
                      <th className="text-right px-3 py-2">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dueRows.map(({ credito, cuota }) => {
                      const vencida = cuota.fechaVencimiento < today;
                      return (
                        <tr key={cuota.id}>
                          <td className="px-3 py-2 font-mono">
                            <span className={vencida ? 'text-rose-600 font-semibold' : 'text-slate-700'}>
                              {cuota.fechaVencimiento} {vencida ? '(Vencida)' : ''}
                            </span>
                          </td>
                          <td className="px-3 py-2">{credito.clienteNombre}</td>
                          <td className="px-3 py-2 font-mono">{credito.comprobanteRef}</td>
                          <td className="px-3 py-2 text-center font-mono">
                            #{cuota.numero}/{credito.numCuotas}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold">
                            {formatPEN(cuota.saldoRestante)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                handlePayCuota(credito.id, cuota.id, cuota.saldoRestante)
                              }
                              className="px-2.5 py-1 bg-emerald-700 text-white rounded-md text-[11px] font-medium"
                            >
                              Cobrar cuota
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Créditos Activos y Pagos ({creditos.length})
            </h2>
            {creditos.length === 0 ? (
              <p className="text-xs text-slate-500">
                Aún no hay créditos registrados. Crea uno desde "Registro de Crédito" o emitiendo una venta a crédito.
              </p>
            ) : (
              <div className="space-y-4">
                {creditos.map((c) => (
                  <div key={c.id} className="border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-bold text-slate-900">
                          Crédito #{c.id} · {c.comprobanteRef}
                        </span>
                        <span className="mx-2 text-slate-300">·</span>
                        <span className="text-xs font-medium text-slate-700">{c.clienteNombre}</span>
                      </div>
                      <div className="text-xs font-mono">
                        Total: {formatPEN(c.montoTotal)} · Saldo:{' '}
                        <strong className={c.saldoPendiente > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                          {formatPEN(c.saldoPendiente)}
                        </strong>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {c.cuotas.map((q) => (
                        <div
                          key={q.id}
                          className="p-2.5 rounded-lg bg-[#FAF9F7] border border-slate-200 flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-800">
                              Cuota #{q.numero} · {q.fechaVencimiento}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {q.estado === 'pagada'
                                ? 'Pagada'
                                : `Pendiente: ${formatPEN(q.saldoRestante)}`}
                            </p>
                          </div>
                          {q.estado !== 'pagada' && (
                            <button
                              type="button"
                              onClick={() => handlePayCuota(c.id, q.id, q.saldoRestante)}
                              className="px-2.5 py-1 bg-slate-900 text-white rounded-md text-[11px] font-medium"
                            >
                              Pagar
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  if (section === 'compras') {
    return (
      <div className="space-y-6">
        <form
          onSubmit={handleCreateCompra}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <ShoppingCart className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Registrar Compra / Ingreso de Mercadería
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Tipo Doc.</label>
              <select
                value={compTipoDoc}
                onChange={(e) => setCompTipoDoc(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                <option value="Factura">Factura</option>
                <option value="Boleta">Boleta</option>
                <option value="Guia">Guía</option>
                <option value="StockInicial">Stock Inicial</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Serie</label>
              <input
                type="text"
                value={compSerie}
                onChange={(e) => setCompSerie(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Número</label>
              <input
                type="text"
                value={compNumero}
                onChange={(e) => setCompNumero(e.target.value)}
                placeholder="000451"
                className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Proveedor</label>
              <select
                value={compProvId}
                onChange={(e) => setCompProvId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                <option value="">General / Stock inicial</option>
                {proveedores.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.ruc} · {p.razonSocial}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Almacén destino
              </label>
              <select
                value={compLocalId}
                onChange={(e) => setCompLocalId(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                {locales.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <select
              value={compProdId || products[0]?.id || 0}
              onChange={(e) => setCompProdId(Number(e.target.value))}
              className="flex-1 min-w-[200px] px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} · {p.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              value={compQty}
              onChange={(e) => setCompQty(e.target.value)}
              placeholder="Cant."
              className="w-20 px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
            <input
              type="number"
              step="0.01"
              value={compPrice}
              onChange={(e) => setCompPrice(e.target.value)}
              placeholder="Costo unit."
              className="w-28 px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
            <button
              type="button"
              onClick={() => {
                const pid = compProdId || products[0]?.id;
                if (!pid) return;
                setCompItems((prev) => [
                  ...prev,
                  {
                    productId: pid,
                    cantidad: Math.max(1, Number(compQty || 1)),
                    precioConIgv: Math.max(0.1, Number(compPrice || 1)),
                  },
                ]);
              }}
              className="px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg"
            >
              + Añadir ítem
            </button>
          </div>

          {compItems.length > 0 && (
            <div className="space-y-1 text-xs bg-[#FAF9F7] p-3 rounded-xl border border-slate-200">
              {compItems.map((it, idx) => {
                const prod = products.find((p) => p.id === it.productId);
                return (
                  <div key={idx} className="flex justify-between">
                    <span>
                      {prod?.name} × {it.cantidad} unid. ({formatPEN(it.precioConIgv)} c/u)
                    </span>
                    <button
                      type="button"
                      onClick={() => setCompItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-600"
                    >
                      Quitar
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <button
            type="submit"
            className="px-4 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-xl"
          >
            Guardar compra e ingresar stock
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h3 className="font-display text-base font-semibold text-slate-900 mb-3">
            Historial de Compras ({compras.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="text-left px-3 py-2">Fecha</th>
                  <th className="text-left px-3 py-2">Documento</th>
                  <th className="text-left px-3 py-2">Proveedor</th>
                  <th className="text-left px-3 py-2">Local</th>
                  <th className="text-right px-3 py-2">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {compras.map((c) => (
                  <tr key={c.id}>
                    <td className="px-3 py-2 font-mono">{c.fechaEmision}</td>
                    <td className="px-3 py-2 font-mono">
                      {c.tipoDocumento} {c.serie}-{c.numero}
                    </td>
                    <td className="px-3 py-2">{c.proveedorNombre}</td>
                    <td className="px-3 py-2">{c.localNombre}</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold">
                      {formatPEN(c.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'stock_general') {
    const filtered = products.filter(
      (p) =>
        !stockSearch.trim() ||
        p.name.toLowerCase().includes(stockSearch.toLowerCase()) ||
        p.sku.toLowerCase().includes(stockSearch.toLowerCase())
    );
    const totalUnids = filtered.reduce((a, p) => a + p.stock, 0);
    const valorInventario = filtered.reduce((a, p) => a + p.stock * p.price, 0);

    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Reporte de Stock General
            </h2>
            <p className="text-xs text-slate-500">
              Total unidades: <strong className="font-mono text-slate-900">{totalUnids}</strong> · Valorizado:{' '}
              <strong className="font-mono text-slate-900">{formatPEN(valorInventario)}</strong>
            </p>
          </div>
          <input
            type="text"
            value={stockSearch}
            onChange={(e) => setStockSearch(e.target.value)}
            placeholder="Buscar SKU o producto..."
            className="px-3 py-1.5 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg w-60"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-left px-3 py-2">SKU</th>
                <th className="text-left px-3 py-2">Producto</th>
                <th className="text-left px-3 py-2">Categoría</th>
                <th className="text-right px-3 py-2">Precio</th>
                <th className="text-right px-3 py-2">Stock</th>
                <th className="text-right px-3 py-2">Valorizado</th>
                <th className="text-center px-3 py-2">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-2 font-mono">{p.sku}</td>
                  <td className="px-3 py-2 font-medium text-slate-900">{p.name}</td>
                  <td className="px-3 py-2 text-slate-500">{p.category}</td>
                  <td className="px-3 py-2 text-right font-mono">{formatPEN(p.price)}</td>
                  <td className="px-3 py-2 text-right font-mono font-semibold">{p.stock}</td>
                  <td className="px-3 py-2 text-right font-mono">
                    {formatPEN(p.price * p.stock)}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {p.stock <= 5 ? (
                      <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                        <AlertTriangle className="w-3 h-3" /> Stock bajo
                      </span>
                    ) : (
                      <span className="text-emerald-700 font-medium">Óptimo</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'kardex') {
    const pid = Number(kardexProdFilter);
    const rows = pid > 0 ? kardex.filter((k) => k.productId === pid) : kardex;

    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Archive className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Kardex de Productos ({rows.length} movimientos)
            </h2>
          </div>
          <select
            value={kardexProdFilter}
            onChange={(e) => setKardexProdFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
          >
            <option value="0">Todos los productos</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} · {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-left px-3 py-2">Fecha</th>
                <th className="text-left px-3 py-2">Producto</th>
                <th className="text-left px-3 py-2">Movimiento</th>
                <th className="text-left px-3 py-2">Documento</th>
                <th className="text-left px-3 py-2">Local / Detalle</th>
                <th className="text-right px-3 py-2">Cant.</th>
                <th className="text-right px-3 py-2">Saldo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((k) => (
                <tr key={k.id}>
                  <td className="px-3 py-2 font-mono text-slate-500">
                    {new Date(k.fecha).toLocaleString('es-PE', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </td>
                  <td className="px-3 py-2 font-medium text-slate-900">{k.productName}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`font-semibold ${
                        k.tipoMovimiento === 'ENTRADA' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {k.tipoMovimiento} ({k.origen})
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono">{k.documentoRef}</td>
                  <td className="px-3 py-2 text-slate-600">
                    {k.localNombre} · {k.detalle}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-semibold">{k.cantidad}</td>
                  <td className="px-3 py-2 text-right font-mono">{k.saldoPosterior}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'locales') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleCreateLocal}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Store className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Nuevo Local o Almacén
            </h2>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nombre</label>
            <input
              type="text"
              required
              value={locNombre}
              onChange={(e) => setLocNombre(e.target.value)}
              placeholder="Ej. Sucursal San Isidro"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tipo</label>
            <select
              value={locTipo}
              onChange={(e) => setLocTipo(e.target.value as 'TIENDA' | 'ALMACEN')}
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            >
              <option value="TIENDA">TIENDA (Punto de venta / recojo)</option>
              <option value="ALMACEN">ALMACÉN</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Dirección</label>
            <input
              type="text"
              required
              value={locDireccion}
              onChange={(e) => setLocDireccion(e.target.value)}
              placeholder="Av. Javier Prado Este 1420"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Teléfono</label>
            <input
              type="text"
              value={locTelefono}
              onChange={(e) => setLocTelefono(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-xl"
          >
            Guardar local
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-lg font-semibold text-slate-900">
            Locales Activos ({locales.length})
          </h3>
          {locales.map((l) => (
            <div
              key={l.id}
              className="p-4 border border-slate-200 rounded-xl flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {l.nombre} <span className="text-[11px] font-mono text-[#1D4ED8]">({l.tipo})</span>
                </p>
                <p className="text-xs text-slate-500">
                  {l.direccion} {l.telefono ? `· Tel. ${l.telefono}` : ''}
                </p>
              </div>
              {l.id > 2 && (
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/admin/locales/${l.id}`, {
                      method: 'DELETE',
                      headers: authHeaders(),
                    });
                    await onRefreshAll();
                  }}
                  className="text-rose-600 p-1.5 hover:bg-rose-50 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'traslados') {
    return (
      <div className="space-y-6">
        <form
          onSubmit={handleCreateTraslado}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <ArrowRightLeft className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Nuevo Traslado entre Locales
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Origen</label>
              <select
                value={trOrigen}
                onChange={(e) => setTrOrigen(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                {locales.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Destino</label>
              <select
                value={trDestino}
                onChange={(e) => setTrDestino(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                {locales.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Observaciones
              </label>
              <input
                type="text"
                value={trObs}
                onChange={(e) => setTrObs(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={trProdId || products[0]?.id || 0}
              onChange={(e) => setTrProdId(Number(e.target.value))}
              className="flex-1 min-w-[200px] px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} · {p.name} (Stock: {p.stock})
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              value={trQty}
              onChange={(e) => setTrQty(e.target.value)}
              className="w-20 px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
            <button
              type="button"
              onClick={() => {
                const pid = trProdId || products[0]?.id;
                if (!pid) return;
                setTrItems((prev) => [
                  ...prev,
                  { productId: pid, cantidad: Math.max(1, Number(trQty || 1)) },
                ]);
              }}
              className="px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg"
            >
              + Añadir ítem
            </button>
          </div>
          {trItems.length > 0 && (
            <div className="text-xs space-y-1 bg-[#FAF9F7] p-3 rounded-xl">
              {trItems.map((it, idx) => (
                <div key={idx} className="flex justify-between">
                  <span>
                    {products.find((p) => p.id === it.productId)?.name} × {it.cantidad}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTrItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-rose-600"
                  >
                    Quitar
                  </button>
                </div>
              ))}
            </div>
          )}
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-xl"
          >
            Registrar traslado
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Historial de Traslados ({traslados.length})
          </h3>
          {traslados.map((t) => (
            <div
              key={t.id}
              className="p-3 border border-slate-200 rounded-xl flex items-center justify-between text-xs"
            >
              <div>
                <span className="font-mono font-bold">TR-{String(t.id).padStart(6, '0')}</span> ·{' '}
                {t.origenNombre} → {t.destinoNombre} ({t.items.length} ítems) ·{' '}
                <span className={t.estado === 'ACTIVO' ? 'text-emerald-700' : 'text-rose-600'}>
                  {t.estado}
                </span>
              </div>
              {t.estado === 'ACTIVO' && (
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/admin/traslados/${t.id}/anular`, {
                      method: 'PATCH',
                      headers: authHeaders(),
                    });
                    await loadSectionData();
                  }}
                  className="text-rose-600 hover:underline"
                >
                  Anular
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'clientes') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveCliente}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-3"
        >
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Users className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Registrar / Actualizar Cliente
            </h2>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Tipo</label>
              <select
                value={cliTipodoc}
                onChange={(e) => setCliTipodoc(e.target.value as SunatDocType)}
                className="w-full px-2 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                <option value="1">DNI</option>
                <option value="6">RUC</option>
                <option value="4">CE</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Documento (API RENIEC/SUNAT)
              </label>
              <div className="flex gap-1">
                <input
                  type="text"
                  required
                  value={cliNrodoc}
                  onChange={(e) => setCliNrodoc(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleLookupCliente}
                  className="px-2.5 py-2 bg-slate-900 text-white rounded-lg text-xs"
                  title="Consultar API"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
          <input
            type="text"
            required
            value={cliNombre}
            onChange={(e) => setCliNombre(e.target.value)}
            placeholder="Nombre completo o Razón Social"
            className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
          />
          <input
            type="text"
            value={cliDir}
            onChange={(e) => setCliDir(e.target.value)}
            placeholder="Dirección fiscal o entrega"
            className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={cliUbigeo}
              onChange={(e) => setCliUbigeo(e.target.value)}
              placeholder="Ubigeo (6 dígitos)"
              className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={cliTel}
              onChange={(e) => setCliTel(e.target.value)}
              placeholder="Teléfono"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
          </div>
          <input
            type="email"
            value={cliEmail}
            onChange={(e) => setCliEmail(e.target.value)}
            placeholder="Correo electrónico"
            className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
          />
          <button
            type="submit"
            className="w-full py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-xl"
          >
            Guardar cliente
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-lg font-semibold text-slate-900">
            Directorio de Clientes ({clientes.length})
          </h3>
          <div className="space-y-2 max-h-[480px] overflow-y-auto">
            {clientes.map((c) => (
              <div
                key={c.id}
                className="p-3 border border-slate-200 rounded-xl flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {c.razonSocial}{' '}
                    <span className="font-mono text-slate-500">
                      ({SUNAT_DOC_LABELS[c.tipodoc]} {c.nrodoc})
                    </span>
                  </p>
                  <p className="text-slate-500">
                    {c.direccion || 'Sin dirección'}{' '}
                    {c.ubigeo ? `· Ubigeo ${c.ubigeo}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/admin/clientes/${c.id}`, {
                      method: 'DELETE',
                      headers: authHeaders(),
                    });
                    await loadSectionData();
                  }}
                  className="text-rose-600 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'proveedores') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveProveedor}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-3"
        >
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Building2 className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-lg font-semibold text-slate-900">Nuevo Proveedor</h2>
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              required
              value={provRuc}
              onChange={(e) => setProvRuc(e.target.value)}
              placeholder="RUC (11 dígitos)"
              className="flex-1 px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
            <button
              type="button"
              onClick={handleLookupProvRuc}
              className="px-2.5 py-2 bg-slate-900 text-white rounded-lg text-xs"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </div>
          <input
            type="text"
            required
            value={provNombre}
            onChange={(e) => setProvNombre(e.target.value)}
            placeholder="Razón Social"
            className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
          />
          <input
            type="text"
            value={provDir}
            onChange={(e) => setProvDir(e.target.value)}
            placeholder="Dirección"
            className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
          />
          <input
            type="text"
            value={provTel}
            onChange={(e) => setProvTel(e.target.value)}
            placeholder="Teléfono"
            className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
          />
          <button
            type="submit"
            className="w-full py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-xl"
          >
            Guardar proveedor
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-lg font-semibold text-slate-900">
            Proveedores ({proveedores.length})
          </h3>
          {proveedores.map((p) => (
            <div
              key={p.id}
              className="p-3 border border-slate-200 rounded-xl flex items-center justify-between text-xs"
            >
              <div>
                <p className="font-semibold text-slate-900">{p.razonSocial}</p>
                <p className="font-mono text-slate-500">
                  RUC {p.ruc} · {p.direccion}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await fetch(`/api/admin/proveedores/${p.id}`, {
                    method: 'DELETE',
                    headers: authHeaders(),
                  });
                  await loadSectionData();
                }}
                className="text-rose-600 p-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'transportistas') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Truck className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Empresas Transportistas (GRE Pública)
            </h2>
          </div>
          <form onSubmit={handleSaveTransportista} className="space-y-2.5">
            <input
              type="text"
              required
              value={trpRuc}
              onChange={(e) => setTrpRuc(e.target.value)}
              placeholder="RUC transportista (11 dígitos)"
              className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              required
              value={trpNombre}
              onChange={(e) => setTrpNombre(e.target.value)}
              placeholder="Razón Social"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={trpMtc}
              onChange={(e) => setTrpMtc(e.target.value)}
              placeholder="Registro MTC"
              className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              className="w-full py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-lg"
            >
              Guardar transportista
            </button>
          </form>
          <div className="space-y-2">
            {transportistas.map((t) => (
              <div key={t.id} className="p-2.5 border border-slate-200 rounded-lg text-xs">
                <p className="font-semibold">{t.razonSocial}</p>
                <p className="font-mono text-slate-500">
                  RUC {t.ruc} · {t.registroMtc}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Package className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Conductores y Vehículos (GRE Privada)
            </h2>
          </div>
          <form onSubmit={handleSaveConductor} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={condDni}
                onChange={(e) => setCondDni(e.target.value)}
                placeholder="DNI Conductor"
                className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                required
                value={condLic}
                onChange={(e) => setCondLic(e.target.value)}
                placeholder="Licencia (ej. Q44829103)"
                className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={condNombre}
                onChange={(e) => setCondNombre(e.target.value)}
                placeholder="Nombre completo"
                className="col-span-2 w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                value={condPlaca}
                onChange={(e) => setCondPlaca(e.target.value)}
                placeholder="Placa"
                className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
            >
              Guardar conductor
            </button>
          </form>
          <div className="space-y-2">
            {conductores.map((c) => (
              <div key={c.id} className="p-2.5 border border-slate-200 rounded-lg text-xs">
                <p className="font-semibold">{c.nombre}</p>
                <p className="font-mono text-slate-500">
                  DNI {c.nroDoc} · Lic. {c.licencia} · Placa {c.placa || 'N/A'}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'usuarios') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleCreateUsuario}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-3"
        >
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <UserPlus className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Crear Usuario del Personal
            </h2>
          </div>
          <input
            type="text"
            required
            value={usrNombre}
            onChange={(e) => setUsrNombre(e.target.value)}
            placeholder="Nombre completo"
            className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
          />
          <input
            type="text"
            required
            value={usrUsuario}
            onChange={(e) => setUsrUsuario(e.target.value)}
            placeholder="Usuario de acceso (ej. cajero_lima)"
            className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
          />
          <input
            type="email"
            value={usrEmail}
            onChange={(e) => setUsrEmail(e.target.value)}
            placeholder="Correo corporativo"
            className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={usrRol}
              onChange={(e) => setUsrRol(e.target.value as 'admin' | 'vendedor')}
              className="px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            >
              <option value="vendedor">Vendedor</option>
              <option value="admin">Administrador</option>
            </select>
            <select
              value={usrLocalId}
              onChange={(e) => setUsrLocalId(Number(e.target.value))}
              className="px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            >
              {locales.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nombre}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-xl"
          >
            Crear usuario
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-lg font-semibold text-slate-900">
            Gestión de Personal ({usuarios.length})
          </h3>
          {usuarios.map((u) => (
            <div
              key={u.id}
              className="p-3 border border-slate-200 rounded-xl flex items-center justify-between text-xs"
            >
              <div>
                <p className="font-semibold text-slate-900">
                  {u.nombre}{' '}
                  <span className="font-mono text-[#1D4ED8]">(@{u.usuario})</span>
                </p>
                <p className="text-slate-500">
                  Rol: {u.rol === 'admin' ? 'Administrador' : 'Vendedor'} · Local: {u.localNombre}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await fetch(`/api/admin/usuarios/${u.id}`, {
                    method: 'PATCH',
                    headers: authHeaders(),
                    body: JSON.stringify({ activo: !u.activo }),
                  });
                  await loadSectionData();
                }}
                className={`px-3 py-1 rounded-lg font-medium ${
                  u.activo ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {u.activo ? 'Activo' : 'Inactivo'}
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (loading) {
    return <div className="p-6 text-xs text-slate-500">Cargando módulo...</div>;
  }
  return null;
};
