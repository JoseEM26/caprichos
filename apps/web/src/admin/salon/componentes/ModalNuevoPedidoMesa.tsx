import { PagoPersonalBloque, errorPagaConPersonal, textoPagoPersonal } from './PagoPersonalBloque';
import { useEffect, useId, useRef, useState, useMemo, useDeferredValue, useCallback } from 'react';
import { useSalonSocket } from '../useSalonSocket';
import { VigilaEdicionPedido } from './VigilaEdicionPedido';
import { Confirmar } from '../../../comun/Confirmar';
import { Cargando } from '../../../comun/Cargando';
import { api } from '../../../comun/api';
import { MapaUbicacion } from '../../../comun/mapa/MapaUbicacion';
import type { Punto as CoordenadaMapa } from '../../../comun/mapa/MapaUbicacion';
import { BuscadorDireccion } from '../../../comun/mapa/BuscadorDireccion';
import { UbicacionRapidaDelivery } from './UbicacionRapidaDelivery';
import { SEDE_DEFECTO, cargarSede } from '../../../comun/mapa/sedeDefecto';
import { CategoriaCarta, ProductoCarta, OpcionCarta as OpcionProducto } from '../../../carta/tipos';
import { ElementoPlano, MesaSalon, PisoPlano, PisoSalon } from '../tipos';
import { CuadriculaPlano } from './CuadriculaPlano';
import { SelectorMesasCroquis } from './SelectorMesasCroquis';
import { comboDeProducto } from '../../../carta/ReemplazoCombo';
import { claveIdempotenciaPedido } from '../../../comun/claveIdempotencia';
import type { OfertaItem } from '../../ofertas/ofertasApi';
import { AvisoSinCelular } from '../../../comun/AvisoSinCelular';
import { VentanaOpcionesProducto, ProductoConfigurado } from './VentanaOpcionesProducto';
import { unidadesDeLinea } from '../../../carta/stock';
import { agruparUnidadesIguales } from '../../../carta/unidadesPorBebida';
import { VistaPreviaMesa } from './VistaPreviaMesa';
import { calcularEnvioFinal, reglaEnvioGratis } from '@caprichos/compartido';
import { salonApi, type BorradorMesa } from '../api';
import { haceTexto } from '../haceTexto';
import { DialogoOpciones } from './DialogoOpciones';
import { useSesion } from '../../../comun/sesion';
import { ModalCortesia } from '../../cortesias/ModalCortesia';
import { ModalCargoLibre, type CargoLibreDatos } from '../../pedidos/ModalCargoLibre';
import '../salon.css';
import '../nuevo-pedido-mozo.css';
import { pedidosApi, type DatosEdicionPedido, type LineaEdicionPedido } from '../../pedidos/pedidosApi';
import { AtajoParaLlevar, ResumenParaLlevar, SelectorParaLlevar, puedeRepartirLinea, repartirParaLlevar } from '../../pedidos/paraLlevar';
import { PanelEdicionPedido } from './PanelEdicionPedido';
import { BarraCategorias, TarjetaProducto } from './SelectorCartaTactil';
import { infoStockDe } from '../../../carta/stock';
import { leerSaborRechazado, leerStockInsuficiente, mensajeSaborRechazado, mensajeStockInsuficiente } from '../../pedidos/stockInsuficiente';
import { comprobantesApi } from '../../comprobantes/comprobantesApi';
import { ModalVoucherPedido } from '../ModalVoucherPedido';
import { BloqueDarCuponNuevo } from './BloqueDarCuponNuevo';
import { CanjePuntosLocal } from './CanjePuntosLocal';
import { motivoSinCanje, puntosDeTexto, topeCanjeLocal } from './puntosLocal';
import { PasoPagoPedido, MAX_METODOS_PAGO, type CuandoPaga } from './PasoPagoPedido';
import { ModalCapturasPedido } from './ModalCapturasPedido';
import { vouchersApi } from '../../vouchers/vouchersApi';
import { digitalesDelPlan } from '../../pedidos/mediosPago';
import '../paso-pago-pedido.css';
import { SelectorParaCuando, type MedioAdelanto } from './SelectorParaCuando';
import { PARA_CUANDO_AHORA, errorParaCuando, programadoParaIso, type ParaCuando } from './paraCuando';
import {
  SelectorComprobante,
  VALOR_COMPROBANTE_VACIO,
  aComprobanteAlta,
  errorValorComprobante,
  type ValorComprobante,
} from '../../pedidos/SelectorComprobante';
import {
  aPlan,
  errorPlan,
  medioDigitalDelPlan,
  medioPrincipalPlan,
  montoDigitalPlan,
  montoEfectivoPlan,
  planInicial,
  type FilaPlan,
  type PlanPagoItem,
} from '../../pedidos/planPago';
import { listarPersonalActivo, ColaboradorActivo as PersonalItem } from '../../creditos/creditosApi';
import {
  useCuentaPorCelular,
  fechaCortaDireccion,
  type DireccionCliente,
} from './clienteCuenta';
import { celularAlEscribir } from '../../../comun/celular';

export interface ModalNuevoPedidoMesaProps {
  abierto: boolean;
  alCerrar: () => void;
  pisos: PisoSalon[];
  mesaPreseleccionadaId?: string;
  mesasPreseleccionadasIds?: string[];
  /** Desde Pedidos y caja se abre en «¿Qué vas a hacer?» (local, para llevar o delivery) */
  pasoInicial?: 'modal';
  /** Canal del pedido; sin valor, desde Pedidos y caja es CAJA y desde el plano es MOZO */
  canal?: 'MOZO' | 'CAJA';
  reservaIdPreseleccionada?: string;
  /** Si viene desde «Repetir este pedido», precarga modalidad, cliente y líneas en el paso items */
  pedidoRepetir?: any | null;
  alExitoPedido?: (pedido: any) => void;
  alRefrescarMesas?: () => Promise<void>;
  /** Permiso mesas/liberar: habilita mantener presionada una mesa ocupada para forzar su liberación */
  puedeForzarLiberacion?: boolean;
  /** Sin permiso de salón (mesas/ver y mesas/abrir), no se ofrece «En el local (mesa)». Por defecto, sí. */
  puedeMesa?: boolean;
  /** Sin permiso de créditos del personal (creditos/ver), no se ofrece «Pedido del personal». Por defecto, sí. */
  puedePersonal?: boolean;
  /** «Editar pedido»: abre el selector con las líneas del pedido y sus datos; guardar cambia el pedido en vez de crear uno */
  edicion?: { datos: DatosEdicionPedido };
  /** «Agregar extra»: pedido nuevo enlazado a este; cliente, modalidad y mesa o dirección vienen bloqueados (solo productos, pago y comprobante) */
  extra?: DatosPedidoOriginal;
  /** «Servicio o producto» ya escrito (desde el detalle de un pedido cobrado): entra al extra como primer cargo libre */
  cargoInicial?: CargoLibreDatos;
  /** Borrador guardado (desde Mis pedidos › Continuar): se restaura al abrir */
  borradorInicial?: BorradorMesa;
}

/** Datos del pedido original que hereda un extra (los da el detalle del pedido). */
export interface DatosPedidoOriginal {
  id: string;
  codigo: string;
  modalidad: string;
  mesa_nombre?: string | null;
  cliente_nombre?: string | null;
  cliente_telefono?: string | null;
  entrega_direccion?: string | null;
  entrega_referencia?: string | null;
  entrega_lat?: number | string | null;
  entrega_lng?: number | string | null;
}

/** ¿Puede cobrarle al trabajador en el momento (creditos/cobrar_ahora: ADMIN, Caja y Mozo)? (sin romper fuera del contexto de sesión) */
function usePuedeSaldarPersonal(): boolean {
  try {
    return Boolean(useSesion().tiene('creditos/cobrar_ahora'));
  } catch {
    return false;
  }
}

/** «Servicio o producto» libre (pedidos/cargo_libre: ADMIN, SUPERVISOR, Caja y Mozo) sin romper fuera del contexto de sesión. */
function usePuedeCargoLibre(): boolean {
  try {
    return Boolean(useSesion().tiene('pedidos/cargo_libre'));
  } catch {
    return false;
  }
}

/** Permiso de dar cupones «Lo da el personal» sin romper fuera del contexto de sesión (pruebas sueltas). */
function usePuedeDarCupon(): boolean {
  try {
    return Boolean(useSesion().tiene('cupones/dar'));
  } catch {
    return false;
  }
}

/** Permisos de cortesía sin romper si el componente se usa fuera del contexto de sesión (pruebas sueltas). */
function usePermisosCortesia(): { puede: boolean } {
  try {
    return { puede: useSesion().tiene('cortesias/dar') };
  } catch {
    return { puede: false };
  }
}

export interface LineaPedidoMesa {
  id: string;
  /** Cortesía de la línea: sale a S/ 0 (queda auditada). */
  cortesia?: { motivo: string; nota?: string };
  productoId: string | number;
  nombre: string;
  tamanoId?: string | number;
  tamanoNombre?: string;
  cantidad: number;
  precioUnitario: number;
  precioTotal: number;
  opciones: OpcionProducto[];
  unidades?: Array<{ persona?: string; opciones?: OpcionProducto[] }>;
  nota?: string;
  personas?: string[];
  ofertaId?: string;
  comboElecciones?: { parteId: string; productoId: string }[];
  /** Mezcla de sabores: unidades por media docena o docena y cuántas de cada sabor */
  unidadesPorMezcla?: number;
  /** Producto con stock: unidades que trae el tamaño (1/2 docena = 6) */
  unidadesTamano?: number;
  sabores?: { saborId: string; cantidad: number; nombre?: string }[];
  /** Editar pedido: id de la línea guardada de la que viene (sin id = línea nueva) */
  lineaId?: string;
  /** Editar pedido: combo que solo se puede quitar o dejar */
  bloqueada?: boolean;
  /** Comer aquí con llevar: cuántas unidades salen empacadas (solo con modalidad «en el local»; al enviar se reparten en líneas) */
  llevar?: number;
}

/** Unidades que la línea manda para llevar al enviar: solo en «en el local»; combos, mezclas y ofertas van completas. */
function llevarAEnviar(lin: LineaPedidoMesa, modalidad: string): number {
  if (modalidad !== 'local') return 0;
  const n = lin.cantidad;
  const k = Math.min(n, Math.max(0, lin.llevar ?? 0));
  if (puedeRepartirLinea(lin)) return k;
  return k >= n ? n : 0;
}

/** Línea guardada de un pedido, convertida a la del selector (Editar pedido). */
function aLineaMesa(l: LineaEdicionPedido): LineaPedidoMesa {
  const unidadesMezcla = l.sabores.reduce((a, s) => a + s.cantidad, 0);
  return {
    id: `ed-${l.lineaId}`,
    lineaId: l.lineaId,
    bloqueada: l.bloqueada,
    llevar: l.paraLlevar === true ? l.cantidad : 0,
    productoId: l.productoId ?? '0',
    nombre: l.nombre,
    tamanoId: l.tamanoId ?? undefined,
    tamanoNombre: l.tamano ?? undefined,
    cantidad: l.cantidad,
    precioUnitario: l.precioUnitario,
    precioTotal: l.subtotal,
    opciones: l.opciones.filter((o) => o.id).map((o) => ({ id: String(o.id), nombre: o.nombre, precioExtra: o.precioExtra, disponible: true })),
    nota: l.nota ?? undefined,
    personas: l.personas.length > 0 ? l.personas : undefined,
    ofertaId: l.ofertaId ?? undefined,
    sabores: l.sabores.length > 0 ? l.sabores : undefined,
    // con sabores la cantidad cambia el reparto: se cambia la línea completa (botón «Cambiar»)
    unidadesPorMezcla: l.sabores.length > 0 ? unidadesMezcla : undefined,
  };
}

/** Medio con el que paga el cliente de llevar o delivery (lo elige el mozo al registrar). */
type MedioPagoMozo = 'EFECTIVO' | 'YAPE' | 'PLIN' | 'TARJETA' | 'TRANSFERENCIA';

/** Cliente que devuelve GET /admin/clientes?q= (busca por nombre o celular) */
interface ClienteBuscado {
  nombre: string;
  telefono: string;
  puntos: number;
  /** Id del party de la cuenta (lo manda el pedido como clientePartyId) */
  partyId: string;
}

/** Producto para la ventana de opciones: el saldo de cada sabor menos lo que ya llevan las líneas del pedido. */
function productoConSaldoLibre(producto: ProductoCarta, lineas: LineaPedidoMesa[]): ProductoCarta {
  if (!producto.sabores) return producto;
  const usados: Record<string, number> = {};
  for (const l of lineas) {
    if (String(l.productoId) !== String(producto.id)) continue;
    for (const s of l.sabores ?? []) usados[s.saborId] = (usados[s.saborId] ?? 0) + s.cantidad;
  }
  return {
    ...producto,
    sabores: producto.sabores.map((s) => ({
      ...s,
      quedan: typeof s.quedan === 'number' ? Math.max(0, s.quedan - (usados[String(s.id)] ?? 0)) : null,
    })),
  };
}

/** Marca la primera coincidencia de `q` (ya en minúsculas) dentro de `texto` */
function resaltarCoincidencia(texto: string, q: string) {
  const i = q ? texto.toLowerCase().indexOf(q) : -1;
  if (i < 0) return texto;
  return (
    <>
      {texto.slice(0, i)}
      <mark style={{ background: '#FFE08A', color: 'inherit', padding: 0 }}>
        {texto.slice(i, i + q.length)}
      </mark>
      {texto.slice(i + q.length)}
    </>
  );
}

const PISOS_VACIOS: PisoSalon[] = [];

type PromoRegaloCaja = OfertaItem & { independiente?: boolean; alcanceTamanoValorId?: string | null };
/** Promo «compra N y llévate regalo» de un producto: el cajero la agrega con un botón (el servidor pone el regalo a S/ 0). */
const esPromoRegaloCaja = (o: PromoRegaloCaja): boolean =>
  o.tipo === 'REGALO' && o.independiente === true && o.activo !== false && o.vigenteAhora !== false && !!o.alcanceProductoId && Number(o.lleva) > 0;

/** Combos de la carta + el motivo por el que alguno está agotado (solo para el personal; la carta pública no lo trae). */
async function cargarCombosConMotivo(): Promise<OfertaItem[]> {
  const r = await api.get<OfertaItem[]>('/carta/ofertas');
  const lista = Array.isArray(r) ? r : [];
  const motivos = await api.get<Record<string, string>>('/admin/ofertas/motivos-agotado').catch(() => ({}) as Record<string, string>);
  return lista.map((o) => (o.disponible === false && motivos?.[String(o.id)] ? { ...o, motivoAgotado: motivos[String(o.id)] } : o));
}

export function ModalNuevoPedidoMesa({
  abierto,
  alCerrar,
  pisos: pisosProp = PISOS_VACIOS,
  mesaPreseleccionadaId,
  mesasPreseleccionadasIds = [],
  pasoInicial,
  canal: canalProp,
  reservaIdPreseleccionada,
  pedidoRepetir = null,
  alExitoPedido,
  alRefrescarMesas,
  puedeForzarLiberacion = false,
  puedeMesa = true,
  puedePersonal = true,
  edicion,
  extra,
  cargoInicial,
  borradorInicial,
}: ModalNuevoPedidoMesaProps) {
  const todasLasMesasIniciales = useMemo(() => {
    const list: string[] = [];
    if (mesaPreseleccionadaId) list.push(mesaPreseleccionadaId);
    if (mesasPreseleccionadasIds && mesasPreseleccionadasIds.length > 0) {
      mesasPreseleccionadasIds.forEach((id) => {
        if (!list.includes(id)) list.push(id);
      });
    }
    return list;
  }, [mesaPreseleccionadaId, mesasPreseleccionadasIds]);

  // Datos del cliente y la entrega con los que arranca el formulario: los del pedido que se repite o se edita
  const pedidoBase = useMemo(
    () =>
      pedidoRepetir ??
      extra ??
      (edicion
        ? {
            modalidad: edicion.datos.modalidad,
            cliente_nombre: edicion.datos.cliente.nombre,
            cliente_telefono: edicion.datos.cliente.telefono,
            entrega_direccion: edicion.datos.entrega.direccion,
            entrega_referencia: edicion.datos.entrega.referencia,
            entrega_lat: edicion.datos.entrega.lat,
            entrega_lng: edicion.datos.entrega.lng,
          }
        : null),
    [pedidoRepetir, edicion, extra],
  );

  const modalidadInicial: 'local' | 'llevar' | 'delivery' = useMemo(() => {
    if (pedidoBase) {
      const m = (pedidoBase.modalidad || '').toUpperCase();
      if (m === 'DELIVERY') return 'delivery';
      if (m === 'RECOGER' || m === 'LLEVAR') return 'llevar';
      return 'local';
    }
    return 'local';
  }, [pedidoBase]);

  const idTituloDialogo = useId();
  const idEleccion = useId();

  // Pasos: 'modal' | 'staff' | 'floor' | 'plan' | 'cli' | 'items'
  const [paso, setPaso] = useState<'modal' | 'staff' | 'floor' | 'plan' | 'cli' | 'items'>(
    pedidoBase
      ? 'items'
      : todasLasMesasIniciales.length > 0
      ? 'items'
      : (pasoInicial ?? 'plan'),
  );

  // Modalidad: 'local' | 'llevar' | 'delivery'
  const [modalidad, setModalidad] = useState<'local' | 'llevar' | 'delivery'>(modalidadInicial);

  // Modo en plano: 'one' (Tomar pedido) | 'join' (Juntar mesas) | 'free' (Liberar)
  const [modoPlano, setModoPlano] = useState<'one' | 'join' | 'free'>('one');
  // Lista de espera: todas las mesas llenas; el pedido se crea sin mesa y se asigna después desde Salón
  const [enEspera, setEnEspera] = useState(false);

  // Paso productos: cupón plegado y barra del pedido (celular) expandida o no
  const [cuponAbierto, setCuponAbierto] = useState(false);
  const [carritoAbierto, setCarritoAbierto] = useState(false);

  // Mesas seleccionadas
  const [mesasSeleccionadas, setMesasSeleccionadas] = useState<string[]>(todasLasMesasIniciales);
  useEffect(() => {
    if (mesasSeleccionadas.length > 0) setEnEspera(false);
  }, [mesasSeleccionadas]);

  // Copia local de las mesas: el padre la pasa, pero no siempre la refresca. El modal la actualiza
  // con el socket (salon:mesa) y tras liberar o forzar, así el plano de adentro no queda con la mesa ocupada.
  const [pisos, setPisos] = useState<PisoSalon[]>(pisosProp);
  useEffect(() => {
    setPisos(pisosProp);
  }, [pisosProp]);
  const refrescarMesas = async () => {
    try {
      const r = await salonApi.obtenerMesas();
      setPisos(r?.pisos ?? []);
    } catch {
      // sin conexión: queda la última copia
    }
  };
  useSalonSocket({
    onMesaCambio: () => {
      if (abierto && modalidad === 'local') void refrescarMesas();
    },
  });

  // Pisos activos
  const pisosActivos = useMemo(() => pisos.filter((p) => p.activo !== false), [pisos]);
  const [pisoActivoId, setPisoActivoId] = useState<string>(
    pisosActivos[0]?.id || pisos[0]?.id || '1',
  );

  // Dibujo del plano (paredes, cocina, barra…): viene de /admin/plano; las mesas y su estado, de /admin/salon/mesas
  const [planoPisos, setPlanoPisos] = useState<PisoPlano[]>([]);
  useEffect(() => {
    let vigente = true;
    Promise.resolve(salonApi.obtenerPlano?.())
      .then((r) => vigente && setPlanoPisos(r || []))
      .catch(() => vigente && setPlanoPisos([]));
    return () => {
      vigente = false;
    };
  }, []);

  // Datos cliente (para llevar o delivery)
  const [cliNombre, setCliNombre] = useState<string>(pedidoBase?.cliente_nombre || '');
  const [cliTelefono, setCliTelefono] = useState<string>(pedidoBase?.cliente_telefono || '');
  const [cliDireccion, setCliDireccion] = useState(pedidoBase?.entrega_direccion || '');
  const [cliReferencia, setCliReferencia] = useState(pedidoBase?.entrega_referencia || '');
  const [cliPagaCon, setCliPagaCon] = useState(
    pedidoRepetir?.paga_con ? String(pedidoRepetir.paga_con) : '',
  );
  const [cliPuntoMapa, setCliPuntoMapa] = useState<CoordenadaMapa | null>(
    pedidoBase?.entrega_lat != null && pedidoBase?.entrega_lng != null
      ? { lat: Number(pedidoBase.entrega_lat), lng: Number(pedidoBase.entrega_lng) }
      : null,
  );
  const [zonaInfo, setZonaInfo] = useState<{
    cubierto: boolean;
    zona: string | null;
    tarifa: number | null;
    gratisDesde: number;
    modoGratis?: 'desde' | 'mas_de';
  } | null>(null);

  // Sede de Caprichos para el mapa de delivery: se carga una sola vez (por defecto si falla)
  const [sedeLocal, setSedeLocal] = useState(SEDE_DEFECTO);
  useEffect(() => {
    let vigente = true;
    cargarSede().then((s) => vigente && setSedeLocal(s));
    return () => {
      vigente = false;
    };
  }, []);

  // Consultar zona cuando cambia cliPuntoMapa
  useEffect(() => {
    if (!cliPuntoMapa) {
      setZonaInfo(null);
      return;
    }
    let cancel = false;
    api
      .get<{ cubierto: boolean; zona: string | null; tarifa: number | null; gratisDesde: number; modoGratis?: 'desde' | 'mas_de' }>(
        `/carta/envio?lat=${cliPuntoMapa.lat}&lng=${cliPuntoMapa.lng}`,
      )
      .then((res) => {
        if (!cancel && res) setZonaInfo(res);
      })
      .catch(() => {
        if (!cancel) {
          setZonaInfo({
            cubierto: true,
            zona: 'Zona 1',
            tarifa: 5,
            gratisDesde: 70,
          });
        }
      });
    return () => {
      cancel = true;
    };
  }, [cliPuntoMapa]);

  // El celular (cliTelefono) va primero: con 9 dígitos se busca la cuenta y, si existe, se autocompleta el nombre
  // (editable) y la libreta de direcciones. Sin cuenta, el nombre se escribe y el cliente se crea como hoy.
  const telCli = cliTelefono.replace(/\D/g, '');
  const { cuenta, buscando: buscandoCuenta, error: errorCuenta, sinCuenta } = useCuentaPorCelular(telCli);
  // Dirección de la libreta elegida: id de la dirección, 'nueva' o null (todavía no eligió)
  const [direccionElegida, setDireccionElegida] = useState<string | null>(null);
  const nombreAutocompletado = useRef('');
  const huboCuenta = useRef(false);

  useEffect(() => {
    const auto = nombreAutocompletado.current;
    if (cuenta) {
      // Solo rellena si el nombre está vacío o es el que puso la búsqueda anterior: lo que escribió el usuario se respeta
      setCliNombre((prev) => (prev.trim() === '' || prev === auto ? cuenta.nombre : prev));
      nombreAutocompletado.current = cuenta.nombre;
      huboCuenta.current = true;
      setDireccionElegida(cuenta.direcciones.length === 0 ? 'nueva' : null);
      return;
    }
    if (!huboCuenta.current) return;
    // Cambió o borró el celular: se van los datos de la cuenta anterior (no deben colarse al pedido)
    huboCuenta.current = false;
    nombreAutocompletado.current = '';
    setCliNombre((prev) => (prev === auto ? '' : prev));
    setDireccionElegida(null);
    setCliDireccion('');
    setCliReferencia('');
    setCliPuntoMapa(null);
  }, [cuenta]);

  const [categorias, setCategorias] = useState<CategoriaCarta[]>([]);
  // Compras recurrentes de la cuenta que siguen en la carta (se sugieren con un clic; abre su ventana de opciones)
  const sugerenciasRecurrentes = useMemo(() => {
    const todos = categorias.flatMap((c) => c.productos || []);
    return (cuenta?.recurrentes ?? []).flatMap((r) => {
      const producto = todos.find((p) => String(p.id) === r.productoId);
      return producto ? [{ producto, veces: r.veces }] : [];
    });
  }, [cuenta, categorias]);

  const avisoCuentaCelular = (
    <>
      {buscandoCuenta && <div style={{ fontSize: '13px', color: 'var(--cp-soft)' }}>Buscando cuenta…</div>}
      {errorCuenta && (
        <div role="alert" style={{ fontSize: '13px', fontWeight: 700, color: 'var(--cp-rust)' }}>
          {errorCuenta}
        </div>
      )}
      {cuenta && (
        <div role="status" style={{ fontSize: '13px', fontWeight: 700, color: 'var(--cp-ok)' }}>
          Cliente registrado: {cuenta.nombre}
        </div>
      )}
      {sugerenciasRecurrentes.length > 0 && (
        <div data-testid="compras-recurrentes" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--cp-soft)' }}>Suele pedir:</span>
          {sugerenciasRecurrentes.map(({ producto, veces }) => (
            <button
              key={producto.id}
              type="button"
              onClick={() => setProductoSeleccionado(producto)}
              aria-label={`Agregar ${producto.nombre}, lo ha pedido ${veces} veces`}
              style={{ minHeight: '36px', padding: '0 12px', borderRadius: '999px', border: '1.5px solid var(--cp-orange)', background: 'var(--cp-white)', color: 'var(--cp-navy)', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
            >
              + {producto.nombre} ({veces})
            </button>
          ))}
        </div>
      )}
      {sinCuenta && (
        <div style={{ fontSize: '13px', color: 'var(--cp-soft)' }}>
          Celular sin cuenta: escribe el nombre del cliente.
        </div>
      )}
    </>
  );

  const elegirDireccionAnterior = (d: DireccionCliente) => {
    setDireccionElegida(d.id);
    setCliDireccion(d.direccion);
    setCliReferencia(d.referencia ?? '');
    setCliPuntoMapa(d.lat != null && d.lng != null ? { lat: d.lat, lng: d.lng } : null);
  };

  const elegirDireccionNueva = () => {
    setDireccionElegida('nueva');
    setCliDireccion('');
    setCliReferencia('');
    setCliPuntoMapa(null);
  };

  // Datos del cliente (para llevar / delivery). «Continuar» no se deshabilita: al tocarlo muestra qué falta
  // y lleva el foco al campo (ver intentarContinuarCli). El celular es obligatorio solo en delivery (sin él no suma puntos). Hace falta nombre de 2+ letras.
  // Delivery: hace falta dirección (escrita o en el mapa), venga de la libreta o sea nueva.
  const errorDatosCli =
    (telCli !== '' || modalidad === 'delivery') && (!/^9\d{8}$/.test(telCli) || telCli === '999999999')
      ? { mensaje: telCli === '' ? 'Escribe el celular del cliente: 9 dígitos que empiecen con 9' : 'El celular debe tener 9 dígitos y empezar con 9', foco: ['#cli-cel'] }
      : cliNombre.trim().length < 2
        ? { mensaje: 'Escribe el nombre del cliente (mínimo 2 letras)', foco: ['#cli-nombre'] }
        : modalidad === 'delivery' && cliDireccion.trim().length === 0 && cliPuntoMapa === null
          ? { mensaje: 'Escribe la dirección o marca el punto en el mapa', foco: ['#cli-direccion'] }
          : null;
  const cliListo = errorDatosCli === null;
  // Celular del cliente del delivery (cuenta o invitado): para ver si mandó su ubicación por WhatsApp
  const telUbicacionDelivery = telCli;
  const telefonoUbicacionDelivery = /^9\d{8}$/.test(telUbicacionDelivery) ? telUbicacionDelivery : null;
  // Con cuenta y direcciones guardadas, el formulario de dirección aparece solo si elige «Dirección nueva»
  const mostrarFormDireccion = cuenta === null || direccionElegida !== null;

  // ¿Quién pide? ('anon' | 'cliente' | 'personal')
  const [pideMode, setPideMode] = useState<'anon' | 'cliente' | 'personal'>(
    pedidoRepetir?.es_personal ? 'personal' : 'anon',
  );
  const [pideOpen, setPideOpen] = useState(false);
  const [pideQ, setPideQ] = useState('');
  const [clienteEncontrado, setClienteEncontrado] = useState<{
    nombre: string;
    telefono: string;
    puntos: number;
    partyId: string;
  } | null>(null);
  // Cliente con cuenta de «¿Quién pide?» que viaja como clientePartyId. Si el paso de datos ya identificó
  // a una cuenta por celular (delivery/recoger), esa gana y no se envía este.
  const clientePideId =
    pideMode === 'cliente' &&
    clienteEncontrado?.partyId &&
    !(modalidad !== 'local' && cuenta !== null)
      ? clienteEncontrado.partyId
      : undefined;
  const [resultadosCliente, setResultadosCliente] = useState<ClienteBuscado[]>([]);
  const [buscandoCliente, setBuscandoCliente] = useState(false);
  const [errorBuscarCliente, setErrorBuscarCliente] = useState(false);
  // Último texto que ya tiene respuesta (evita mostrar «no hay cuenta» mientras se escribe)
  const [consultaResuelta, setConsultaResuelta] = useState('');
  // Enter o «Buscar» fuerzan la búsqueda sin esperar el debounce
  const [tickBuscarCliente, setTickBuscarCliente] = useState(0);
  const buscarYaRef = useRef(false);
  const reqClienteRef = useRef(0);

  // Personal activo
  const [listaPersonal, setListaPersonal] = useState<PersonalItem[]>([]);
  const [busquedaPersonal, setBusquedaPersonal] = useState('');
  const [staffElegido, setStaffElegido] = useState<PersonalItem | null>(null);

  const [errorPersonal, setErrorPersonal] = useState(false);
  const cargarPersonal = useCallback(() => {
    setErrorPersonal(false);
    listarPersonalActivo()
      .then((res) => setListaPersonal(Array.isArray(res) ? res : []))
      .catch(() => {
        setListaPersonal([]);
        setErrorPersonal(true);
      });
  }, []);
  useEffect(() => {
    if (paso === 'staff' || pideMode === 'personal' || pideOpen) cargarPersonal();
  }, [paso, pideMode, pideOpen, cargarPersonal]);
  const avisoErrorPersonal = errorPersonal ? (
    <div role="alert" data-testid="personal-error" style={{ fontSize: '12px', color: 'var(--cp-rust)', fontWeight: 700, display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
      <span>No se pudo cargar la lista del personal.</span>
      <button type="button" onClick={cargarPersonal} style={{ minHeight: '36px', padding: '0 12px', borderRadius: '8px', border: '1.5px solid var(--cp-line)', background: 'var(--cp-white)', cursor: 'pointer' }}>
        Reintentar
      </button>
    </div>
  ) : null;

  const personalFiltrado = useMemo(() => {
    const q = busquedaPersonal.toLowerCase().trim();
    if (!q) return listaPersonal;
    return listaPersonal.filter(
      (u) =>
        u.nombre.toLowerCase().includes(q) ||
        String((u as any).dni || '').toLowerCase().includes(q) ||
        (u.rol || '').toLowerCase().includes(q),
    );
  }, [listaPersonal, busquedaPersonal]);

  // Cliente con cuenta: busca mientras escribe (desde 2 caracteres, 300 ms). Solo vale la última respuesta.
  useEffect(() => {
    const q = pideQ.trim();
    const reqId = ++reqClienteRef.current;
    if (pideMode !== 'cliente' || !pideOpen || q.length < 2) {
      buscarYaRef.current = false;
      setResultadosCliente([]);
      setBuscandoCliente(false);
      setErrorBuscarCliente(false);
      return;
    }
    setBuscandoCliente(true);
    setErrorBuscarCliente(false);
    const timer = setTimeout(async () => {
      try {
        const res: any = await api.get(`/admin/clientes?q=${encodeURIComponent(q)}`);
        if (reqId !== reqClienteRef.current) return;
        const list: any[] = Array.isArray(res) ? res : res?.items || [];
        setResultadosCliente(
          list.slice(0, 6).map((c) => ({
            nombre: c.nombre || `${c.nombres || ''} ${c.apellidos || ''}`.trim(),
            telefono: c.telefono || '',
            puntos: Number(c.puntos || 0),
            partyId: c.id != null ? String(c.id) : '',
          })),
        );
        setConsultaResuelta(q);
      } catch {
        if (reqId !== reqClienteRef.current) return;
        setResultadosCliente([]);
        setErrorBuscarCliente(true);
        setConsultaResuelta(q);
      } finally {
        if (reqId === reqClienteRef.current) setBuscandoCliente(false);
      }
    }, buscarYaRef.current ? 0 : 300);
    buscarYaRef.current = false;
    return () => clearTimeout(timer);
  }, [pideQ, pideMode, pideOpen, tickBuscarCliente]);

  const forzarBusquedaCliente = () => {
    buscarYaRef.current = true;
    setTickBuscarCliente((n) => n + 1);
  };

  // Carta y productos
  const [cargandoCarta, setCargandoCarta] = useState(false);
  const [errorCarta, setErrorCarta] = useState<string | null>(null);
  const [categoriaActivaId, setCategoriaActivaId] = useState<string>('todas');
  const [busqueda, setBusqueda] = useState('');
  const [conImagenes, setConImagenes] = useState(true);
  const [soloDisponibles, setSoloDisponibles] = useState(false);
  const [fotoVista, setFotoVista] = useState<ProductoCarta | null>(null);

  // Ventana de opciones del producto
  const [productoSeleccionado, setProductoSeleccionado] = useState<ProductoCarta | null>(null);
  // Combos con su disponibilidad en tiempo real (plan B si se agota una parte fija)
  const [ofertasCombo, setOfertasCombo] = useState<OfertaItem[]>([]);
  useEffect(() => {
    (async () => {
      try {
        setOfertasCombo(await cargarCombosConMotivo());
      } catch {
        setOfertasCombo([]);
      }
    })();
  }, []);

  // Carrito de líneas de pedido
  const [lineas, setLineas] = useState<LineaPedidoMesa[]>(() => (edicion ? edicion.datos.lineas.map(aLineaMesa) : []));
  const { puede: puedeCortesia } = usePermisosCortesia();
  const puedeDarCupon = usePuedeDarCupon();
  // Cupón «Lo da el personal» que se da a este cliente con el pedido (sale impreso en su ticket)
  const [cuponDarId, setCuponDarId] = useState<string | null>(null);
  // Pedido creado pero con el cupón no dado: se avisa y el pedido no se vuelve a enviar
  const [avisoCupon, setAvisoCupon] = useState<string | null>(null);
  const puedeSaldarPersonal = usePuedeSaldarPersonal();
  // Pedido del personal: se carga a su crédito (se paga en su cuenta) o paga en el momento
  const [pagoPersonal, setPagoPersonal] = useState<'credito' | 'ahora'>('credito');
  const [medioPersonal, setMedioPersonal] = useState('EFECTIVO');
  const [lineaCortesiaId, setLineaCortesiaId] = useState<string | null>(null);

  // Editar pedido: versión que vio quien edita, conflicto con otra edición y quién más lo tiene abierto
  const [versionEdicion, setVersionEdicion] = useState(edicion?.datos.version ?? 0);
  const [conflictoEdicion, setConflictoEdicion] = useState(false);
  const [editandoPor, setEditandoPor] = useState<string | null>(edicion?.datos.editandoPor?.nombre ?? null);
  const [confirmarGuardar, setConfirmarGuardar] = useState(false);
  // Línea que se está cambiando: se reemplaza al agregar la nueva y se conserva si se cierra la ventana
  const [lineaEnCambio, setLineaEnCambio] = useState<string | null>(null);
  const guardandoEdicion = useRef(false);
  const idEdicion = edicion?.datos.id;

  // Avisa a las demás pantallas que alguien edita este pedido (se repite cada minuto; vale 2) y lo libera al salir
  useEffect(() => {
    if (!idEdicion) return;
    const avisar = (activo: boolean) => void Promise.resolve(pedidosApi.avisarEditando(idEdicion, activo)).catch(() => undefined);
    avisar(true);
    const cada = setInterval(() => avisar(true), 60_000);
    return () => {
      clearInterval(cada);
      avisar(false);
    };
  }, [idEdicion]);

  // Si hay pedidoRepetir y ya cargó la carta, precargar líneas
  useEffect(() => {
    if (!pedidoRepetir || !Array.isArray(pedidoRepetir.lineas) || categorias.length === 0) return;
    if (lineas.length > 0) return;
    const todosProds = categorias.flatMap((c) => c.productos || []);
    const precargadas: LineaPedidoMesa[] = pedidoRepetir.lineas.map((l: any, idx: number) => {
      const prodMatch = todosProds.find(
        (p) =>
          String(p.id) === String(l.producto_id || l.productoId || '') ||
          p.nombre.toLowerCase() === String(l.nombre || '').toLowerCase(),
      );
      const cant = Number(l.cantidad) || 1;
      const unit = Number(l.precio_unit) || Number(prodMatch?.precio) || 0;
      const tamMatch =
        l.tamano && prodMatch?.tamanos
          ? prodMatch.tamanos.find((t) => t.nombre.toLowerCase() === String(l.tamano).toLowerCase())
          : undefined;
      return {
        id: `rep-${idx}-${Date.now()}`,
        productoId: prodMatch?.id ?? l.producto_id ?? l.productoId ?? 1,
        nombre: l.nombre || prodMatch?.nombre || 'Producto',
        tamanoId: tamMatch?.id,
        tamanoNombre: l.tamano || tamMatch?.nombre || undefined,
        unidadesTamano: tamMatch?.unidades,
        cantidad: cant,
        precioUnitario: unit,
        precioTotal: unit * cant,
        opciones: [],
        nota: l.nota || undefined,
        personas: Array.isArray(l.nombres_persona) ? l.nombres_persona : undefined,
      };
    });
    if (precargadas.length > 0) {
      setLineas(precargadas);
    }
    if (pedidoRepetir.modalidad === 'MESA' && todasLasMesasIniciales.length === 0) {
      const todas = pisos.flatMap((p) => p.mesas || []);
      const libre = todas.find((m) => m.estado !== 'OCUPADA' && m.activo !== false);
      if (libre) setMesasSeleccionadas([libre.id]);
    }
  }, [pedidoRepetir, categorias]);

  // Cupón
  const [cuponInput, setCuponInput] = useState('');
  const [cuponAplicado, setCuponAplicado] = useState<{ codigo: string; descuento: number; envioGratis?: boolean } | null>(
    null,
  );
  const [cuponError, setCuponError] = useState<string | null>(null);

  // Nota general para cocina
  const notaGeneral = '';

  // Diálogo de confirmación
  const [confirmarEnviar, setConfirmarEnviar] = useState(false);
  const [errorExtra, setErrorExtra] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const claveEnvioRef = useRef<{ firma: string; clave: string } | null>(null);
  // Se activa al tocar el botón con datos incompletos: desde ahí cada falta se muestra junto a su campo
  const [intentoEnvio, setIntentoEnvio] = useState(false);
  const [intentoCli, setIntentoCli] = useState(false);
  useEffect(() => {
    if (!abierto) {
      setIntentoEnvio(false);
      setIntentoCli(false);
      // Al cerrar a mitad, la mesa elegida no queda «pegada» para la próxima vez
      setMesasSeleccionadas(todasLasMesasIniciales);
      setValorComp(VALOR_COMPROBANTE_VACIO);
    }
  }, [abierto]);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);

  // Comprobante obligatorio (boleta o factura) en mozo y Caja. Sin elegir, no se envía.
  const [valorComp, setValorComp] = useState<ValorComprobante>(VALOR_COMPROBANTE_VACIO);
  // Marca «Boleta por defecto»: solo sugiere la boleta como valor inicial; hay que confirmarla igual
  useEffect(() => {
    if (!abierto) return;
    comprobantesApi
      .obtenerBoletaPorDefecto()
      .then((r) => {
        if (r.activo) setValorComp((v) => (v.tipo === null ? { ...v, tipo: 'BOLETA' } : v));
      })
      .catch(() => undefined);
  }, [abierto]);
  // Cómo paga (mesa, llevar y delivery): un medio o pago dividido. La parte digital pide voucher opcional.
  const [filasPlan, setFilasPlan] = useState<FilaPlan[]>(() => planInicial('EFECTIVO', 0));
  // Dos pasos dentro de «items»: 1 Pedido (productos y cliente) y 2 Pago (cómo paga, propina y comprobante)
  const [fase, setFase] = useState<'pedido' | 'pago'>('pedido');
  // Mesa de local: «Pagar ahora» registra el pago al enviar; «Pagar al final» se cobra al cerrar la cuenta
  const [cuandoPaga, setCuandoPaga] = useState<CuandoPaga>('final');
  // «¿Para cuándo?»: Ahora (como siempre), Mañana u otra fecha. Un programado no sale a cocina hoy; puede llevar un adelanto de hoy
  const [paraCuando, setParaCuando] = useState<ParaCuando>(PARA_CUANDO_AHORA);
  const [adelantoTexto, setAdelantoTexto] = useState('');
  const [medioAdelanto, setMedioAdelanto] = useState<MedioAdelanto>('EFECTIVO');
  // Propina de monto libre (texto) y qué canales la tienen encendida en Configuración › Propinas
  const [propinaTexto, setPropinaTexto] = useState('');
  const [cfgPropina, setCfgPropina] = useState<{ mozo: boolean; caja: boolean; tope: number }>({ mozo: false, caja: false, tope: 200 });
  const canalActual: 'MOZO' | 'CAJA' = canalProp ?? (pasoInicial === 'modal' ? 'CAJA' : 'MOZO');
  useEffect(() => {
    if (!abierto) {
      setFase('pedido');
      setPropinaTexto('');
      return;
    }
    let vigente = true;
    Promise.resolve(api.get<{ propina?: { mozo?: boolean; caja?: boolean; tope?: number } }>('/carta/local'))
      .then((d) => {
        if (vigente && d?.propina) {
          setCfgPropina({ mozo: d.propina.mozo === true, caja: d.propina.caja === true, tope: d.propina.tope && d.propina.tope > 0 ? d.propina.tope : 200 });
        }
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [abierto]);
  // Capturas por medio digital tras crear el pedido (y, con «Pagar ahora», el registro del pago)
  const [capturasPago, setCapturasPago] = useState<{
    pedido: { id: string; codigo: string };
    plan: PlanPagoItem[];
    res: any;
    registrar: boolean;
    pagaCon?: number;
    errorInicial?: string;
  } | null>(null);
  const [pedidoVoucher, setPedidoVoucher] = useState<{
    pedido: { id: string; codigo: string; pagoMetodo: MedioPagoMozo; montoDigital: number };
    res: any;
  } | null>(null);

  // Mesa ocupada mantenida 2 s: vista previa (forzar liberación solo ahí, con permiso mesas/liberar)
  const [vistaPreviaId, setVistaPreviaId] = useState<string | null>(null);

  // Aviso al tocar una mesa que no se puede elegir
  const [avisoMesa, setAvisoMesa] = useState<string | null>(null);

  // Personas de la mesa (opcional). Si los asientos no alcanzan, se avisa y el local confirma antes de enviar.
  const [personasTxt, setPersonasTxt] = useState('');
  const [capacidadAceptada, setCapacidadAceptada] = useState(false);
  const [avisoCapacidad, setAvisoCapacidad] = useState(false);
  const personasNum = /^\d+$/.test(personasTxt.trim()) && Number(personasTxt) > 0 ? Number(personasTxt) : undefined;

  // Cargar carta al montar
  useEffect(() => {
    let cancel = false;
    async function cargar() {
      setCargandoCarta(true);
      setErrorCarta(null);
      try {
        const res = await salonApi.obtenerCarta();
        if (!cancel && res?.categorias) {
          setCategorias(res.categorias);
        }
      } catch (err: any) {
        if (!cancel) {
          setErrorCarta(err?.message || 'Error al cargar la carta');
        }
      } finally {
        if (!cancel) setCargandoCarta(false);
      }
    }
    cargar();
    return () => {
      cancel = true;
    };
  }, []);

  // Mesas del piso actual
  const pisoActual = pisos.find((p) => p.id === pisoActivoId) || pisos[0];
  const mesasPiso = pisoActual?.mesas || [];
  const planoActual = planoPisos.find((p) => p.id === pisoActivoId) || planoPisos[0];
  // sin dibujo del plano (o si falla), las mesas se dibujan con sus coordenadas
  const elementosPlano: ElementoPlano[] = useMemo(() => {
    const base = (planoActual?.elementos || []).filter((e) => e.activo !== false);
    if (base.length > 0) return base;
    return mesasPiso.map((m) => ({
      id: m.id,
      pisoId: m.pisoId,
      tipo: 'MESA',
      nombre: m.nombre,
      x: m.x,
      y: m.y,
      ancho: m.ancho,
      alto: m.alto,
      numero: m.numero,
      asientos: m.asientos,
      activo: m.activo,
    }));
  }, [planoActual, mesasPiso]);

  // Todas las mesas
  const todasLasMesas = useMemo(() => pisos.flatMap((p) => p.mesas || []), [pisos]);

  // Nombres de mesas seleccionadas
  const textoMesas = useMemo(() => {
    if (extra) return extra.mesa_nombre || 'Sin mesa';
    if (enEspera) return 'Lista de espera';
    if (mesasSeleccionadas.length === 0) return 'Sin mesa';
    return todasLasMesas
      .filter((m) => mesasSeleccionadas.includes(m.id))
      .map((m) => m.nombre || `Mesa ${m.numero}`)
      .join(' + ');
  }, [mesasSeleccionadas, todasLasMesas, enEspera, extra]);

  // Sin ninguna mesa libre: el botón de la lista de espera se destaca
  const sinMesasLibres = useMemo(
    () => todasLasMesas.filter((m) => m.activo !== false && m.estado !== 'OCUPADA').length === 0,
    [todasLasMesas],
  );

  // Asientos totales de mesas seleccionadas
  const asientosSeleccionados = useMemo(() => {
    return todasLasMesas
      .filter((m) => mesasSeleccionadas.includes(m.id))
      .reduce((acc, m) => acc + (Number(m.asientos) || 4), 0);
  }, [mesasSeleccionadas, todasLasMesas]);

  // Capacidad real de las mesas elegidas (asientos, como en el servidor) frente a las personas
  const capacidadElegida = useMemo(
    () => todasLasMesas.filter((m) => mesasSeleccionadas.includes(m.id)).reduce((acc, m) => acc + (m.asientos ?? 0), 0),
    [mesasSeleccionadas, todasLasMesas],
  );
  const asientosFaltan = personasNum !== undefined && mesasSeleccionadas.length > 0 ? Math.max(0, personasNum - capacidadElegida) : 0;

  // Croquis: mesas ocupadas (no elegibles) y reservadas (se ven, pero se pueden elegir)
  const ocupadasCroquis = useMemo(
    () =>
      Object.fromEntries(
        todasLasMesas.filter((m) => m.estado === 'OCUPADA').map((m) => [m.id, { nombre: m.pedido?.codigo ?? null }]),
      ),
    [todasLasMesas],
  );
  const reservadasCroquis = useMemo(
    () =>
      Object.fromEntries(
        todasLasMesas
          .filter((m) => m.estado !== 'OCUPADA' && m.reserva)
          .map((m) => [m.id, { reservaId: m.reserva?.id, nombre: m.reserva?.nombre ?? null, hora: m.reserva?.hora ?? null }]),
      ),
    [todasLasMesas],
  );

  // ---- Borrador del pedido de mesa (se guarda en el servidor; no ocupa la mesa ni va a cocina) ----
  const esPedidoNuevoLocal = !edicion && !extra && modalidad === 'local';
  const mesaBorrador = mesasSeleccionadas.length === 1 && !enEspera ? mesasSeleccionadas[0] : null;
  const hayEscrito = esPedidoNuevoLocal && (lineas.length > 0 || cliNombre.trim() !== '' || cliTelefono.trim() !== '');
  const [salirPregunta, setSalirPregunta] = useState(false);
  const [reemplazoPregunta, setReemplazoPregunta] = useState<BorradorMesa | null>(null);
  const [borradorPregunta, setBorradorPregunta] = useState<BorradorMesa | null>(null);
  const [errorBorrador, setErrorBorrador] = useState<string | null>(null);
  // Mesa del borrador que se retomó: al enviar con éxito se borra
  const [borradorOrigen, setBorradorOrigen] = useState<string | null>(null);
  const consultadaRef = useRef<string | null>(borradorInicial?.mesaId ?? null);

  const pedirCerrar = () => {
    if (hayEscrito) setSalirPregunta(true);
    else alCerrar();
  };

  const contenidoBorrador = () => ({
    lineas,
    cliNombre,
    cliTelefono,
    pideMode,
    clienteEncontrado,
    staffElegido,
    cuponAplicado,
    personasTxt,
    cuandoPaga,
    filasPlan,
    pagoPersonal,
    medioPersonal,
    fase,
  });

  const guardarComoBorrador = async (reemplazar = false) => {
    if (!mesaBorrador) return;
    setErrorBorrador(null);
    try {
      if (!reemplazar && mesaBorrador !== borradorOrigen) {
        const previo = await salonApi.borradorDeMesa(mesaBorrador);
        if (previo) {
          setSalirPregunta(false);
          setReemplazoPregunta(previo);
          return;
        }
      }
      await salonApi.guardarBorradorMesa(mesaBorrador, contenidoBorrador(), lineas.reduce((a, l) => a + l.cantidad, 0));
      setSalirPregunta(false);
      setReemplazoPregunta(null);
      alCerrar();
    } catch (err: any) {
      setReemplazoPregunta(null);
      setSalirPregunta(true);
      setErrorBorrador(err?.message || 'No se pudo guardar el borrador. Inténtalo otra vez.');
    }
  };

  const restaurarBorrador = async (b: BorradorMesa) => {
    const c = b.contenido ?? {};
    setLineas(Array.isArray(c.lineas) ? c.lineas : []);
    setCliNombre(c.cliNombre ?? '');
    setCliTelefono(c.cliTelefono ?? '');
    if (c.pideMode) setPideMode(c.pideMode);
    setClienteEncontrado(c.clienteEncontrado ?? null);
    setStaffElegido(c.staffElegido ?? null);
    setCuponAplicado(c.cuponAplicado ?? null);
    setPersonasTxt(c.personasTxt ?? '');
    if (c.cuandoPaga) setCuandoPaga(c.cuandoPaga);
    if (Array.isArray(c.filasPlan) && c.filasPlan.length > 0) setFilasPlan(c.filasPlan);
    if (c.pagoPersonal) setPagoPersonal(c.pagoPersonal);
    if (c.medioPersonal) setMedioPersonal(c.medioPersonal);
    setFase(c.fase === 'pago' ? 'pago' : 'pedido');
    setBorradorOrigen(b.mesaId);
    // La mesa puede haberse ocupado mientras tanto: se pide otra libre y se conservan los productos
    let ocupada = false;
    try {
      const r = await salonApi.obtenerMesas();
      const m = (r?.pisos ?? []).flatMap((p) => p.mesas || []).find((x) => x.id === b.mesaId);
      ocupada = m?.estado === 'OCUPADA';
    } catch {
      // sin conexión: se intenta con la mesa; el servidor avisa al enviar
    }
    if (ocupada) {
      setMesasSeleccionadas([]);
      setFase('pedido');
      setPaso('plan');
      setAvisoMesa(`${b.mesaNombre} ya está ocupada. Elige otra mesa libre; tus productos se conservan.`);
    } else {
      setMesasSeleccionadas([b.mesaId]);
      setPaso('items');
    }
  };

  // Al abrir desde Mis pedidos › Continuar
  useEffect(() => {
    if (borradorInicial) void restaurarBorrador(borradorInicial);
  }, []);

  // Al llegar a los productos de una mesa con borrador (de cualquier mozo), se pregunta qué hacer
  useEffect(() => {
    if (!abierto || paso !== 'items' || !esPedidoNuevoLocal || !mesaBorrador || pedidoRepetir) return;
    if (lineas.length > 0 || consultadaRef.current === mesaBorrador) return;
    consultadaRef.current = mesaBorrador;
    void (async () => {
      try {
        const b = await salonApi.borradorDeMesa(mesaBorrador);
        if (b) setBorradorPregunta(b);
      } catch {
        // sin borrador o sin conexión: se sigue con un pedido nuevo
      }
    })();
  }, [abierto, paso, mesaBorrador]);

  // Croquis nuevo (elegir una o varias mesas): tocar una libre la elige; en «Tomar pedido», la primera abre la carta
  const alCambiarSeleccionCroquis = (ids: string[]) => {
    setAvisoMesa(null);
    setCapacidadAceptada(false);
    if (modoPlano === 'one') {
      // Tocar la mesa que ya estaba elegida (al volver atrás) la deselecciona en el croquis: igual se sigue con esa mesa
      const nueva = ids.find((id) => !mesasSeleccionadas.includes(id)) ?? mesasSeleccionadas[0];
      if (nueva) {
        setMesasSeleccionadas([nueva]);
        setPaso('items');
      }
      return;
    }
    setMesasSeleccionadas(ids);
  };

  // Manejar clic en mesa en el plano
  const handleClicMesa = (mesa: MesaSalon) => {
    if (modoPlano === 'free') {
      if (mesa.estado === 'OCUPADA') {
        setAvisoMesa(`${mesa.nombre || `Mesa ${mesa.numero}`} está ocupada. Para liberarla, mantén presionada la mesa en el plano del salón.`);
      }
      return;
    }

    if (mesa.estado === 'OCUPADA') {
      setAvisoMesa(`${mesa.nombre || `Mesa ${mesa.numero}`} está ocupada. Elige una mesa libre.`);
      return;
    }
    setAvisoMesa(null);

    if (modoPlano === 'one') {
      setMesasSeleccionadas([mesa.id]);
      setPaso('items');
    } else {
      // Juntar varias mesas
      setMesasSeleccionadas((prev) => {
        if (prev.includes(mesa.id)) {
          return prev.filter((id) => id !== mesa.id);
        }
        return [...prev, mesa.id];
      });
    }
  };

  // Editar pedido, «Cambiar»: las líneas nuevas ocupan el lugar de la que se estaba cambiando
  const insertarEnLugar = (prev: LineaPedidoMesa[], nuevas: LineaPedidoMesa[]) => {
    if (!lineaEnCambio) return [...prev, ...nuevas];
    const i = prev.findIndex((l) => l.id === lineaEnCambio);
    setLineaEnCambio(null);
    if (i < 0) return [...prev, ...nuevas];
    return [...prev.slice(0, i), ...nuevas, ...prev.slice(i + 1)];
  };

  // Promo de regalo (p. ej. 2 carrot cake + 1 gratis): entra el paquete marcado con la promo y el servidor suma el regalo a S/ 0
  const agregarPromoRegalo = (o: PromoRegaloCaja) => {
    const prod = categorias.flatMap((c) => c.productos).find((p) => String(p.id) === String(o.alcanceProductoId));
    if (!prod) return;
    const tam = o.alcanceTamanoValorId ? prod.tamanos.find((t) => String(t.tamanoValorId) === String(o.alcanceTamanoValorId)) : undefined;
    if (prod.tamanos.length > 0 && !tam) return;
    const cant = Number(o.lleva);
    const unit = Number(tam ? tam.precio : prod.precio);
    const nueva: LineaPedidoMesa = {
      id: `${prod.id}-promo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productoId: prod.id,
      nombre: `🎁 ${prod.nombre} · ${cant} + ${Number(o.regaloCantidad) || 1} gratis`,
      tamanoId: tam?.id,
      tamanoNombre: tam?.nombre,
      cantidad: cant,
      precioUnitario: unit,
      precioTotal: unit * cant,
      opciones: [],
      ofertaId: String(o.id),
      unidadesTamano: tam?.unidades,
    };
    setLineas((prev) => insertarEnLugar(prev, [nueva]));
  };

  // Agregar producto desde VentanaOpcionesProducto
  const handleAgregarProductoConfigurado = (config: ProductoConfigurado) => {
    // Opciones distintas por bebida: las iguales van juntas en una línea y las diferentes en líneas aparte
    // (el envío manda las opciones por línea, así que cada línea lleva solo unidades con la misma elección)
    const grupos = agruparUnidadesIguales(config.unidades);
    if (grupos.length > 1) {
      const base = config.tamano ? config.tamano.precio : config.producto.precio || 0;
      const nuevas = grupos.map((g, k): LineaPedidoMesa => {
        const unit = base + g[0].opciones.reduce((a, o) => a + Number(o.precioExtra || 0), 0);
        return {
          id: `${config.producto.id}-${Date.now()}-${k}-${Math.random().toString(36).substr(2, 4)}`,
          productoId: config.producto.id,
          nombre: config.producto.nombre,
          tamanoId: config.tamano ? config.tamano.id : undefined,
          tamanoNombre: config.tamano ? config.tamano.nombre : undefined,
          cantidad: g.length,
          precioUnitario: unit,
          precioTotal: unit * g.length,
          opciones: g[0].opciones,
          unidades: g.map((u) => ({ persona: u.nombreVaso, opciones: u.opciones })),
          nota: config.nota,
          ofertaId: config.ofertaId,
          comboElecciones: config.comboElecciones,
          unidadesTamano: config.tamano?.unidades,
          personas: g.map((u) => u.nombreVaso).filter(Boolean),
        };
      });
      setLineas((prev) => insertarEnLugar(prev, nuevas));
      return;
    }
    const nuevaLinea: LineaPedidoMesa = {
      id: `${config.producto.id}-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      productoId: config.producto.id,
      nombre: config.producto.nombre,
      tamanoId: config.tamano ? config.tamano.id : undefined,
      tamanoNombre: config.tamano ? config.tamano.nombre : undefined,
      cantidad: config.cantidad,
      precioUnitario: config.precioUnitario,
      precioTotal: config.precioTotal,
      opciones: config.opcionesGlobales,
      unidades: config.unidades.map((u) => ({
        persona: u.nombreVaso,
        opciones: u.opciones,
      })),
      nota: config.nota,
      ofertaId: config.ofertaId,
      comboElecciones: config.comboElecciones,
      unidadesPorMezcla: config.unidadesPorMezcla,
      unidadesTamano: config.tamano?.unidades,
      sabores: config.sabores,
      personas: config.nombresBebidas ?? config.unidades.map((u) => u.nombreVaso).filter(Boolean),
    };

    setLineas((prev) => insertarEnLugar(prev, [nuevaLinea]));
  };

  // Stepper de línea de carrito
  const actualizarCantidadLinea = (id: string, delta: number) => {
    setLineas((prev) =>
      prev
        .map((lin) => {
          if (lin.id === id) {
            // con mezcla de sabores la cantidad cambia el reparto: se quita la línea y se vuelve a agregar
            if (lin.unidadesPorMezcla !== undefined) return lin;
            const nuevaCantidad = lin.cantidad + delta;
            if (nuevaCantidad <= 0) return null;
            return {
              ...lin,
              cantidad: nuevaCantidad,
              precioTotal: lin.precioUnitario * nuevaCantidad,
              llevar: Math.min(lin.llevar ?? 0, nuevaCantidad),
            };
          }
          return lin;
        })
        .filter(Boolean) as LineaPedidoMesa[],
    );
  };

  // Quitar línea
  const quitarLinea = (id: string) => {
    setLineas((prev) => prev.filter((l) => l.id !== id));
  };

  // Subtotal, Descuentos y Total
  const subtotal = useMemo(() => {
    return lineas.reduce((acc, l) => acc + (l.cortesia ? 0 : l.precioTotal), 0);
  }, [lineas]);

  // «Servicio o producto» libre: va aparte de los productos (sin descuentos ni promos) y suma al total.
  // Al editar, los que ya tenía el pedido siguen contando pero no se editan aquí.
  const puedeCargoLibre = usePuedeCargoLibre() && !edicion && pideMode !== 'personal';
  const [cargos, setCargos] = useState<Array<CargoLibreDatos & { id: string }>>(() => (cargoInicial ? [{ ...cargoInicial, id: 'cl-0' }] : []));
  const [cargoAbierto, setCargoAbierto] = useState(false);
  const cargosTotal = useMemo(
    () => Math.round((cargos.reduce((a, c) => a + c.monto, 0) + (edicion?.datos.cargosLibres ?? []).reduce((a, c) => a + c.monto, 0)) * 100) / 100,
    [cargos, edicion],
  );

  // Lo que descontará el servidor (promociones del canal local + cupón): el total y el plan de pago
  // deben salir con ese mismo descuento o el servidor responde que el plan no cuadra.
  const [descuentoServidor, setDescuentoServidor] = useState<number | null>(null);
  // La vista previa de descuentos está en vuelo (o falló): no se muestra un total viejo ni se deja enviar con él
  const [calculandoDescuento, setCalculandoDescuento] = useState(false);
  const [falloDescuento, setFalloDescuento] = useState(false);
  // Canje de puntos (cliente con cuenta): monto elegible que devuelve la vista previa y lo que escribe el cajero/mozo
  const [montoCanjeable, setMontoCanjeable] = useState<number | null>(null);
  const [puntosTexto, setPuntosTexto] = useState('');
  // Pedido del personal: el servidor devuelve también su descuento (misma cuenta que al guardar); null = sin confirmar
  const [descuentoPersonal, setDescuentoPersonal] = useState<{ pct: number; monto: number } | null>(null);
  const colaboradorPrevia = pideMode === 'personal' && !extra && !edicion ? staffElegido?.partyId : undefined;
  // Promos y cupones por medio de pago: el servidor descuenta según los medios del pago (todo el pedido) y avisa lo que ahorraría con otro
  const mediosDelPago = filasPlan.map((f) => f.medio);
  const [ahorrosPorMedio, setAhorrosPorMedio] = useState<Array<{ medio: string; ahorro: number }>>([]);
  const claveDescuento = JSON.stringify([
    mediosDelPago,
    lineas.filter((l) => !l.cortesia).map((l) => [l.productoId, l.cantidad, l.precioTotal, l.ofertaId ?? null]),
    cuponAplicado?.codigo ?? null,
    modalidad,
    colaboradorPrevia ? String(colaboradorPrevia) : null,
  ]);
  useEffect(() => {
    const aValidar = lineas.filter((l) => !l.cortesia);
    if (aValidar.length === 0) {
      setDescuentoServidor(null);
      setMontoCanjeable(null);
      setDescuentoPersonal(null);
      setCalculandoDescuento(false);
      setFalloDescuento(false);
      return;
    }
    let vigente = true;
    // El descuento de la firma anterior ya no vale: se limpia hasta que responda la vista previa
    setDescuentoServidor(null);
    setCalculandoDescuento(true);
    setFalloDescuento(false);
    const pedir = (colaboradorPartyId?: string | number) =>
      api.post<{ descuentoTotal: number; montoCanjeable?: number; descuentoPersonal?: { pct: number; monto: number }; ahorrosPorMedio?: Array<{ medio: string; ahorro: number }> }>('/admin/ofertas/vista-previa', {
        medios: mediosDelPago,
        canal: edicion?.datos.canal ?? canalProp ?? (pasoInicial === 'modal' ? 'CAJA' : 'MOZO'),
        codigo: cuponAplicado?.codigo,
        // mesa/local = COMER_LOCAL: las promociones valen según el tipo de pedido
        modalidad: modalidad === 'local' ? 'COMER_LOCAL' : modalidad === 'llevar' ? 'LLEVAR' : 'DELIVERY',
        lineas: aValidar.map((l) => ({
          productoId: l.productoId,
          cantidad: l.cantidad,
          subtotal: l.precioTotal,
          precioUnitario: l.precioUnitario,
          ...(l.ofertaId ? { ofertaId: l.ofertaId } : {}),
        })),
        ...(colaboradorPartyId ? { colaboradorPartyId: String(colaboradorPartyId) } : {}),
      });
    setDescuentoPersonal(null);
    Promise.resolve(pedir(colaboradorPrevia))
      // Si falla con el trabajador, se pide sin él: no se inventa el descuento del personal (el servidor aplica el real al guardar)
      .catch((e) => (colaboradorPrevia ? pedir() : Promise.reject(e)))
      .then((r) => {
        if (!vigente) return;
        setDescuentoServidor(typeof r?.descuentoTotal === 'number' ? Math.round(r.descuentoTotal * 100) / 100 : null);
        setMontoCanjeable(typeof r?.montoCanjeable === 'number' ? r.montoCanjeable : null);
        setAhorrosPorMedio(Array.isArray(r?.ahorrosPorMedio) ? r.ahorrosPorMedio : []);
        const dp = r?.descuentoPersonal;
        setDescuentoPersonal(colaboradorPrevia && dp && typeof dp.monto === 'number' ? { pct: Number(dp.pct), monto: Math.round(dp.monto * 100) / 100 } : null);
        setCalculandoDescuento(false);
      })
      .catch(() => {
        if (!vigente) return;
        setCalculandoDescuento(false);
        setFalloDescuento(true);
        setDescuentoServidor(null);
        setMontoCanjeable(null);
        setDescuentoPersonal(null);
      });
    return () => {
      vigente = false;
    };
  }, [claveDescuento]);

  const descuento = useMemo(() => {
    if (descuentoServidor !== null) return descuentoServidor;
    if (cuponAplicado) return cuponAplicado.descuento;
    return 0;
  }, [descuentoServidor, cuponAplicado]);

  const envioCalculado = useMemo(() => {
    // Extra: el envío ya se cobró en el pedido original
    if (extra || modalidad !== 'delivery') return 0;
    // Editar: mientras no se consulta la zona del punto, queda el envío que ya tenía el pedido
    if (edicion && !zonaInfo) return edicion.datos.envio ?? 0;
    if (!zonaInfo || !zonaInfo.cubierto || zonaInfo.tarifa == null) return 0;
    return calcularEnvioFinal(
      subtotal,
      Number(zonaInfo.tarifa),
      reglaEnvioGratis(zonaInfo.gratisDesde, zonaInfo.modoGratis),
    );
  }, [modalidad, zonaInfo, subtotal]);

  const montoPersonal = colaboradorPrevia ? (descuentoPersonal?.monto ?? 0) : 0;
  const personalSinConfirmar = !!colaboradorPrevia && descuentoPersonal === null && lineas.some((l) => !l.cortesia);
  // Canje de puntos: solo con la cuenta elegida (local: «¿Quién pide?»; llevar/delivery: celular con cuenta), sin cupón
  // y fuera del personal. El total y el plan de pago salen NETOS (1 punto = S/ 1).
  const cuentaPuntos =
    extra || edicion
      ? null
      : modalidad === 'local'
        ? pideMode === 'cliente' && clienteEncontrado
          ? { partyId: clienteEncontrado.partyId, saldo: clienteEncontrado.puntos }
          : null
        : cuenta
          ? { partyId: cuenta.party, saldo: cuenta.puntos }
          : null;
  const motivoCanje = motivoSinCanje({
    personal: pideMode === 'personal',
    cupon: !!cuponAplicado,
    tieneCuenta: !!cuentaPuntos,
    saldo: cuentaPuntos?.saldo ?? 0,
    canjeable: montoCanjeable,
  });
  const puntosCanje = motivoCanje ? 0 : puntosDeTexto(puntosTexto, topeCanjeLocal(cuentaPuntos?.saldo ?? 0, montoCanjeable));
  useEffect(() => {
    if (motivoCanje && puntosTexto !== '') setPuntosTexto('');
  }, [motivoCanje]);
  const total = Math.max(0, Math.round((subtotal + cargosTotal - descuento - montoPersonal - puntosCanje + envioCalculado) * 100) / 100);

  // ¿Se declara el pago en este pedido? Mesa de local solo con «Pagar ahora»; llevar, delivery y extra siempre.
  const personalPide = pideMode === 'personal' && !extra;
  // Programado (Caja y mozo): no declara pago ahora; solo un adelanto opcional. El resto se cobra el día que paguen
  const puedeProgramar = !extra && !edicion && !pedidoBase && pideMode !== 'personal';
  const programando = puedeProgramar && paraCuando.modo !== 'AHORA';
  const adelantoNum = Math.round(Number(adelantoTexto.replace(',', '.') || 0) * 100) / 100;
  const pagaAhora = !personalPide && !programando && (extra ? true : modalidad !== 'local' || cuandoPaga === 'ahora');
  // Propina (monto libre, aparte de la venta): solo si el canal la tiene encendida y el cliente paga ahora
  const propinaApagada = !(canalActual === 'CAJA' ? cfgPropina.caja : cfgPropina.mozo) || !!extra || personalPide || programando;
  const propinaLimpia = propinaTexto.trim().replace(',', '.');
  const propinaFormatoOk = propinaLimpia === '' || /^\d+(\.\d{1,2})?$/.test(propinaLimpia);
  const propinaMostrada = !propinaApagada && pagaAhora;
  const propinaNum = propinaMostrada && propinaFormatoOk && propinaLimpia !== '' ? Number(propinaLimpia) : 0;
  const propinaCobrable = propinaNum > 0 && propinaNum <= cfgPropina.tope ? Math.round(propinaNum * 100) / 100 : 0;
  const errorPropina =
    propinaMostrada && propinaLimpia !== '' && (!propinaFormatoOk || propinaNum > cfgPropina.tope)
      ? `La propina debe ser un monto entre S/ 0 y S/ ${cfgPropina.tope.toFixed(2)}, con hasta 2 decimales`
      : null;
  // Lo que entrega el cliente: venta + propina (el comprobante y los puntos usan solo la venta)
  const aPagar = Math.round((total + propinaCobrable) * 100) / 100;

  // Nada que cobrar: todo es cortesía (o cupón/puntos lo cubren) y sin propina. El pedido nace pagado en el servidor:
  // no lleva plan, ni «con cuánto paga», ni cobro aparte. Un pedido vacío sigue pidiendo productos.
  const sinProductos = lineas.length === 0 && cargos.length === 0;
  const nadaQueCobrar = !sinProductos && aPagar <= 0;
  // Plan de pago: se valida contra lo que paga el cliente (venta + propina), hasta 3 métodos
  const errorPlanAhora =
    sinProductos
      ? 'Agrega productos al pedido'
      : nadaQueCobrar
        ? null
        : filasPlan.length > MAX_METODOS_PAGO
        ? `Máximo ${MAX_METODOS_PAGO} métodos de pago`
        : errorPlan(aPagar, filasPlan);
  const planAhora = nadaQueCobrar ? [] : aPlan(filasPlan);
  const montoEfectivoAhora = montoEfectivoPlan(planAhora);
  const metodoPrincipalAhora: MedioPagoMozo = planAhora.length
    ? medioPrincipalPlan(planAhora)
    : 'EFECTIVO';
  // «Con cuánto paga» solo cuenta sobre la parte en efectivo (vuelto)
  const pagaConValido = (): number | undefined => {
    const n = Number(cliPagaCon);
    return montoEfectivoAhora > 0 && cliPagaCon !== '' && !isNaN(n) && n >= montoEfectivoAhora ? n : undefined;
  };

  // Aplicar cupón
  const handleAplicarCupon = async () => {
    const cod = cuponInput.trim().toUpperCase();
    if (!cod) {
      setCuponError('Escribe el código del cupón.');
      return;
    }
    const aValidar = lineas.filter((l) => !l.cortesia);
    if (aValidar.length === 0) {
      setCuponError('Agrega productos al pedido antes de aplicar el cupón.');
      return;
    }
    setCuponError(null);
    try {
      // Mismo cálculo que al crear el pedido (canal CAJA o MOZO); no canjea nada: el cupón se gasta al registrar
      const res = await api.post<{ valido: boolean; descuento: number; envioGratis: boolean; mensaje: string }>('/admin/cupones/validar', {
        codigo: cod,
        canal: pasoInicial === 'modal' ? 'CAJA' : 'MOZO',
        lineas: aValidar.map((l) => ({
          productoId: String(l.productoId),
          cantidad: l.cantidad,
          subtotal: l.precioTotal,
          precioUnitario: l.precioUnitario,
        })),
      });
      setCuponAplicado({ codigo: cod, descuento: Number(res.descuento) || 0, envioGratis: !!res.envioGratis });
    } catch (err: any) {
      setCuponAplicado(null);
      setCuponError(
        err?.statusCode === 403
          ? 'No tienes permiso para aplicar cupones.'
          : err?.message || 'No se pudo validar el cupón. Revisa la conexión e inténtalo de nuevo.',
      );
    }
  };

  // Si el pedido cambia, el descuento del cupón ya no vale: hay que aplicarlo otra vez
  const firmaPedido = lineas.map((l) => `${l.productoId}:${l.cantidad}:${l.precioTotal}:${l.cortesia ? 1 : 0}`).join('|');
  const firmaCupon = useRef(firmaPedido);
  useEffect(() => {
    if (firmaCupon.current === firmaPedido) return;
    firmaCupon.current = firmaPedido;
    if (cuponAplicado) {
      setCuponAplicado(null);
      setCuponError('El pedido cambió: vuelve a aplicar el cupón.');
    }
  }, [firmaPedido, cuponAplicado]);

  // Mesa: el nombre es obligatorio (boleta, etiqueta y lista). Con cuenta sale de la cuenta; con personal,
  // del colaborador; sin cuenta se escribe. El celular es obligatorio sin cuenta (con cuenta sale de ella; el
  // personal usa la ficha del trabajador y aquí es opcional).
  const nombreMesaDeCuenta = pideMode === 'cliente' && clienteEncontrado ? clienteEncontrado.nombre : null;
  const nombreMesaDeStaff = pideMode === 'personal' && staffElegido ? staffElegido.nombre : null;
  const nombreMesaFijo = nombreMesaDeCuenta ?? nombreMesaDeStaff;
  const nombreMesa = (nombreMesaFijo ?? cliNombre).trim();
  const errorNombreMesa =
    pideMode === 'cliente'
      ? clienteEncontrado
        ? null
        : 'Busca y elige la cuenta del cliente'
      : nombreMesa.length >= 2
        ? null
        : 'Escribe el nombre del cliente (mínimo 2 letras)';
  const telefonoMesa = cliTelefono.replace(/\D/g, '');
  const celularReal = /^9\d{8}$/.test(telefonoMesa) && telefonoMesa !== '999999999';
  // El celular es opcional en mesa (sin él no suma puntos); si se escribe, debe ser real
  const telefonoMesaValido = telefonoMesa === '' || celularReal;
  // En la lista de espera el celular es obligatorio siempre (con cuenta sale de ella)
  const telefonoEspera = (pideMode === 'cliente' ? (clienteEncontrado?.telefono ?? '') : telefonoMesa).replace(/\D/g, '');
  const telefonoEsperaValido = /^9\d{8}$/.test(telefonoEspera) && telefonoEspera !== '999999999';
  const mensajeTelefonoMesa =
    'El teléfono debe tener 9 dígitos, empezar con 9 y ser un número real';

  // Todo lo que bloquea «Enviar» en el paso de productos, en orden de revisión. El botón no se deshabilita:
  // al tocarlo se muestra el primer mensaje y el foco va a su campo (intentarEnviar).
  type ErrorEnvio = { campo: 'productos' | 'mesa' | 'personal' | 'nombre' | 'telefono' | 'plan' | 'pagaCon' | 'comprobante' | 'propina' | 'personas' | 'paraCuando' | 'adelanto' | 'calculando'; mensaje: string; foco: string[]; paso?: 'pago' };
  const errorComprobanteCaja = errorValorComprobante(valorComp);
  // «Con cuánto paga» es obligatorio con efectivo, salvo mesa (se pide al cobrar en la precuenta) y pedido del personal
  // En la mesa solo se exime con «Pagar al final»: con «Pagar ahora» el efectivo se registra y hace falta el billete
  const pagaConExento = (extra ? extra.modalidad === 'MESA' : modalidad === 'local' && cuandoPaga !== 'ahora') || pideMode === 'personal' || programando;
  // Pedido del personal: su propio bloque de pago reemplaza al genérico (plan, medios, con cuánto paga)
  const errorPagaConPers = personalPide ? errorPagaConPersonal(pagoPersonal, medioPersonal, total, cliPagaCon) : null;
  const errorPagaCon =
    !pagaConExento && montoEfectivoAhora > 0 && pagaConValido() === undefined
      ? `Indica con cuánto paga: debe ser S/ ${montoEfectivoAhora.toFixed(2)} o más`
      : null;
  const erroresEnvio: ErrorEnvio[] = [];
  // Un «Servicio o producto» libre (torta por encargo, etc.) cuenta como producto: se puede enviar solo con eso
  if (lineas.length === 0 && cargos.length === 0)
    erroresEnvio.push({ campo: 'productos', mensaje: 'Agrega al menos un producto o un «Servicio o producto» para enviarlo.', foco: [] });
  if (pideMode === 'personal' && !staffElegido)
    erroresEnvio.push({ campo: 'personal', mensaje: 'Elige al trabajador al que se le carga el pedido.', foco: [] });
  if (modalidad === 'local' && !extra && !enEspera && mesasSeleccionadas.length === 0)
    erroresEnvio.push({ campo: 'mesa', mensaje: 'Elige una mesa para enviarlo.', foco: [] });
  if (modalidad === 'local' && !extra && errorNombreMesa)
    erroresEnvio.push({ campo: 'nombre', mensaje: errorNombreMesa, foco: ['#np-nombre-mesa'] });
  if (modalidad === 'local' && !extra && enEspera && !telefonoEsperaValido)
    erroresEnvio.push({
      campo: 'telefono',
      mensaje: 'La lista de espera necesita el celular del cliente: 9 dígitos que empiecen con 9',
      foco: ['#np-telefono-mesa'],
    });
  if (modalidad === 'local' && !extra && !enEspera && pideMode !== 'cliente' && !telefonoMesaValido)
    erroresEnvio.push({
      campo: 'telefono',
      mensaje: mensajeTelefonoMesa,
      foco: ['#np-telefono-mesa'],
    });
  if (programando && modalidad === 'local' && !personasNum)
    erroresEnvio.push({ campo: 'personas', mensaje: 'Indica cuántas personas vienen para reservar la mesa.', foco: [] });
  if (programando && modalidad === 'local' && enEspera)
    erroresEnvio.push({ campo: 'mesa', mensaje: 'Un pedido programado reserva una mesa: elige la mesa en lugar de lista de espera.', foco: [] });
  if (programando) {
    const errFecha = errorParaCuando(paraCuando);
    if (errFecha) erroresEnvio.push({ campo: 'paraCuando', mensaje: errFecha, foco: [], paso: 'pago' });
    if (adelantoNum < 0 || (adelantoTexto.trim() !== '' && !(adelantoNum > 0)) || adelantoNum >= total)
      erroresEnvio.push({ campo: 'adelanto', mensaje: 'El adelanto debe ser mayor a 0 y menor al total del pedido.', foco: [], paso: 'pago' });
  }
  if (errorPlanAhora && pagaAhora)
    erroresEnvio.push({ campo: 'plan', mensaje: errorPlanAhora, foco: ['#np-plan-pago input', '#np-plan-pago button'], paso: 'pago' });
  if (errorPagaCon && pagaAhora) erroresEnvio.push({ campo: 'pagaCon', mensaje: errorPagaCon, foco: ['#plan-paga-con'], paso: 'pago' });
  if (errorPropina) erroresEnvio.push({ campo: 'propina', mensaje: errorPropina, foco: ['#np-propina'], paso: 'pago' });
  if (errorPagaConPers) erroresEnvio.push({ campo: 'pagaCon', mensaje: errorPagaConPers, foco: ['#personal-paga-con'], paso: 'pago' });
  if (errorComprobanteCaja)
    erroresEnvio.push({
      paso: 'pago',
      campo: 'comprobante',
      mensaje: errorComprobanteCaja.mensaje,
      foco: [errorComprobanteCaja.campo === 'razon' ? '#np-comp-razon' : errorComprobanteCaja.campo === 'tipo' ? '#np-comp-tipo' : '#np-comp-doc'],
    });
  if (calculandoDescuento) erroresEnvio.push({ campo: 'calculando', mensaje: 'Calculando descuentos…', foco: [], paso: 'pago' });
  // Paso 1: «Continuar» solo se habilita con productos y datos del cliente válidos; debajo se dice qué falta
  const erroresPedido = erroresEnvio.filter((e) => e.paso !== 'pago');
  const motivoNoContinuar = erroresPedido[0]?.mensaje ?? '';
  // Paso 2: «Enviar a cocina» se habilita con el pago y el comprobante en orden
  const erroresPago = erroresEnvio.filter((e) => e.paso === 'pago');
  const motivoNoEnviar = erroresPago[0]?.mensaje ?? motivoNoContinuar;

  const enfocarCampo = (selectores: string[]) => {
    for (const selector of selectores) {
      const el = document.querySelector<HTMLElement>(selector);
      if (el) {
        el.scrollIntoView?.({ block: 'center' });
        el.focus();
        return;
      }
    }
  };
  const intentarContinuar = () => {
    if (erroresPedido[0]) {
      setIntentoEnvio(true);
      enfocarCampo(erroresPedido[0].foco);
      return;
    }
    setIntentoEnvio(false);
    setFase('pago');
  };
  const intentarEnviar = () => {
    const primero = erroresEnvio[0];
    if (primero) {
      setIntentoEnvio(true);
      if (primero.paso !== 'pago') setFase('pedido');
      setTimeout(() => enfocarCampo(primero.foco), 0);
      return;
    }
    // Personas de más frente a los asientos: se avisa y el local lo confirma (el servidor lo exige igual)
    if (!extra && modalidad === 'local' && asientosFaltan > 0 && !capacidadAceptada) {
      setAvisoCapacidad(true);
      return;
    }
    setConfirmarEnviar(true);
  };
  const intentarContinuarCli = () => {
    if (errorDatosCli) {
      setIntentoCli(true);
      enfocarCampo(errorDatosCli.foco);
      return;
    }
    setPaso('items');
  };

  // «Pagar ahora»: registra el pago del pedido recién creado, a nombre de quien lo hace.
  // Caja cobra directo (cobro normal: arqueo, comprobante y propina por renglón). El mozo no cierra el cobro: deja
  // «Pagado por mozo · por verificar» (cobro por mozo) y Caja lo verifica o lo rechaza después.
  const registrarPagoAhora = async (pedidoId: string, plan: PlanPagoItem[], recibido: number | undefined, sinCaptura: boolean) => {
    const efectivo = montoEfectivoPlan(plan);
    if (canalActual === 'CAJA') {
      await pedidosApi.cobrar({
        pedidoId,
        pagos: plan.map((f) => ({
          medio: f.medio,
          monto: f.monto,
          ...(f.medio === 'EFECTIVO' && efectivo > 0 && recibido !== undefined ? { recibido } : {}),
        })),
        ...(sinCaptura ? { confirmaSinCaptura: true } : {}),
      });
    } else {
      await vouchersApi.enviarACaja(pedidoId, medioPrincipalPlan(plan), plan, {
        ...(efectivo > 0 && recibido !== undefined ? { recibido } : {}),
        ...(sinCaptura ? { confirmaSinCaptura: true } : {}),
      });
    }
  };

  // Enviar pedido a cocina o registrar pedido (Para llevar / Delivery)
  const handleEnviarPedido = async () => {
    if (enviando) return; // anti doble envío
    setErrorExtra(null);
    if ((lineas.length === 0 && cargos.length === 0) || (!extra && modalidad === 'local' && !enEspera && mesasSeleccionadas.length === 0)) {
      setErrorEnvio('Debe seleccionar al menos un producto o un «Servicio o producto».');
      setConfirmarEnviar(false);
      return;
    }

    setEnviando(true);
    setErrorEnvio(null);

    try {
      const payloadLineas = lineas.flatMap((lin) => {
        const opcionesIds = (lin.opciones || []).map((o) => o.id);
        const personas = lin.unidades?.map((u) => u.persona || '').filter(Boolean);
        return repartirParaLlevar({
          productoId: lin.productoId,
          tamanoId: lin.tamanoId,
          cantidad: lin.cantidad,
          opciones: opcionesIds,
          nota: lin.nota,
          ofertaId: lin.ofertaId,
          comboElecciones: lin.comboElecciones,
          personas: personas && personas.length > 0 ? personas : lin.personas,
          ...(lin.sabores ? { sabores: lin.sabores.map((x) => ({ saborId: x.saborId, cantidad: x.cantidad })) } : {}),
          ...(lin.cortesia ? { cortesia: { motivo: lin.cortesia.motivo, nota: lin.cortesia.nota } } : {}),
        }, llevarAEnviar(lin, modalidad));
      });

      // «Servicio o producto» libre: el texto acompaña al producto elegido (posición en `lineas`); sin producto, va suelto
      const cargosLibres = cargos.map((c) => {
        const idx = c.paraId ? lineas.findIndex((l) => l.id === c.paraId) : -1;
        return { descripcion: c.descripcion, monto: c.monto, ...(idx >= 0 ? { paraLineaIndex: idx } : {}) };
      });
      const conCargos = cargosLibres.length > 0 ? { cargosLibres } : {};
      // Una clave por intento: un reintento del mismo contenido (corte de red) la reutiliza y no duplica el pedido
      const idempotencyKey = claveIdempotenciaPedido(claveEnvioRef, JSON.stringify([payloadLineas, cargosLibres, modalidad, mesasSeleccionadas, extra?.id ?? null, total, cuponAplicado?.codigo ?? null, pagaAhora ? planAhora : null]));

      // desde Pedidos y caja el canal es CAJA; el mozo desde el salón sigue siendo MOZO
      const canalEnvio: 'MOZO' | 'CAJA' = canalActual;
      let res: any;

      if (extra) {
        // Solo productos, pago y comprobante propios: el servidor hereda cliente, modalidad, mesa o dirección y pone el envío en 0
        res = await pedidosApi.crearExtra(
          extra.id,
          {
            lineas: payloadLineas,
            ...conCargos,
            nota: notaGeneral.trim() || undefined,
            comprobante: aComprobanteAlta(valorComp),
            pago: { metodo: metodoPrincipalAhora, pagaCon: pagaConValido(), plan: planAhora },
          },
          idempotencyKey,
        );
      } else if (modalidad === 'local' && !programando) {
        res = await salonApi.abrirPedidoMesa(
          {
            mesas: enEspera ? [] : mesasSeleccionadas,
            ...(enEspera ? { enEsperaMesa: true } : {}),
            lineas: payloadLineas,
            ...conCargos,
            nota: notaGeneral.trim() || undefined,
            reservaId: reservaIdPreseleccionada,
            cuponCodigo: cuponAplicado?.codigo,
            ...(puntosCanje > 0 ? { puntosCanje } : {}),
            ...(!extra && !programando && cuponDarId ? { cuponDarId } : {}),
            canal: canalEnvio,
            // Personas (opcional): el servidor valida los asientos; confirmarCapacidad la deja pasar si el local lo aceptó
            personas: personasNum,
            ...(capacidadAceptada ? { confirmarCapacidad: true } : {}),
            esPersonal: pideMode === 'personal',
            ...(personalPide
              ? { pagoPersonal: { modo: pagoPersonal === 'ahora' ? 'AHORA' : 'CREDITO', ...(pagoPersonal === 'ahora' ? { medio: medioPersonal, pagaCon: medioPersonal === 'EFECTIVO' ? Math.round(Number(cliPagaCon) * 100) / 100 : undefined } : {}) } }
              : {}),
            colaboradorPartyId: staffElegido?.partyId,
            clientePartyId: clientePideId,
            comprobante: aComprobanteAlta(valorComp),
            // «Pagar al final»: sin plan, se cobra al cerrar la cuenta. «Pagar ahora»: plan que suma venta + propina
            pago: pagaAhora
              ? { metodo: metodoPrincipalAhora, pagaCon: pagaConValido(), plan: planAhora }
              : { metodo: 'EFECTIVO' as const },
            ...(propinaCobrable > 0 ? { propina: propinaCobrable } : {}),
            // Con cuenta el nombre y el teléfono salen de la cuenta; sin cuenta va el nombre que escribe el mozo
            cliente: enEspera
              ? { nombre: nombreMesa, telefono: telefonoEspera }
              : pideMode === 'cliente'
                ? undefined
                : {
                    nombre: nombreMesa,
                    telefono: telefonoMesaValido && telefonoMesa ? telefonoMesa : undefined,
                  },
          },
          idempotencyKey,
        );
        // El pedido ya salió: el borrador que se retomó deja de existir
        if (borradorOrigen) void Promise.resolve().then(() => salonApi.eliminarBorradorMesa(borradorOrigen)).catch(() => undefined);
      } else {
        const telDigitos = cliTelefono.replace(/\D/g, '');
        // Sin celular real no se manda nada (el personal usa la ficha del trabajador); nunca el relleno 999999999
        const telefonoFinal = /^9\d{8}$/.test(telDigitos) && telDigitos !== '999999999' ? telDigitos : undefined;
        res = await pedidosApi.crearPedidoAdmin(
          {
            // Comer en local programado: va como pedido de mesa sin mesa asignada (como reserva); la mesa se da el día pactado
            modalidad: modalidad === 'delivery' ? 'DELIVERY' : modalidad === 'local' ? 'MESA' : 'RECOGER',
            cliente: {
              nombre:
                (modalidad === 'local' ? nombreMesa : cliNombre.trim()) ||
                (staffElegido ? `${staffElegido.nombre} (personal)` : 'Cliente'),
              telefono: modalidad === 'local' ? (telefonoMesaValido && telefonoMesa ? telefonoMesa : telefonoFinal) : telefonoFinal,
            },
            lineas: payloadLineas,
            ...conCargos,
            // El pedido del personal paga con su propio bloque (pagoPersonal): no usa el plan, y un plan vacío lo rechaza el servidor
            pago: programando
              ? { metodo: 'EFECTIVO' as const }
              : {
                  metodo: metodoPrincipalAhora,
                  pagaCon: pagaConValido(),
                  ...(planAhora.length > 0 ? { plan: planAhora } : {}),
                },
            ...(programando
              ? {
                  programadoPara: programadoParaIso(paraCuando) ?? undefined,
                  ...(modalidad === 'local' ? { reserva: { mesas: mesasSeleccionadas, personas: personasNum as number, ...(capacidadAceptada ? { confirmarCapacidad: true } : {}) } } : {}),
                  ...(adelantoNum > 0 ? { adelanto: { medio: medioAdelanto, monto: adelantoNum } } : {}),
                }
              : {}),
            ...(propinaCobrable > 0 ? { propina: propinaCobrable } : {}),
            entrega:
              modalidad === 'delivery'
                ? {
                    direccion: cliDireccion.trim() || 'Dirección en mapa',
                    referencia: cliReferencia.trim() || undefined,
                    lat: cliPuntoMapa?.lat,
                    lng: cliPuntoMapa?.lng,
                    origen: cliPuntoMapa ? 'MAPA' : 'ESCRITA',
                  }
                : undefined,
            nota: notaGeneral.trim() || undefined,
            cuponCodigo: cuponAplicado?.codigo,
            ...(puntosCanje > 0 ? { puntosCanje } : {}),
            ...(!extra && !programando && cuponDarId ? { cuponDarId } : {}),
            esPersonal: pideMode === 'personal',
            ...(personalPide
              ? { pagoPersonal: { modo: pagoPersonal === 'ahora' ? 'AHORA' : 'CREDITO', ...(pagoPersonal === 'ahora' ? { medio: medioPersonal, pagaCon: medioPersonal === 'EFECTIVO' ? Math.round(Number(cliPagaCon) * 100) / 100 : undefined } : {}) } }
              : {}),
            colaboradorPartyId: staffElegido?.partyId,
            canal: canalEnvio,
            comprobante: aComprobanteAlta(valorComp),
            // Solo con cuenta: el pedido suma puntos y guarda la dirección en su libreta
            clienteTelefono: cuenta ? telCli : undefined,
            clientePartyId: clientePideId,
          },
          idempotencyKey,
        );
      }

      claveEnvioRef.current = null; // pedido creado: el siguiente es otro intento
      setConfirmarEnviar(false);
      const avisoCuponNuevo = res?.cuponNoDado ? `El pedido se creó, pero el cupón no se pudo dar: ${res.cuponNoDado.motivo}` : null;
      setAvisoCupon(avisoCuponNuevo);
      setCuponDarId(null);
      const pedidoNuevo = res?.id != null ? { id: String(res.id), codigo: String(res.codigo ?? '') } : null;
      const planPago: PlanPagoItem[] = pagaAhora ? planAhora : [];
      const digitales = digitalesDelPlan(planPago);
      // «Pagar ahora» en la mesa: el pedido ya salió a cocina; aquí se deja pagado (Caja) o «pagado por mozo, por verificar» (mozo)
      const cobrarAhora = !extra && !programando && modalidad === 'local' && cuandoPaga === 'ahora' && !personalPide && !nadaQueCobrar && pedidoNuevo !== null;
      if (cobrarAhora && pedidoNuevo) {
        const abrirCapturas = (errorInicial?: string) =>
          setCapturasPago({ pedido: pedidoNuevo, plan: planPago, res, registrar: true, pagaCon: pagaConValido(), errorInicial });
        if (digitales.length > 0) {
          abrirCapturas();
          return;
        }
        try {
          await registrarPagoAhora(pedidoNuevo.id, planPago, pagaConValido(), false);
        } catch (e: any) {
          abrirCapturas(e?.message || 'No se pudo registrar el pago. El pedido ya está en cocina.');
          return;
        }
      } else if (pedidoNuevo && digitales.length >= 2) {
        // Varios medios digitales: una captura por cada uno
        setCapturasPago({ pedido: pedidoNuevo, plan: planPago, res, registrar: false });
        return;
      } else {
        // Un solo medio digital: el voucher es opcional; «Subir después» lo deja pendiente en Mis pedidos
        const medioDigital = medioDigitalDelPlan(planPago);
        if (medioDigital && pedidoNuevo) {
          setPedidoVoucher({
            pedido: {
              id: pedidoNuevo.id,
              codigo: pedidoNuevo.codigo,
              pagoMetodo: medioDigital,
              montoDigital: montoDigitalPlan(planPago),
            },
            res,
          });
          return;
        }
      }
      alExitoPedido?.(res);
      await alRefrescarMesas?.();
      if (!avisoCuponNuevo) alCerrar();
    } catch (err: any) {
      if (extra) {
        // Extra: la ventana sigue abierta con el error y «Reintentar»; el carrito no se toca
        setErrorExtra(err?.message || 'No se pudo agregar el extra.');
        return;
      }
      setConfirmarEnviar(false);
      if (err?.codigo === 'COMBO_PARTE_NO_DISPONIBLE') {
        // El pedido no se pierde: se actualizan los combos para elegir otro reemplazo
        setFase('pedido');
        setErrorEnvio(`${err.message} El pedido sigue igual: quita el combo y vuelve a agregarlo para elegir otro reemplazo.`);
        try {
          setOfertasCombo(await cargarCombosConMotivo());
        } catch {
          /* se mantiene la lista anterior */
        }
      } else if (err?.codigo === 'STOCK_INSUFICIENTE' || err?.codigo === 'SABOR_AGOTADO') {
        // Sin cerrar el modal: se vuelve a los productos para bajar la cantidad o cambiar el producto
        const sabor = leerSaborRechazado(err);
        if (sabor) {
          const linea = lineas.find((l) => String(l.productoId) === sabor.productoId);
          setErrorEnvio(mensajeSaborRechazado(sabor, linea?.nombre));
        } else {
          const datos = leerStockInsuficiente(err);
          const linea = lineas.find((l) => String(l.productoId) === datos?.productoId);
          setErrorEnvio(datos ? mensajeStockInsuficiente(datos, linea?.nombre) : 'No hay stock suficiente para este pedido.');
        }
        setFase('pedido');
        setPaso('items');
      } else if (err?.codigo === 'MESA_OCUPADA') {
        setErrorEnvio(
          err.message ||
            'La mesa ya está ocupada por otro pedido. Se actualizó el estado de las mesas.',
        );
        await alRefrescarMesas?.();
        setMesasSeleccionadas([]);
        setFase('pedido');
        setPaso('plan');
      } else {
        setErrorEnvio(err?.message || 'Error al registrar el pedido.');
      }
    } finally {
      setEnviando(false);
    }
  };

  // Editar pedido: lo que falta para poder guardar, en español simple (null = se puede guardar)
  const telEdicion = cliTelefono.replace(/\D/g, '');
  const errorGuardarEdicion = !edicion
    ? null
    : lineas.length === 0
      ? 'El pedido debe tener al menos un producto.'
      : cliNombre.trim().length < 2
        ? 'Escribe el nombre del cliente (mínimo 2 letras).'
        : telEdicion !== '' && !/^9\d{8}$/.test(telEdicion)
          ? 'El celular debe tener 9 números y empezar con 9.'
          : modalidad === 'delivery' && cliDireccion.trim().length < 5 && cliPuntoMapa === null
            ? 'Escribe la dirección o marca el punto en el mapa.'
            : null;

  // Editar pedido: vuelve a leer el pedido. Con «reemplazarTodo» recarga también líneas y datos; si no, solo la versión.
  const recargarEdicion = async (reemplazarTodo: boolean) => {
    if (!edicion) return;
    try {
      const d = await pedidosApi.obtenerParaEditar(edicion.datos.id);
      setVersionEdicion(d.version);
      if (reemplazarTodo) {
        setLineas(d.lineas.map(aLineaMesa));
        setCliNombre(d.cliente.nombre ?? '');
        setCliTelefono(d.cliente.telefono ?? '');
        setCliDireccion(d.entrega.direccion ?? '');
        setCliReferencia(d.entrega.referencia ?? '');
        setCliPuntoMapa(d.entrega.lat != null && d.entrega.lng != null ? { lat: d.entrega.lat, lng: d.entrega.lng } : null);
        setModalidad(d.modalidad === 'DELIVERY' ? 'delivery' : d.modalidad === 'RECOGER' ? 'llevar' : 'local');
      }
      setConflictoEdicion(false);
      setErrorEnvio(null);
    } catch (err: any) {
      setErrorEnvio(err?.message || 'No se pudo volver a leer el pedido.');
    }
  };

  const handleGuardarEdicion = async () => {
    if (!edicion) return;
    setEnviando(true);
    setErrorEnvio(null);
    guardandoEdicion.current = true;
    try {
      const payloadLineas = lineas.flatMap((lin) => {
        const personas = lin.unidades?.map((u) => u.persona || '').filter(Boolean);
        return repartirParaLlevar({
          lineaId: lin.lineaId,
          productoId: lin.productoId,
          tamanoId: lin.tamanoId,
          cantidad: lin.cantidad,
          opciones: (lin.opciones || []).map((o) => o.id),
          nota: lin.nota ?? '',
          ofertaId: lin.ofertaId,
          comboElecciones: lin.comboElecciones,
          personas: personas && personas.length > 0 ? personas : lin.personas,
          ...(lin.sabores ? { sabores: lin.sabores.map((x) => ({ saborId: x.saborId, cantidad: x.cantidad })) } : {}),
        }, llevarAEnviar(lin, modalidad)).map((p, k) => (k === 0 ? p : { ...p, lineaId: undefined }));
      });
      const ent = edicion.datos.entrega;
      const mismoPunto = cliPuntoMapa !== null && cliPuntoMapa.lat === ent.lat && cliPuntoMapa.lng === ent.lng;
      const res = await pedidosApi.guardarEdicion(edicion.datos.id, {
        version: versionEdicion,
        lineas: payloadLineas,
        cliente: { nombre: cliNombre.trim(), telefono: /^9\d{8}$/.test(telEdicion) ? telEdicion : undefined },
        modalidad: modalidad === 'local' ? 'MESA' : modalidad === 'delivery' ? 'DELIVERY' : 'RECOGER',
        entrega:
          modalidad === 'delivery'
            ? {
                direccion: cliDireccion.trim() || undefined,
                referencia: cliReferencia.trim() || undefined,
                lat: cliPuntoMapa?.lat,
                lng: cliPuntoMapa?.lng,
                origen: cliPuntoMapa ? (mismoPunto ? ((ent.origen as any) ?? 'MAPA') : 'MAPA') : 'ESCRITA',
              }
            : undefined,
      });
      setConfirmarGuardar(false);
      alExitoPedido?.(res);
      await alRefrescarMesas?.();
      alCerrar();
    } catch (err: any) {
      setConfirmarGuardar(false);
      if (err?.codigo === 'PEDIDO_MODIFICADO') {
        setConflictoEdicion(true);
        setErrorEnvio(null);
      } else if (err?.codigo === 'STOCK_INSUFICIENTE' || err?.codigo === 'SABOR_AGOTADO') {
        const sabor = leerSaborRechazado(err);
        const datos = sabor ? null : leerStockInsuficiente(err);
        const linea = lineas.find((l) => String(l.productoId) === (sabor?.productoId ?? datos?.productoId));
        setErrorEnvio(sabor ? mensajeSaborRechazado(sabor, linea?.nombre) : datos ? mensajeStockInsuficiente(datos, linea?.nombre) : 'No hay stock suficiente para este cambio.');
      } else {
        setErrorEnvio(err?.message || 'No se pudo guardar el pedido.');
      }
    } finally {
      guardandoEdicion.current = false;
      setEnviando(false);
    }
  };

  // Cierra el flujo de capturas (con el pago registrado o dejado para después)
  const terminarCapturas = async () => {
    const res = capturasPago?.res;
    setCapturasPago(null);
    alExitoPedido?.(res);
    await alRefrescarMesas?.();
    if (!avisoCupon) alCerrar();
  };

  // Cierra el flujo de un pedido digital (con voucher subido o dejado para después)
  const terminarPedidoDigital = async () => {
    const res = pedidoVoucher?.res;
    setPedidoVoucher(null);
    alExitoPedido?.(res);
    await alRefrescarMesas?.();
    alCerrar();
  };

  // Productos filtrados para la carta (la búsqueda se difiere para no trabar el teclado)
  const busquedaDif = useDeferredValue(busqueda);
  const productosFiltrados = useMemo(() => {
    let prods: ProductoCarta[] = [];
    if (categoriaActivaId === 'todas') {
      prods = categorias.flatMap((c) => c.productos || []);
    } else if (categoriaActivaId === 'ofertas') {
      // «Ofertas»: los productos que tienen un combo o promo vigente
      prods = categorias.flatMap((c) => c.productos || []).filter((p) => comboDeProducto(ofertasCombo, p.id));
    } else {
      const cat = categorias.find((c) => c.id === categoriaActivaId);
      prods = cat?.productos || [];
    }

    if (busquedaDif.trim()) {
      const q = busquedaDif.toLowerCase().trim();
      prods = prods.filter(
        (p) =>
          p.nombre.toLowerCase().includes(q) ||
          p.descripcion?.toLowerCase().includes(q),
      );
    }
    if (soloDisponibles) prods = prods.filter((p) => infoStockDe(p).quedan !== 0);
    return prods;
  }, [categorias, categoriaActivaId, busquedaDif, ofertasCombo, soloDisponibles]);

  // Cuántas ofertas hay para la categoría «Ofertas» (combos con producto + promos de regalo para Caja)
  const totalOfertasCarta = useMemo(
    () =>
      categorias.flatMap((c) => c.productos || []).filter((p) => comboDeProducto(ofertasCombo, p.id)).length,
    [categorias, ofertasCombo],
  );

  // Título del modal según paso
  const tituloPaso = useMemo(() => {
    if (paso === 'modal') return '¿Qué vas a hacer?';
    if (paso === 'staff') return 'Pedido del personal';
    if (paso === 'floor') return 'Elige el piso';
    if (paso === 'plan') {
      return (
        'Elige la mesa' +
        (pisosActivos.length > 1 ? ` · ${pisoActual?.nombre || 'Piso 1'}` : '')
      );
    }
    if (paso === 'cli') {
      return modalidad === 'delivery'
        ? 'Delivery: datos del cliente'
        : 'Para llevar: datos del cliente';
    }
    if (paso === 'items') {
      return modalidad === 'local'
        ? `Comer aquí · ${textoMesas}${pisosActivos.length > 1 ? ` · ${pisoActual?.nombre || 'Piso 1'}` : ''}`
        : `${modalidad === 'delivery' ? 'Delivery' : 'Para llevar'} · ${cliNombre || 'Cliente'}`;
    }
    return '';
  }, [paso, modalidad, pisosActivos, pisoActual, textoMesas, cliNombre]);

  // Botón final del paso 2: «Enviar a cocina · S/ total» (+ propina si hay)
  const etiquetaEnviar = `${extra ? 'Registrar extra' : programando ? 'Programar pedido' : 'Enviar a cocina'} · ${calculandoDescuento ? 'Calculando descuentos…' : `S/ ${total.toFixed(2)}`}${
    propinaCobrable > 0 ? ` + propina S/ ${propinaCobrable.toFixed(2)}` : ''
  }${personalPide ? ` · ${textoPagoPersonal(pagoPersonal, medioPersonal)}` : ''}`;

  if (!abierto) return null;

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTituloDialogo}
        onKeyDown={(e) => {
          // Escape cierra; un diálogo anidado (confirmación, ventana del producto) cierra solo lo suyo
          if (e.key === 'Escape' && (e.target as HTMLElement).closest('[role="dialog"]') === e.currentTarget) {
            e.stopPropagation();
            pedirCerrar();
          }
        }}
        className="salon-overlay salon-pantalla"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 60,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* Fondo oscurecido */}
        <div
          onClick={pedirCerrar}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            zIndex: 50,
            background: 'rgba(11, 44, 62, 0.55)',
          }}
        />

        {/* Contenedor Modal */}
        <div
          className="salon-panel np-panel"
          style={{
            position: 'relative',
            zIndex: 60,
            width: 'min(1360px, calc(100% - 24px))',
            background: 'var(--cp-cream)',
            borderRadius: '20px',
            boxShadow: '0 20px 50px rgba(11, 44, 62, 0.4)',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          {/* Barra superior con volver y cerrar */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  if (edicion) {
                    alCerrar();
                  } else if (paso === 'items' && fase === 'pago') {
                    // Atrás desde «Pago»: vuelve al paso 1 sin perder nada de lo escrito
                    setFase('pedido');
                  } else if (paso === 'items') {
                    setPaso(modalidad === 'local' ? 'plan' : 'cli');
                  } else if (paso === 'cli' || paso === 'plan') {
                    if (todasLasMesasIniciales.length > 0) {
                      pedirCerrar();
                    } else {
                      setPaso('modal');
                    }
                  } else if (paso === 'floor') {
                    setPaso('modal');
                  } else {
                    pedirCerrar();
                  }
                }}
                aria-label="Volver"
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '22px',
                  border: '1.5px solid var(--cp-navy)',
                  background: 'transparent',
                  color: 'var(--cp-navy)',
                  fontSize: '18px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                ←
              </button>
              <div
                id={idTituloDialogo}
                style={{
                  fontFamily: 'Montserrat, sans-serif',
                  fontWeight: 800,
                  fontSize: '20px',
                  lineHeight: '26px',
                  color: 'var(--cp-navy)',
                }}
              >
                {edicion ? `Editar pedido ${edicion.datos.codigo}` : extra ? `Agregar extra a ${extra.codigo}` : `Nuevo pedido · ${tituloPaso}`}
              </div>
            </div>

            <button
              type="button"
              onClick={pedirCerrar}
              aria-label="Cerrar"
              style={{
                flex: 'none',
                width: '44px',
                height: '44px',
                borderRadius: '22px',
                border: '1.5px solid var(--cp-navy)',
                background: 'transparent',
                color: 'var(--cp-navy)',
                fontSize: '20px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              ×
            </button>
          </div>

          {edicion && (
            <VigilaEdicionPedido
              pedidoId={edicion.datos.id}
              alOtroEdita={setEditandoPor}
              alOtroGuardo={(version) => {
                if (!guardandoEdicion.current && version > versionEdicion) setConflictoEdicion(true);
              }}
            />
          )}
          {/* Editar pedido: alguien más guardó este pedido; lo escrito aquí se conserva hasta que se elija */}
          {edicion && conflictoEdicion && (
            <div role="alert" style={{ background: '#FDECE8', border: '1.5px solid var(--cp-rust)', borderRadius: 12, padding: '10px 14px', fontSize: 13, color: 'var(--cp-rust)' }}>
              <b>Alguien más cambió este pedido mientras lo editabas.</b> Lo que escribiste sigue aquí. Puedes ver la versión actual (se pierde lo que escribiste) o guardar lo tuyo encima de lo otro.
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <button type="button" className="np-quitar" onClick={() => void recargarEdicion(true)}>Ver la versión actual</button>
                <button type="button" className="np-quitar" onClick={() => void recargarEdicion(false)}>Guardar lo mío de todos modos</button>
              </div>
            </div>
          )}

          {/* Error de envío global si hay */}
          {avisoCupon && (
            <div role="alert" style={{ background: '#FFF6DD', border: '1.5px solid var(--cp-gold, #C9A227)', borderRadius: '12px', padding: '10px 14px', fontSize: '13px', fontWeight: 700 }}>
              {avisoCupon}
              <div style={{ marginTop: 8 }}>
                <button type="button" className="np-quitar" onClick={() => { setAvisoCupon(null); alCerrar(); }}>
                  Entendido
                </button>
              </div>
            </div>
          )}

          {errorEnvio && (
            <div
              role="alert"
              style={{
                background: '#FDECE8',
                border: '1.5px solid var(--cp-rust)',
                borderRadius: '12px',
                padding: '10px 14px',
                fontSize: '13px',
                fontWeight: 700,
                color: 'var(--cp-rust)',
              }}
            >
              {errorEnvio}
            </div>
          )}

          {/* Cuerpo: único que hace scroll; cabecera arriba y pie del pedido siempre visibles */}
          <div className={paso === 'items' ? 'np-cuerpo np-cuerpo--items' : 'np-cuerpo'}>
          {/* ============================================================= */}
          {/* PASO 1: MODALIDAD (¿Qué vas a hacer?)                         */}
          {/* ============================================================= */}
          {paso === 'modal' && (
            <div className="np-eleccion">
              <section className="np-eleccion-grupo" aria-labelledby={`${idEleccion}-cliente`}>
                <h3 id={`${idEleccion}-cliente`} className="np-eleccion-titulo">
                  Para un cliente
                </h3>
                <div className="np-eleccion-grilla">
                  {puedeMesa && (
                    <button
                      type="button"
                      className="np-eleccion-tarjeta"
                      autoFocus
                      onClick={() => {
                        setModalidad('local');
                        setPaso(pisosActivos.length > 1 ? 'floor' : 'plan');
                      }}
                    >
                      <span className="np-eleccion-icono" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="4" y="7" width="16" height="4" rx="1.5" />
                          <path d="M7 11v8M17 11v8M4 19h2M18 19h2" />
                        </svg>
                      </span>
                      <span className="np-eleccion-texto">
                        <span className="np-eleccion-nombre">En el local (mesa)</span>
                        <span className="np-eleccion-desc">Elegir mesa ahora</span>
                      </span>
                      <span className="np-eleccion-flecha" aria-hidden="true">›</span>
                    </button>
                  )}
                  {puedeMesa && (
                    <button
                      type="button"
                      className="np-eleccion-tarjeta"
                      data-testid="np-eleccion-lista-espera"
                      onClick={() => {
                        setModalidad('local');
                        setMesasSeleccionadas([]);
                        setEnEspera(true);
                        setPaso('items');
                      }}
                    >
                      <span className="np-eleccion-icono" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="8" />
                          <path d="M12 8v4l3 2" />
                        </svg>
                      </span>
                      <span className="np-eleccion-texto">
                        <span className="np-eleccion-nombre">Lista de espera</span>
                        <span className="np-eleccion-desc">Sin mesa todavía; se asigna después</span>
                      </span>
                      <span className="np-eleccion-flecha" aria-hidden="true">›</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="np-eleccion-tarjeta"
                    autoFocus={!puedeMesa}
                    onClick={() => {
                      setModalidad('llevar');
                      setPaso('cli');
                    }}
                  >
                    <span className="np-eleccion-icono" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 8h14l-1 12H6L5 8z" />
                        <path d="M9 8V6a3 3 0 0 1 6 0v2" />
                      </svg>
                    </span>
                    <span className="np-eleccion-texto">
                      <span className="np-eleccion-nombre">Para llevar</span>
                      <span className="np-eleccion-desc">Sin mesa: nombre y teléfono</span>
                    </span>
                    <span className="np-eleccion-flecha" aria-hidden="true">›</span>
                  </button>

                  <button
                    type="button"
                    className="np-eleccion-tarjeta"
                    onClick={() => {
                      setModalidad('delivery');
                      setPaso('cli');
                    }}
                  >
                    <span className="np-eleccion-icono" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 21s-6-5.2-6-10a6 6 0 0 1 12 0c0 4.8-6 10-6 10z" />
                        <circle cx="12" cy="11" r="2" />
                      </svg>
                    </span>
                    <span className="np-eleccion-texto">
                      <span className="np-eleccion-nombre">Delivery</span>
                      <span className="np-eleccion-desc">Nombre, teléfono y ubicación</span>
                    </span>
                    <span className="np-eleccion-flecha" aria-hidden="true">›</span>
                  </button>
                </div>
              </section>

              {puedePersonal && (
                <section className="np-eleccion-grupo" aria-labelledby={`${idEleccion}-equipo`}>
                  <h3 id={`${idEleccion}-equipo`} className="np-eleccion-titulo">
                    Para el equipo
                  </h3>
                  <div className="np-eleccion-grilla">
                    <button
                      type="button"
                      className="np-eleccion-tarjeta np-eleccion-tarjeta--equipo"
                      onClick={() => {
                        setPideMode('personal');
                        setPaso('staff');
                      }}
                    >
                      <span className="np-eleccion-icono" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="8" r="4" />
                          <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
                        </svg>
                      </span>
                      <span className="np-eleccion-texto">
                        <span className="np-eleccion-nombre">Pedido del personal</span>
                        <span className="np-eleccion-desc">Elige quién compra; el descuento de personal se aplica al pagar ahora o a crédito</span>
                      </span>
                      <span className="np-eleccion-flecha" aria-hidden="true">›</span>
                    </button>
                  </div>
                </section>
              )}
            </div>
          )}

          {/* ============================================================= */}
          {/* PASO 1B: PEDIDO DEL PERSONAL (elegir trabajador y consumo)    */}
          {/* ============================================================= */}
          {paso === 'staff' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontSize: '13px', color: 'var(--cp-soft)' }}>
                Busca al trabajador por su usuario, nombre o rol. El descuento del personal se aplica al pedido, ya sea que pague ahora o se cargue a su crédito.
              </div>
              <input
                type="search"
                value={busquedaPersonal}
                onChange={(e) => setBusquedaPersonal(e.target.value)}
                placeholder="Buscar por usuario, nombre o rol"
                aria-label="Buscar trabajador"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  minHeight: '46px',
                  borderRadius: '12px',
                  border: '1.5px solid var(--cp-line)',
                  background: 'var(--cp-white)',
                  padding: '0 14px',
                  fontSize: '14px',
                }}
              />
              {avisoErrorPersonal}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  maxHeight: '280px',
                  overflowY: 'auto',
                }}
              >
                {listaPersonal
                  .filter((u) => {
                    const q = busquedaPersonal.toLowerCase().trim();
                    if (!q) return true;
                    return (
                      u.nombre.toLowerCase().includes(q) ||
                      String((u as any).dni || '').toLowerCase().includes(q) ||
                      (u.rol || '').toLowerCase().includes(q)
                    );
                  })
                  .map((u) => {
                    const elegido = String(staffElegido?.partyId) === String(u.partyId);
                    return (
                      <button
                        key={u.partyId}
                        type="button"
                        onClick={() => setStaffElegido(u)}
                        style={{
                          minHeight: '52px',
                          padding: '8px 14px',
                          borderRadius: '12px',
                          border: elegido
                            ? '2px solid var(--cp-orange)'
                            : '1.5px solid var(--cp-line)',
                          background: elegido ? '#FFF1E8' : 'var(--cp-white)',
                          color: 'var(--cp-navy)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                          textAlign: 'left',
                          cursor: 'pointer',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 800, fontSize: '14px' }}>{u.nombre}</div>
                          <div style={{ fontSize: '12px', color: 'var(--cp-soft)' }}>
                            {(u as any).dni ? `@${(u as any).dni} · ` : ''}{u.rol}
                          </div>
                        </div>
                        <span
                          style={{
                            fontWeight: 800,
                            fontSize: '13px',
                            color: elegido ? 'var(--cp-orange)' : 'var(--cp-navy)',
                          }}
                        >
                          {elegido ? '✓ Elegido' : 'Elegir →'}
                        </span>
                      </button>
                    );
                  })}
              </div>

              {staffElegido && (
                <div
                  style={{
                    borderTop: '1px solid var(--cp-line)',
                    paddingTop: '10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ fontWeight: 800, color: 'var(--cp-navy)' }}>
                    ¿Dónde lo va a consumir {staffElegido.nombre}?
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setModalidad('local');
                        setCliNombre(`${staffElegido.nombre} (personal)`);
                        if (pisosActivos.length > 1) {
                          setPaso('floor');
                        } else {
                          setPaso('plan');
                        }
                      }}
                      style={{
                        flex: '1 1 200px',
                        minHeight: '48px',
                        borderRadius: '12px',
                        border: '1.5px solid var(--cp-navy)',
                        background: 'var(--cp-white)',
                        color: 'var(--cp-navy)',
                        fontFamily: 'Montserrat, sans-serif',
                        fontWeight: 800,
                        fontSize: '14px',
                        cursor: 'pointer',
                      }}
                    >
                      En el local (elegir mesa)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModalidad('llevar');
                        setCliNombre(`${staffElegido.nombre} (personal)`);
                        setCliTelefono('');
                        setPaso('items');
                      }}
                      style={{
                        flex: '1 1 200px',
                        minHeight: '48px',
                        borderRadius: '12px',
                        border: 0,
                        background: 'var(--cp-orange)',
                        color: 'var(--cp-navy)',
                        fontFamily: 'Montserrat, sans-serif',
                        fontWeight: 800,
                        fontSize: '14px',
                        cursor: 'pointer',
                      }}
                    >
                      Para llevar (sin mesa)
                    </button>
                    <button
                      type="button"
                      data-testid="personal-delivery"
                      onClick={() => {
                        setModalidad('delivery');
                        setCliNombre(`${staffElegido.nombre} (personal)`);
                        setCliTelefono('');
                        setPaso('cli');
                      }}
                      style={{
                        flex: '1 1 200px',
                        minHeight: '48px',
                        borderRadius: '12px',
                        border: '1.5px solid var(--cp-navy)',
                        background: 'var(--cp-white)',
                        color: 'var(--cp-navy)',
                        fontFamily: 'Montserrat, sans-serif',
                        fontWeight: 800,
                        fontSize: '14px',
                        cursor: 'pointer',
                      }}
                    >
                      Delivery (el envío se paga aparte)
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================= */}
          {/* PASO 2: ELEGIR PISO (si hay > 1)                              */}
          {/* ============================================================= */}
          {paso === 'floor' && (
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              {pisosActivos.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setPisoActivoId(f.id);
                    setPaso('plan');
                  }}
                  style={{
                    flex: '1 1 200px',
                    minHeight: '96px',
                    border: '1.5px solid var(--cp-navy)',
                    borderRadius: '14px',
                    background: 'var(--cp-white)',
                    color: 'var(--cp-navy)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    cursor: 'pointer',
                  }}
                >
                  <span
                    style={{
                      fontFamily: 'Montserrat, sans-serif',
                      fontWeight: 800,
                      fontSize: '22px',
                    }}
                  >
                    {f.nombre}
                  </span>
                  <span style={{ fontSize: '13px', color: 'var(--cp-soft)' }}>
                    {(f.mesas || []).filter((m) => m.activo).length} mesas
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* ============================================================= */}
          {/* PASO 3: PLANO Y MESAS                                         */}
          {/* ============================================================= */}
          {paso === 'plan' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {/* Lista de espera: siempre a mano; destacada cuando no queda ninguna mesa libre */}
              {!extra && (
                <button
                  type="button"
                  data-testid="np-lista-espera"
                  aria-label="Dejar en lista de espera"
                  onClick={() => {
                    setMesasSeleccionadas([]);
                    setEnEspera(true);
                    setPaso('items');
                  }}
                  style={{
                    minHeight: '48px',
                    padding: '0 16px',
                    borderRadius: '12px',
                    border: `1.5px solid ${sinMesasLibres ? 'var(--cp-rust)' : 'var(--cp-navy)'}`,
                    background: sinMesasLibres ? 'var(--cp-rust)' : 'var(--cp-white)',
                    color: sinMesasLibres ? 'var(--cp-cream)' : 'var(--cp-navy)',
                    fontWeight: 800,
                    fontSize: '15px',
                    cursor: 'pointer',
                  }}
                >
                  {sinMesasLibres ? 'No queda mesa libre · Dejar en lista de espera' : 'Dejar en lista de espera (sin mesa todavía)'}
                </button>
              )}
              {/* Modos: Tomar pedido, Juntar mesas, Liberar */}
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--cp-navy)' }}>
                  Modo
                </span>
                {[
                  { id: 'one', n: 'Tomar pedido' },
                  { id: 'join', n: 'Juntar varias mesas' },
                  { id: 'free', n: 'Liberar o marcar mesa' },
                ].map((m) => {
                  const on = modoPlano === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setModoPlano(m.id as any);
                        if (m.id === 'one') {
                          setMesasSeleccionadas((prev) => prev.slice(0, 1));
                        }
                      }}
                      style={{
                        minHeight: '44px',
                        padding: '0 14px',
                        borderRadius: '9999px',
                        border: '1.5px solid var(--cp-navy)',
                        background: on ? 'var(--cp-navy)' : 'transparent',
                        color: on ? 'var(--cp-cream)' : 'var(--cp-navy)',
                        fontWeight: 700,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      {m.n}
                    </button>
                  );
                })}
              </div>

              {/* Selector de piso si hay más de 1 (en el croquis de elegir mesas, sus propias pestañas) */}
              {modoPlano === 'free' && pisosActivos.length > 1 && (
                <div className="salon-pisos" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {pisosActivos.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPisoActivoId(f.id)}
                      style={{
                        minHeight: '44px',
                        padding: '0 16px',
                        borderRadius: '9999px',
                        border: '1.5px solid var(--cp-navy)',
                        background: pisoActivoId === f.id ? 'var(--cp-navy)' : 'transparent',
                        color: pisoActivoId === f.id ? 'var(--cp-cream)' : 'var(--cp-navy)',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {f.nombre}
                    </button>
                  ))}
                </div>
              )}

              {/* Leyenda */}
              <div
                style={{
                  display: 'flex',
                  gap: '12px',
                  flexWrap: 'wrap',
                  fontSize: '12px',
                  color: 'var(--cp-soft)',
                }}
              >
                <span>
                  <b
                    style={{
                      display: 'inline-block',
                      width: '14px',
                      height: '14px',
                      borderRadius: '4px',
                      background: 'var(--cp-greenbg)',
                      border: '1.5px solid var(--cp-ok)',
                      verticalAlign: 'middle',
                      marginRight: '4px',
                    }}
                  />
                  Libre
                </span>
                <span>
                  <b
                    style={{
                      display: 'inline-block',
                      width: '14px',
                      height: '14px',
                      borderRadius: '4px',
                      background: '#F6C9A5',
                      border: '1.5px solid var(--cp-orange)',
                      verticalAlign: 'middle',
                      marginRight: '4px',
                    }}
                  />
                  Ocupada
                </span>
                <span>
                  <b
                    style={{
                      display: 'inline-block',
                      width: '14px',
                      height: '14px',
                      borderRadius: '4px',
                      background: '#F9E0B5',
                      border: '1.5px solid var(--cp-gold)',
                      verticalAlign: 'middle',
                      marginRight: '4px',
                    }}
                  />
                  Reservada (R)
                </span>
                {modoPlano === 'one' && <span>Toca una mesa libre para continuar.</span>}
              </div>

              {/* Mesas libres: atajo en chips, igual que el mockup */}
              {modoPlano !== 'free' && (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--cp-navy)' }}>Mesas libres</span>
                  {mesasPiso
                    .filter((m) => m.estado !== 'OCUPADA')
                    .map((m) => {
                      const elegida = mesasSeleccionadas.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleClicMesa(m)}
                          style={{
                            minHeight: '44px',
                            padding: '0 14px',
                            borderRadius: '9999px',
                            border: `1.5px solid ${elegida ? 'var(--cp-navy)' : 'var(--cp-ok)'}`,
                            background: elegida ? 'var(--cp-navy)' : 'var(--cp-greenbg)',
                            color: elegida ? 'var(--cp-cream)' : 'var(--cp-navy)',
                            fontWeight: 700,
                            fontSize: '14px',
                            cursor: 'pointer',
                          }}
                        >
                          {m.nombre || `Mesa ${m.numero}`}
                        </button>
                      );
                    })}
                </div>
              )}

              {/* Liberar o marcar: el plano de siempre (tocar una ocupada la libera) */}
              {modoPlano === 'free' && (
                <div style={{ maxWidth: '100%', overflowX: 'auto', display: 'flex', justifyContent: 'center' }}>
                  <CuadriculaPlano
                    columnas={planoActual?.cuadriculaAncho ?? planoActual?.cuadricula_ancho ?? pisoActual?.cuadricula_ancho ?? 20}
                    filas={planoActual?.cuadriculaAlto ?? planoActual?.cuadricula_alto ?? pisoActual?.cuadricula_alto ?? 12}
                    elementos={elementosPlano}
                    modoSalon
                    mesasSalon={mesasPiso}
                    mesasSeleccionadasIds={mesasSeleccionadas}
                    onSeleccionarMesaSalon={handleClicMesa}
                    alMantenerMesaSalon={(m) => setVistaPreviaId(String(m.id))}
                  />
                </div>
              )}

              {/* Tomar pedido o juntar varias: el croquis nuevo (con paredes, cocina y barra del plano) */}
              {modoPlano !== 'free' && (
                <>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: 'var(--cp-navy)' }}>
                    Personas (opcional)
                    <input
                      type="number"
                      min={1}
                      inputMode="numeric"
                      value={personasTxt}
                      onChange={(e) => {
                        setPersonasTxt(e.target.value);
                        setCapacidadAceptada(false);
                      }}
                      aria-label="Personas"
                      style={{ width: 90, minHeight: 44, borderRadius: 10, border: '1.5px solid var(--cp-line)', padding: '0 10px', fontSize: 16 }}
                    />
                  </label>
                  <SelectorMesasCroquis
                    pisos={pisosActivos}
                    planos={planoPisos}
                    seleccionadas={mesasSeleccionadas}
                    onCambio={alCambiarSeleccionCroquis}
                    personas={personasNum}
                    ocupadas={ocupadasCroquis}
                    reservadas={reservadasCroquis}
                    alMantenerMesa={(m) => setVistaPreviaId(String(m.id))}
                    alTocarOcupada={(m) => setAvisoMesa(`${m.nombre || `Mesa ${m.numero}`} está ocupada. Elige una mesa libre.`)}
                  />
                </>
              )}
              {avisoMesa && (
                <div
                  role="alert"
                  style={{
                    fontSize: '13px',
                    fontWeight: 700,
                    color: 'var(--cp-rust)',
                    background: 'var(--cp-sand)',
                    borderRadius: '10px',
                    padding: '8px 12px',
                  }}
                >
                  {avisoMesa}
                </div>
              )}

              {/* Barra inferior de confirmación de mesas (solo al juntar varias) */}
              {modoPlano === 'join' && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                  flexWrap: 'wrap',
                  borderTop: '1px solid var(--cp-line)',
                  paddingTop: '10px',
                }}
              >
                <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--cp-navy)' }}>
                  {mesasSeleccionadas.length > 0
                    ? `Mesas elegidas: ${textoMesas} · ${asientosSeleccionados} asientos`
                    : 'Toca las mesas que vas a juntar'}
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  {mesasSeleccionadas.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setMesasSeleccionadas([])}
                      style={{
                        minHeight: '44px',
                        padding: '0 14px',
                        borderRadius: '10px',
                        border: '1.5px solid var(--cp-line)',
                        background: 'transparent',
                        color: 'var(--cp-soft)',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Limpiar
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={mesasSeleccionadas.length === 0}
                    onClick={() => setPaso('items')}
                    aria-label="Continuar a la carta"
                    style={{
                      minHeight: '48px',
                      padding: '0 20px',
                      borderRadius: '12px',
                      border: 0,
                      background: 'var(--cp-orange)',
                      color: 'var(--cp-navy)',
                      fontFamily: 'Montserrat, sans-serif',
                      fontWeight: 800,
                      fontSize: '15px',
                      opacity: mesasSeleccionadas.length > 0 ? 1 : 0.5,
                      cursor: mesasSeleccionadas.length > 0 ? 'pointer' : 'not-allowed',
                    }}
                  >
                    Continuar a la carta
                  </button>
                </div>
              </div>
              )}
            </div>
          )}

          {/* ============================================================= */}
          {/* PASO 4: DATOS CLIENTE (Para llevar / Delivery)                */}
          {/* ============================================================= */}
          {paso === 'cli' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {/* El celular va primero: al completar los 9 dígitos se busca la cuenta y se autocompleta el nombre */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div>
                  <label htmlFor="cli-cel" style={{ fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                    Celular del cliente (9 dígitos){modalidad === 'delivery' ? ' *' : ' (opcional)'}
                  </label>
                  <input
                    id="cli-cel"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="off"
                    value={cliTelefono}
                    onChange={(e) => setCliTelefono(celularAlEscribir(e.target.value))}
                    placeholder="9 dígitos"
                    style={{
                      maxWidth: '260px',
                  width: '100%',
                  boxSizing: 'border-box',
                  minHeight: '46px',
                  borderRadius: '10px',
                  border: '1.5px solid var(--cp-line)',
                  background: 'var(--cp-white)',
                  padding: '0 12px',
                  fontSize: '14px',
                    }}
                  />
                </div>
                {avisoCuentaCelular}
                {telCli === '' && modalidad !== 'delivery' && !cuenta && <AvisoSinCelular />}
                <div>
                  <label htmlFor="cli-nombre" style={{ fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                    Nombre *
                  </label>
                  <input
                    id="cli-nombre"
                    type="text"
                    value={cliNombre}
                    onChange={(e) => setCliNombre(e.target.value)}
                    placeholder="Ej.: María López"
                    style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  minHeight: '46px',
                  borderRadius: '10px',
                  border: '1.5px solid var(--cp-line)',
                  background: 'var(--cp-white)',
                  padding: '0 12px',
                  fontSize: '14px',
                    }}
                  />
                </div>
              </div>

              {/* Libreta del cliente con cuenta: direcciones anteriores o una nueva */}
              {modalidad === 'delivery' && cuenta && cuenta.direcciones.length > 0 && (
                <div
                  role="group"
                  aria-label="Dirección de entrega"
                  style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
                >
                  <b style={{ color: 'var(--cp-navy)', fontSize: '14px' }}>
                    ¿Usar una ubicación anterior?
                  </b>
                  {cuenta.direcciones.map((d) => {
                    const elegida = direccionElegida === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        aria-pressed={elegida}
                        onClick={() => elegirDireccionAnterior(d)}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          gap: '2px',
                          minHeight: '44px',
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: '12px',
                          border: `1.5px solid ${elegida ? 'var(--cp-ok)' : 'var(--cp-line)'}`,
                          background: 'var(--cp-white)',
                          color: 'var(--cp-navy)',
                          cursor: 'pointer',
                          fontSize: '14px',
                        }}
                      >
                        {d.lat != null && d.lng != null && (
                          <div style={{ width: '100%', pointerEvents: 'none' }} data-testid="mini-mapa-direccion">
                            <MapaUbicacion
                              punto={{ lat: d.lat, lng: d.lng }}
                              altura={90}
                              soloLectura
                              ajustarA="punto"
                              etiqueta={`Mapa de ${d.direccion}`}
                            />
                          </div>
                        )}
                        <span style={{ fontWeight: 800 }}>{d.direccion}</span>
                        {d.referencia && (
                          <span style={{ fontSize: '12px' }}>Referencia: {d.referencia}</span>
                        )}
                        <span style={{ fontSize: '12px', color: 'var(--cp-soft)' }}>
                          Usada {d.usos} {d.usos === 1 ? 'vez' : 'veces'} · última vez{' '}
                          {fechaCortaDireccion(d.ultimoUsoEn)}
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-pressed={direccionElegida === 'nueva'}
                    onClick={elegirDireccionNueva}
                    style={{
                      minHeight: '44px',
                      borderRadius: '12px',
                      border: `1.5px dashed ${direccionElegida === 'nueva' ? 'var(--cp-ok)' : 'var(--cp-navy)'}`,
                      background: 'transparent',
                      color: 'var(--cp-navy)',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Dirección nueva
                  </button>
                </div>
              )}

              {modalidad === 'delivery' && mostrarFormDireccion && (
                <>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: '10px',
                    }}
                  >
                    <div>
                      <label style={{ fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                        Dirección *
                      </label>
                      <input
                        id="cli-direccion"
                        type="text"
                        value={cliDireccion}
                        onChange={(e) => setCliDireccion(e.target.value)}
                        placeholder="Jr. / Av. / Calle y número"
                        style={{
                          width: '100%',
                          boxSizing: 'border-box',
                          minHeight: '46px',
                          borderRadius: '10px',
                          border: '1.5px solid var(--cp-line)',
                          background: 'var(--cp-white)',
                          padding: '0 12px',
                          fontSize: '14px',
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                        Referencia
                      </label>
                      <input
                        type="text"
                        value={cliReferencia}
                        onChange={(e) => setCliReferencia(e.target.value)}
                        placeholder="Frente a…, portón…"
                        style={{
                          width: '100%',
                          boxSizing: 'border-box',
                          minHeight: '46px',
                          borderRadius: '10px',
                          border: '1.5px solid var(--cp-line)',
                          background: 'var(--cp-white)',
                          padding: '0 12px',
                          fontSize: '14px',
                        }}
                      />
                    </div>
                  </div>

                  {/* Ubicación en el mapa */}
                  <div
                    style={{
                      background: 'var(--cp-white)',
                      border: '1px solid var(--cp-line)',
                      borderRadius: '14px',
                      padding: '12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <b style={{ color: 'var(--cp-navy)', fontSize: '14px' }}>
                        Ubicación en el mapa (calcula zona y envío)
                      </b>
                      <button
                        type="button"
                        onClick={() => {
                          if (typeof navigator !== 'undefined' && navigator.geolocation) {
                            navigator.geolocation.getCurrentPosition(
                              (pos) => {
                                setCliPuntoMapa({
                                  lat: pos.coords.latitude,
                                  lng: pos.coords.longitude,
                                });
                              },
                              () => {
                                setCliPuntoMapa({ lat: -12.0185, lng: -76.9630 });
                              },
                              { timeout: 6000 },
                            );
                          } else {
                            setCliPuntoMapa({ lat: -12.0185, lng: -76.9630 });
                          }
                        }}
                        style={{
                          minHeight: '36px',
                          padding: '0 12px',
                          borderRadius: '9999px',
                          border: '1.5px solid var(--cp-navy)',
                          background: 'transparent',
                          color: 'var(--cp-navy)',
                          fontWeight: 700,
                          fontSize: '12px',
                          cursor: 'pointer',
                        }}
                      >
                        Usar GPS de este equipo
                      </button>
                    </div>

                    <BuscadorDireccion
                      onElegir={(p, texto) => {
                        setCliPuntoMapa(p);
                        if (!cliDireccion.trim() && texto) {
                          setCliDireccion(texto.split(',').slice(0, 2).join(',').trim());
                        }
                      }}
                    />

                    <UbicacionRapidaDelivery
                      telefono={telefonoUbicacionDelivery}
                      onElegir={(p, direccionAprox) => {
                        setCliPuntoMapa(p);
                        if (direccionAprox && !cliDireccion.trim()) setCliDireccion(direccionAprox);
                      }}
                    />

                    <MapaUbicacion
                      punto={cliPuntoMapa}
                      onCambiar={(coord) => setCliPuntoMapa(coord)}
                      altura={220}
                      local={sedeLocal}
                      ajustarA={cliPuntoMapa ? 'ambos' : 'local'}
                    />
                    <div style={{ fontSize: '11px', color: 'var(--cp-soft)' }}>
                      El icono de la tienda es la sede (Caprichos).
                    </div>

                    <div
                      style={{
                        fontSize: '12px',
                        fontWeight: 700,
                        color: !cliPuntoMapa
                          ? 'var(--cp-soft)'
                          : zonaInfo?.cubierto
                          ? 'var(--cp-ok)'
                          : 'var(--cp-rust)',
                      }}
                    >
                      {!cliPuntoMapa
                        ? 'Haz clic en el mapa para fijar el punto exacto de entrega.'
                        : zonaInfo?.cubierto
                        ? `Pin en el mapa · Zona ${zonaInfo.zona} · Envío S/ ${Number(zonaInfo.tarifa || 0).toFixed(2)} (gratis ${zonaInfo.modoGratis === 'desde' ? 'desde' : 'sobre'} S/ ${Number(zonaInfo.gratisDesde || 70).toFixed(2)})`
                        : 'Fuera de cobertura de reparto.'}
                    </div>
                  </div>
                </>
              )}

              {intentoCli && errorDatosCli && (
                <span role="alert" style={{ fontSize: '12px', color: 'var(--cp-rust)', fontWeight: 700 }}>
                  {errorDatosCli.mensaje}
                </span>
              )}
              <button
                type="button"
                onClick={intentarContinuarCli}
                style={{
                  minHeight: '48px',
                  borderRadius: '12px',
                  border: 0,
                  background: 'var(--cp-orange)',
                  color: 'var(--cp-navy)',
                  fontWeight: 800,
                  fontFamily: 'Montserrat, sans-serif',
                  fontSize: '15px',
                  marginTop: '8px',
                  opacity: cliListo ? 1 : 0.5,
                  cursor: cliListo ? 'pointer' : 'not-allowed',
                }}
              >
                Continuar a productos →
              </button>
            </div>
          )}

          {/* ============================================================= */}
          {/* PASO 5: ITEMS Y CARTA PÚBLICA                                 */}
          {/* ============================================================= */}
          {paso === 'items' && !edicion && (
            <ol className="np2-pasos" aria-label="Pasos del pedido">
              <li className={fase === 'pedido' ? 'np2-paso np2-paso--actual' : 'np2-paso np2-paso--hecho'} aria-current={fase === 'pedido' ? 'step' : undefined}>
                <span className="np2-paso-num">{fase === 'pedido' ? '1' : '✓'}</span>
                Pedido
              </li>
              <li className="np2-paso-sep" aria-hidden="true" />
              <li className={fase === 'pago' ? 'np2-paso np2-paso--actual' : 'np2-paso'} aria-current={fase === 'pago' ? 'step' : undefined}>
                <span className="np2-paso-num">2</span>
                Pago
              </li>
            </ol>
          )}

          {paso === 'items' && !edicion && fase === 'pago' && (
            <div className="np2-contenedor">
              <PasoPagoPedido
                canal={canalActual}
                ahorrosPorMedio={ahorrosPorMedio}
                total={total}
                puntosCanje={puntosCanje}
                aPagar={aPagar}
                resumen={`${
                  extra
                    ? `Extra de ${extra.codigo}`
                    : modalidad === 'local'
                      ? enEspera
                        ? 'Lista de espera'
                        : textoMesas
                      : modalidad === 'delivery'
                        ? 'Delivery'
                        : 'Para llevar'
                } · ${(nombreMesa || cliNombre).trim() || 'Cliente'} · ${lineas.reduce((n, l) => n + l.cantidad, 0)} productos`}
                cuandoPaga={modalidad === 'local' && !extra && !personalPide && !programando ? cuandoPaga : undefined}
                onCuandoPaga={modalidad === 'local' && !extra && !personalPide && !programando ? setCuandoPaga : undefined}
                avisoPagarAhora={
                  canalActual === 'CAJA'
                    ? 'Se cobra aquí mismo: el pedido sale a cocina ya pagado y con su comprobante.'
                    : 'El pedido sale a cocina y queda «Pagado por mozo · por verificar»: Caja lo revisa y lo confirma.'
                }
                filas={filasPlan}
                onFilas={setFilasPlan}
                pagaCon={cliPagaCon}
                onPagaCon={setCliPagaCon}
                pagaConObligatorio={!pagaConExento}
                propinaActiva={propinaMostrada}
                propina={propinaTexto}
                onPropina={setPropinaTexto}
                tope={cfgPropina.tope}
                errorPropina={errorPropina}
                mostrarErrores={intentoEnvio}
                bloquePersonal={
                  programando ? (
                    <></>
                  ) : personalPide ? (
                    <PagoPersonalBloque
                      canal={canalActual}
                      modo={pagoPersonal}
                      onModo={setPagoPersonal}
                      medio={medioPersonal}
                      onMedio={setMedioPersonal}
                      total={total}
                      envio={modalidad === 'delivery' ? envioCalculado : 0}
                      pagaCon={cliPagaCon}
                      onPagaCon={setCliPagaCon}
                      puedeCobrarAhora={puedeSaldarPersonal}
                      error={errorPagaConPers}
                      mostrarError={intentoEnvio}
                    />
                  ) : undefined
                }
                bloqueProgramar={
                  puedeProgramar ? (
                    <SelectorParaCuando valor={paraCuando} onChange={setParaCuando} adelanto={adelantoTexto} onAdelanto={setAdelantoTexto} medioAdelanto={medioAdelanto} onMedioAdelanto={setMedioAdelanto} mostrarErrores={intentoEnvio} />
                  ) : undefined
                }
                comprobante={<SelectorComprobante idPrefijo="np-comp" valor={valorComp} onChange={setValorComp} total={total} guardada={cuenta?.facturacion ?? null} />}
              />
              {puedeDarCupon && !extra && !programando && (
                <BloqueDarCuponNuevo cuponId={cuponDarId} onCambiar={setCuponDarId} />
              )}
              <div className="np2-pie">
                <button type="button" className="np2-atras" onClick={() => setFase('pedido')}>
                  ← Atrás
                </button>
                <button
                  type="button"
                  className="np2-enviar"
                  disabled={erroresEnvio.length > 0 || avisoCupon !== null || enviando}
                  onClick={intentarEnviar}
                  aria-label={etiquetaEnviar}
                >
                  {etiquetaEnviar}
                </button>
                {erroresEnvio.length > 0 && (
                  <div className="np2-motivo" role="status">
                    {motivoNoEnviar}
                  </div>
                )}
                {falloDescuento && !calculandoDescuento && (
                  <div className="np2-motivo" role="status" data-testid="np-fallo-descuento">
                    No se pudieron calcular los descuentos: el total puede cambiar al enviar. Revisa la conexión.
                  </div>
                )}
              </div>
            </div>
          )}

          {paso === 'items' && (edicion || fase === 'pedido') && (
            <div className="np-items">
              {/* IZQUIERDA: Catálogo de productos */}
              <div className="np-catalogo">
                {!edicion && !extra && ofertasCombo.filter((o) => esPromoRegaloCaja(o as PromoRegaloCaja)).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    data-testid={`promo-regalo-${o.id}`}
                    onClick={() => agregarPromoRegalo(o as PromoRegaloCaja)}
                    style={{ margin: '0 0 8px', minHeight: 44, width: '100%', borderRadius: 12, border: '1.5px solid var(--cp-orange)', background: 'var(--cp-cream)', color: 'var(--cp-navy)', fontWeight: 800, fontSize: 13, cursor: 'pointer', textAlign: 'left', padding: '6px 12px' }}
                  >
                    {`🎁 ${o.nombre} · Agregar ${Number(o.lleva)} + ${Number(o.regaloCantidad) || 1} gratis`}
                  </button>
                ))}
                {/* Categorías en tira horizontal (sticky) */}
                <div className="np-filtros">
                <BarraCategorias
                  categorias={categorias}
                  activaId={categoriaActivaId}
                  alElegir={setCategoriaActivaId}
                  ofertas={totalOfertasCarta}
                />

                {/* Buscador y toggle con/sin imagen */}
                <div className="np-buscador">
                  <input
                    type="search"
                    className="np-buscador-input"
                    enterKeyHint="search"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Buscar producto"
                  />
                  <button
                    type="button"
                    className={conImagenes ? 'np-toggle-img np-toggle-img--on' : 'np-toggle-img'}
                    onClick={() => setConImagenes(!conImagenes)}
                  >
                    {conImagenes ? 'Con imagen' : 'Sin imagen'}
                  </button>
                  <button
                    type="button"
                    className={soloDisponibles ? 'np-toggle-img np-toggle-img--on' : 'np-toggle-img'}
                    aria-pressed={soloDisponibles}
                    onClick={() => setSoloDisponibles(!soloDisponibles)}
                  >
                    Solo disponibles
                  </button>
                </div>

                </div>

                {/* Grilla de productos */}
                {cargandoCarta ? (
                  <Cargando mensaje="Cargando productos..." pantallaCompleta={false} />
                ) : errorCarta ? (
                  <div style={{ padding: '16px', color: 'var(--cp-rust)', fontWeight: 700 }}>
                    {errorCarta}
                  </div>
                ) : (
                  <div className="np-grilla">
                    {productosFiltrados.map((p) => (
                      <TarjetaProducto
                        key={p.id}
                        producto={p}
                        conImagenes={conImagenes}
                        alElegir={setProductoSeleccionado}
                        alVerFoto={setFotoVista}
                        esOferta={categoriaActivaId !== 'ofertas' && !!comboDeProducto(ofertasCombo, p.id)}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* DERECHA: Carrito del pedido */}
              <div
                className={carritoAbierto ? 'np-carrito np-carrito--abierto' : 'np-carrito'}
              >
                {/* Celular: barra inferior con el resumen; al tocarla se expande el pedido */}
                <button
                  type="button"
                  className="np-barra-carrito"
                  aria-expanded={carritoAbierto}
                  onClick={() => setCarritoAbierto(!carritoAbierto)}
                >
                  <span>
                    {lineas.reduce((suma, l) => suma + l.cantidad, 0)} productos · S/{' '}
                    {total.toFixed(2)}
                  </span>
                  <span>{carritoAbierto ? 'Cerrar' : 'Ver detalle del pedido'}</span>
                </button>

                {edicion && (
                  <PanelEdicionPedido
                    modalidadEditable={edicion.datos.modalidad !== 'MESA'}
                    modalidad={modalidad}
                    onModalidad={setModalidad}
                    nombre={cliNombre}
                    onNombre={setCliNombre}
                    telefono={cliTelefono}
                    onTelefono={setCliTelefono}
                    direccion={cliDireccion}
                    onDireccion={setCliDireccion}
                    referencia={cliReferencia}
                    onReferencia={setCliReferencia}
                    punto={cliPuntoMapa}
                    onPunto={setCliPuntoMapa}
                    sede={sedeLocal}
                    zona={zonaInfo?.zona ?? edicion.datos.entrega.zona}
                    tieneVoucher={edicion.datos.tieneVoucher}
                    editandoPor={editandoPor}
                  />
                )}

                {extra && (
                  <div className="np-chip-mesa" data-testid="extra-bloqueado">
                    <div style={{ fontWeight: 800, fontSize: '15px', color: 'var(--cp-navy)' }}>
                      EXTRA de {extra.codigo} · {extra.modalidad === 'MESA' ? textoMesas : extra.modalidad === 'DELIVERY' ? 'Delivery' : 'Para llevar'} · {extra.cliente_nombre || 'Cliente'}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--cp-soft)' }}>
                      Es un pedido aparte, con su propio pago y comprobante{extra.modalidad === 'DELIVERY' ? '. No se vuelve a cobrar el envío.' : '.'}
                    </div>
                  </div>
                )}

                {/* Mesa y «Pide» en una fila de chips */}
                {!edicion && !extra && (
                <div className="np-chips">
                {/* Cabecera del carrito: Mesa / Cambiar */}
                <div className="np-chip-mesa">
                  <div style={{ fontWeight: 800, fontSize: '15px', color: 'var(--cp-navy)' }}>
                    {modalidad === 'local'
                      ? (enEspera ? 'En lista de espera de mesa' : `Mesa: ${textoMesas}`)
                      : `${modalidad === 'delivery' ? 'Delivery' : 'Para llevar'} · ${cliNombre || 'Cliente'}`}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPaso(modalidad === 'local' ? 'plan' : 'cli')}
                    style={{
                      border: 0,
                      background: 'transparent',
                      color: 'var(--cp-orange)',
                      fontWeight: 800,
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    {modalidad === 'local' ? 'Cambiar mesa' : 'Cambiar datos'}
                  </button>
                </div>

                {/* Mesa: nombre y celular obligatorios (boleta, etiqueta, lista y puntos) */}
                {modalidad === 'local' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {pideMode !== 'cliente' && (
                      <>
                        <label htmlFor="np-telefono-mesa" style={{ fontWeight: 700, fontSize: '12px', color: 'var(--cp-navy)' }}>
                          {pideMode === 'personal' ? 'Teléfono (opcional)' : enEspera ? 'Celular del cliente *' : 'Celular del cliente (opcional)'}
                        </label>
                        <input
                          id="np-telefono-mesa"
                          type="tel"
                          inputMode="numeric"
                          value={cliTelefono}
                          onChange={(e) => setCliTelefono(celularAlEscribir(e.target.value))}
                          placeholder="9 dígitos"
                          aria-invalid={!telefonoMesaValido && (telefonoMesa !== '' || intentoEnvio)}
                          style={{
                            width: '100%',
                            boxSizing: 'border-box',
                            minHeight: '40px',
                            borderRadius: '10px',
                            border: `1.5px solid ${telefonoMesaValido || (telefonoMesa === '' && !intentoEnvio) ? 'var(--cp-line)' : 'var(--cp-rust)'}`,
                            background: 'var(--cp-white)',
                            padding: '0 12px',
                            fontSize: '14px',
                          }}
                        />
                        {telefonoMesa === '' && !enEspera && pideMode === 'anon' && !cuenta && <AvisoSinCelular />}
                        {telefonoMesaValido || (telefonoMesa === '' && !intentoEnvio) ? (
                          cuenta || buscandoCuenta || errorCuenta ? (
                            avisoCuentaCelular
                          ) : (
                            <span style={{ fontSize: '11px', color: 'var(--cp-soft)' }}>
                              {telefonoMesa === '' ? '' : 'Le enviamos una encuesta por WhatsApp al terminar'}
                            </span>
                          )
                        ) : (
                          <span role="alert" style={{ fontSize: '11px', color: 'var(--cp-rust)', fontWeight: 700 }}>
                            {mensajeTelefonoMesa}
                          </span>
                        )}
                      </>
                    )}
                    <label htmlFor="np-nombre-mesa" style={{ fontWeight: 700, fontSize: '12px', color: 'var(--cp-navy)' }}>
                      Nombre del cliente *
                    </label>
                    {nombreMesaFijo !== null ? (
                      <div
                        id="np-nombre-mesa"
                        style={{ fontWeight: 800, fontSize: '14px', color: 'var(--cp-navy)' }}
                      >
                        {nombreMesa || 'Elige la cuenta del cliente'}
                      </div>
                    ) : (
                      <input
                        id="np-nombre-mesa"
                        type="text"
                        value={cliNombre}
                        onChange={(e) => setCliNombre(e.target.value)}
                        placeholder="Ej.: María López"
                        aria-invalid={intentoEnvio && !!errorNombreMesa}
                        style={{
                          width: '100%',
                          boxSizing: 'border-box',
                          minHeight: '40px',
                          borderRadius: '10px',
                          border: `1.5px solid ${intentoEnvio && errorNombreMesa ? 'var(--cp-rust)' : 'var(--cp-line)'}`,
                          background: 'var(--cp-white)',
                          padding: '0 12px',
                          fontSize: '14px',
                        }}
                      />
                    )}
                    {intentoEnvio && errorNombreMesa && nombreMesaFijo === null && (
                      <span role="alert" style={{ fontSize: '11px', color: 'var(--cp-rust)', fontWeight: 700 }}>
                        {errorNombreMesa}
                      </span>
                    )}
                  </div>
                )}

                {/* ¿Quién pide? (Sin cuenta / Cliente con cuenta / Personal) */}
                {!pideOpen ? (
                  <div className="np-chip-pide">
                    <span>
                      <b>Pide:</b>{' '}
                      {pideMode === 'personal' && staffElegido
                        ? `${staffElegido.nombre} (personal · con descuento)`
                        : pideMode === 'cliente' && clienteEncontrado
                        ? `Cliente: ${clienteEncontrado.nombre} (${clienteEncontrado.puntos} pts)`
                        : 'Cliente nuevo'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPideOpen(true)}
                      style={{
                        minHeight: '30px',
                        padding: '0 10px',
                        borderRadius: '9999px',
                        border: '1.5px solid var(--cp-navy)',
                        background: 'transparent',
                        color: 'var(--cp-navy)',
                        fontWeight: 700,
                        fontSize: '11px',
                        cursor: 'pointer',
                      }}
                    >
                      Cambiar
                    </button>
                  </div>
                ) : (
                  <div
                    className="np-pide-abierto"
                    style={{
                      background: 'var(--cp-cream)',
                      border: '1px solid var(--cp-line)',
                      borderRadius: '12px',
                      padding: '10px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 800,
                          color: 'var(--cp-soft)',
                        }}
                      >
                        ¿QUIÉN PIDE?
                      </span>
                      <button
                        type="button"
                        onClick={() => setPideOpen(false)}
                        style={{
                          minHeight: '28px',
                          padding: '0 8px',
                          borderRadius: '9999px',
                          border: '1px solid var(--cp-line)',
                          background: 'transparent',
                          color: 'var(--cp-navy)',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Listo
                      </button>
                    </div>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      {[
                        { id: 'anon', n: 'Cliente nuevo' },
                        { id: 'cliente', n: 'Cliente con cuenta (celular)' },
                        { id: 'personal', n: 'Personal' },
                      ].map((m) => {
                        const on = pideMode === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setPideMode(m.id as any);
                              if (m.id === 'anon') {
                                setStaffElegido(null);
                                setClienteEncontrado(null);
                                setPideOpen(false);
                              }
                            }}
                            style={{
                              minHeight: '34px',
                              padding: '0 10px',
                              borderRadius: '9999px',
                              border: '1.5px solid var(--cp-navy)',
                              background: on ? 'var(--cp-navy)' : 'transparent',
                              color: on ? 'var(--cp-cream)' : 'var(--cp-navy)',
                              fontWeight: 700,
                              fontSize: '11px',
                              cursor: 'pointer',
                            }}
                          >
                            {m.n}
                          </button>
                        );
                      })}
                    </div>

                    {pideMode === 'anon' && (
                      <div style={{ fontSize: '11px', color: 'var(--cp-soft)' }}>
                        Pedido sin cuenta: no suma puntos ni aplica descuento de personal.
                      </div>
                    )}

                    {pideMode === 'cliente' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <input
                            type="search"
                            autoFocus
                            inputMode={/^\d*$/.test(pideQ.trim()) ? 'numeric' : 'search'}
                            value={pideQ}
                            onChange={(e) => setPideQ(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                forzarBusquedaCliente();
                              }
                            }}
                            placeholder="Nombre o celular del cliente"
                            aria-label="Buscar cliente por nombre o celular"
                            style={{
                              flex: 1,
                              boxSizing: 'border-box',
                              minHeight: '44px',
                              borderRadius: '8px',
                              border: '1.5px solid var(--cp-line)',
                              background: 'var(--cp-white)',
                              padding: '0 8px',
                              fontSize: '12px',
                            }}
                          />
                          <button
                            type="button"
                            onClick={forzarBusquedaCliente}
                            style={{
                              minHeight: '44px',
                              padding: '0 10px',
                              borderRadius: '8px',
                              border: '1.5px solid var(--cp-navy)',
                              background: 'transparent',
                              fontWeight: 700,
                              fontSize: '12px',
                              cursor: 'pointer',
                            }}
                          >
                            Buscar
                          </button>
                        </div>
                        {buscandoCliente && (
                          <div style={{ fontSize: '11px', color: 'var(--cp-soft)' }}>Buscando…</div>
                        )}
                        {errorBuscarCliente && (
                          <div style={{ fontSize: '11px', color: 'var(--cp-rust)', fontWeight: 700 }}>
                            No se pudo buscar. Intenta de nuevo.
                          </div>
                        )}
                        {!buscandoCliente && !errorBuscarCliente && consultaResuelta === pideQ.trim() && resultadosCliente.length === 0 && (
                          <div style={{ fontSize: '11px', color: 'var(--cp-rust)', fontWeight: 700 }}>
                            No hay cuenta con ese nombre o celular.
                          </div>
                        )}
                        {!buscandoCliente && resultadosCliente.length > 0 && (
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '4px',
                              maxHeight: '180px',
                              overflowY: 'auto',
                            }}
                          >
                            {resultadosCliente.map((c, idx) => (
                              <button
                                key={`${c.partyId}-${idx}`}
                                type="button"
                                onClick={() => {
                                  setClienteEncontrado({ nombre: c.nombre, telefono: c.telefono, puntos: c.puntos, partyId: c.partyId });
                                  setPideQ('');
                                  setPideOpen(false);
                                }}
                                style={{
                                  minHeight: '44px',
                                  padding: '6px 8px',
                                  borderRadius: '8px',
                                  border: '1px solid var(--cp-line)',
                                  background: 'var(--cp-white)',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: '8px',
                                  fontSize: '12px',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                }}
                              >
                                <b>{c.nombre}</b>
                                <span style={{ color: 'var(--cp-soft)', whiteSpace: 'nowrap' }}>
                                  {c.telefono ? `${c.telefono} · ` : ''}{c.puntos} pts
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {pideMode === 'personal' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <input
                          type="search"
                          autoFocus
                          value={busquedaPersonal}
                          onChange={(e) => setBusquedaPersonal(e.target.value)}
                          placeholder="Buscar por usuario o nombre"
                          aria-label="Buscar personal"
                          style={{
                            width: '100%',
                            boxSizing: 'border-box',
                            minHeight: '44px',
                            borderRadius: '8px',
                            border: '1.5px solid var(--cp-line)',
                            background: 'var(--cp-white)',
                            padding: '0 8px',
                            fontSize: '12px',
                          }}
                        />
                        <div style={{ fontSize: '11px', color: 'var(--cp-soft)' }}>
                          {personalFiltrado.length} {personalFiltrado.length === 1 ? 'resultado' : 'resultados'}
                        </div>
                        {avisoErrorPersonal}
                        {personalFiltrado.length === 0 && !errorPersonal && (
                          <div style={{ fontSize: '11px', color: 'var(--cp-rust)', fontWeight: 700 }}>
                            Sin resultados
                          </div>
                        )}
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                            maxHeight: '140px',
                            overflowY: 'auto',
                          }}
                        >
                          {personalFiltrado
                            .map((u) => {
                              const qPersonal = busquedaPersonal.toLowerCase().trim();
                              const on = String(staffElegido?.partyId) === String(u.partyId);
                              return (
                                <button
                                  key={u.partyId}
                                  type="button"
                                  onClick={() => {
                                    setStaffElegido(u);
                                    setPideOpen(false);
                                  }}
                                  style={{
                                    padding: '6px 8px',
                                    borderRadius: '8px',
                                    border: on
                                      ? '1.5px solid var(--cp-orange)'
                                      : '1px solid var(--cp-line)',
                                    background: on ? '#FFF1E8' : 'var(--cp-white)',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    fontSize: '12px',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <b>{resaltarCoincidencia(u.nombre, qPersonal)}</b>
                                  <span style={{ color: 'var(--cp-soft)' }}>
                                    {(u as any).dni ? `@${(u as any).dni} · ` : ''}{resaltarCoincidencia(u.rol || '', qPersonal)}
                                  </span>
                                </button>
                              );
                            })}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--cp-soft)' }}>
                          El descuento de personal se aplica al pedido, ya sea que pague ahora o se cargue a su crédito.
                        </div>
                      </div>
                    )}
                  </div>
                )}
                </div>
                )}

                {/* Lista de líneas */}
                {modalidad === 'local' && lineas.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '0 0 8px' }}>
                    <AtajoParaLlevar
                      onTodo={(v) => setLineas((prev) => prev.map((x) => (x.bloqueada ? x : { ...x, llevar: v ? x.cantidad : 0 })))}
                      disabled={lineas.every((x) => x.bloqueada)}
                    />
                    <ResumenParaLlevar lineas={lineas} />
                  </div>
                )}
                <div className="np-lineas">
                  {lineas.length === 0 ? (
                    <div
                      style={{
                        padding: '16px',
                        textAlign: 'center',
                        fontSize: '13px',
                        color: 'var(--cp-soft)',
                      }}
                    >
                      Aún no agregas productos. Toca un producto de la izquierda para configurarlo.
                    </div>
                  ) : (
                    lineas.map((lin) => (
                      <div key={lin.id} className="np-linea">
                        <div className="np-linea-fila">
                          <span className="np-qty">
                            <button
                              type="button"
                              disabled={lin.unidadesPorMezcla !== undefined || !!lin.bloqueada}
                              title={lin.unidadesPorMezcla !== undefined ? 'Con sabores: quita la línea y vuelve a agregarla para cambiar la cantidad' : undefined}
                              onClick={() => actualizarCantidadLinea(lin.id, -1)}
                            >
                              −
                            </button>
                            <span>{lin.cantidad}</span>
                            <button
                              type="button"
                              disabled={lin.unidadesPorMezcla !== undefined || !!lin.bloqueada}
                              title={lin.unidadesPorMezcla !== undefined ? 'Con sabores: quita la línea y vuelve a agregarla para cambiar la cantidad' : undefined}
                              onClick={() => actualizarCantidadLinea(lin.id, 1)}
                            >
                              +
                            </button>
                          </span>
                          <span className="np-linea-nombre" title={lin.nombre}>
                            {lin.cantidad} x {lin.nombre}
                            {lin.tamanoNombre && <small> · {lin.tamanoNombre}</small>}
                          </span>
                          {modalidad === 'local' && (
                            <span className="np-linea-llevar">
                              <SelectorParaLlevar
                                cantidad={lin.cantidad}
                                llevar={lin.llevar ?? 0}
                                disabled={!!lin.bloqueada}
                                dividible={puedeRepartirLinea(lin)}
                                etiqueta={`Dónde se come: ${lin.nombre}`}
                                onCambiar={(v) => setLineas((prev) => prev.map((x) => (x.id === lin.id ? { ...x, llevar: v } : x)))}
                              />
                            </span>
                          )}
                          <span className="np-linea-precio">S/ {(lin.cortesia ? 0 : lin.precioTotal).toFixed(2)}</span>
                          <span className="np-linea-acciones">
                            {edicion && !lin.bloqueada && (
                              <button
                                type="button"
                                className="np-accion np-accion--texto"
                                onClick={() => {
                                  // Reabre el producto para cambiar tamaño, opciones, sabores, nota o nombres; la línea sigue hasta que se agregue la nueva
                                  const prod = categorias.flatMap((c) => c.productos || []).find((x) => String(x.id) === String(lin.productoId));
                                  if (!prod) {
                                    setErrorEnvio(`No se encontró «${lin.nombre}» en la carta. Quita la línea y agrega otro producto.`);
                                    return;
                                  }
                                  setLineaEnCambio(lin.id);
                                  setProductoSeleccionado(prod);
                                }}
                              >
                                Cambiar
                              </button>
                            )}
                            <button type="button" className="np-accion" aria-label="Quitar" title="Quitar" onClick={() => quitarLinea(lin.id)}>
                              🗑
                            </button>
                            {puedeCortesia && !edicion && !extra && !lin.ofertaId && !(lin.comboElecciones ?? []).length && !lin.cortesia && (
                              <button
                                type="button"
                                className="np-accion"
                                aria-label="Dar como cortesía"
                                title="Dar como cortesía"
                                onClick={() => setLineaCortesiaId(lin.id)}
                              >
                                🎁
                              </button>
                            )}
                          </span>
                        </div>
                        {lin.bloqueada && (
                          <div style={{ fontSize: '11px', color: 'var(--cp-soft)' }}>
                            Combo: para cambiarlo, quítalo y agrega otro.
                          </div>
                        )}
                        {puedeCortesia && !edicion && !extra && !lin.ofertaId && !(lin.comboElecciones ?? []).length && (
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                            {lin.cortesia ? (
                              <>
                                <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--cp-rust)' }}>
                                  Cortesía · vale S/ {lin.precioTotal.toFixed(2)}
                                </span>
                                <button
                                  type="button"
                                  className="np-quitar"
                                  onClick={() => setLineas((prev) => prev.map((x) => (x.id === lin.id ? { ...x, cortesia: undefined } : x)))}
                                >
                                  Quitar cortesía
                                </button>
                              </>
                            ) : null}
                          </div>
                        )}
                        {lineaCortesiaId === lin.id && (
                          <ModalCortesia
                            titulo={`Dar como cortesía: ${lin.nombre}`}
                            resumen="La línea sale a S/ 0.00 al enviar el pedido."
                            alCerrar={() => setLineaCortesiaId(null)}
                            alConfirmar={async (datos) => {
                              setLineas((prev) => prev.map((x) => (x.id === lin.id ? { ...x, cortesia: datos } : x)));
                              setLineaCortesiaId(null);
                            }}
                          />
                        )}
                        {(lin.personas || []).length > 0 && (
                          <div style={{ fontSize: '11px', color: 'var(--cp-soft)' }}>
                            Para: {lin.personas?.join(', ')}
                          </div>
                        )}
                        {(lin.sabores ?? []).length > 0 && (
                          <div style={{ fontSize: '11px', color: 'var(--cp-navy)', fontWeight: 700 }}>
                            {(lin.sabores ?? []).map((x) => `${x.cantidad} ${x.nombre ?? 'sabor'}`).join(' · ')}
                          </div>
                        )}
                        {lin.nota && (
                          <div style={{ fontSize: '11px', color: 'var(--cp-rust)' }}>
                            Nota: {lin.nota}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* «Servicio o producto» libre: para lo que no está en la carta (topping, helado extra, texto en el brownie…) */}
                {(puedeCargoLibre || cargos.length > 0) && (
                  <div className="np-cargos" data-testid="cargos-libres">
                    {cargos.map((c) => (
                      <div key={c.id} className="np-linea" data-testid="cargo-libre-fila">
                        <div className="np-linea-fila">
                          <span style={{ flex: 1, fontWeight: 700 }}>
                            Servicio/producto libre · {c.descripcion}
                            {c.paraId && lineas.find((l) => l.id === c.paraId) ? ` (para ${lineas.find((l) => l.id === c.paraId)!.nombre})` : ''}
                          </span>
                          <b>S/ {c.monto.toFixed(2)}</b>
                          <button type="button" aria-label={`Quitar ${c.descripcion}`} onClick={() => setCargos((prev) => prev.filter((x) => x.id !== c.id))} style={{ minHeight: 44, minWidth: 44, border: 0, background: 'transparent', fontWeight: 800, fontSize: 18, cursor: 'pointer' }}>
                            ×
                          </button>
                        </div>
                      </div>
                    ))}
                    {puedeCargoLibre && (
                      <button type="button" className="np-cupon-toggle" data-testid="btn-cargo-libre" onClick={() => setCargoAbierto(true)}>
                        + Servicio o producto
                      </button>
                    )}
                  </div>
                )}

                {/* Cupón: plegado detrás de un botón; se despliega al tocarlo */}
                {!edicion && !extra && (<>
                <button
                  type="button"
                  className="np-cupon-toggle"
                  aria-expanded={cuponAbierto || !!cuponAplicado}
                  onClick={() => setCuponAbierto(!cuponAbierto)}
                >
                  Cupón
                </button>
                {(cuponAbierto || cuponAplicado) && (
                <div className="np-cupon-fila">
                  <input
                    type="text"
                    value={cuponInput}
                    onChange={(e) => setCuponInput(e.target.value)}
                    placeholder="Código de cupón (opcional)"
                    style={{
                      flex: 1,
                      minHeight: '38px',
                      borderRadius: '8px',
                      border: '1.5px solid var(--cp-line)',
                      background: 'var(--cp-white)',
                      padding: '0 10px',
                      fontSize: '13px',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (cuponAplicado) {
                        setCuponAplicado(null);
                        setCuponInput('');
                        setCuponError(null);
                      } else {
                        handleAplicarCupon();
                      }
                    }}
                    style={{
                      minHeight: '38px',
                      padding: '0 12px',
                      borderRadius: '8px',
                      border: '1.5px solid var(--cp-navy)',
                      background: 'transparent',
                      color: 'var(--cp-navy)',
                      fontWeight: 800,
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    {cuponAplicado ? 'Quitar' : 'Aplicar'}
                  </button>
                </div>
                )}
                {cuponError && (
                  <div style={{ fontSize: '11px', color: 'var(--cp-rust)', fontWeight: 700 }}>
                    {cuponError}
                  </div>
                )}
                {cuponAplicado && (
                  <div style={{ fontSize: '12px', color: 'var(--cp-green)', fontWeight: 700 }}>
                    {cuponAplicado.envioGratis && cuponAplicado.descuento === 0
                      ? `Cupón ${cuponAplicado.codigo} aplicado: envío gratis (solo delivery)`
                      : `Cupón ${cuponAplicado.codigo} aplicado: - S/ ${cuponAplicado.descuento.toFixed(2)}`}
                  </div>
                )}
                </>)}

                {!edicion && !extra && (
                  <CanjePuntosLocal
                    tieneCuenta={!!cuentaPuntos}
                    saldo={cuentaPuntos?.saldo ?? 0}
                    canjeable={montoCanjeable}
                    personal={pideMode === 'personal'}
                    cupon={!!cuponAplicado}
                    valor={puntosTexto}
                    alCambiar={setPuntosTexto}
                  />
                )}

                {/* Totales */}
                <div className="np-totales">
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Subtotal</span>
                    <span>S/ {subtotal.toFixed(2)}</span>
                  </div>
                  {cargosTotal > 0 && (
                    <div data-testid="fila-cargos-libres" style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Servicios y productos libres</span>
                      <span>S/ {cargosTotal.toFixed(2)}</span>
                    </div>
                  )}
                  {descuento > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        color: 'var(--cp-rust)',
                        fontWeight: 700,
                      }}
                    >
                      <span>{cuponAplicado ? `Descuentos (cupón ${cuponAplicado.codigo})` : 'Descuento'}</span>
                      <span>- S/ {descuento.toFixed(2)}</span>
                    </div>
                  )}
                  {puntosCanje > 0 && (
                    <div data-testid="fila-puntos-canjeados" style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--cp-rust)', fontWeight: 700 }}>
                      <span>Puntos canjeados ({puntosCanje})</span>
                      <span>- S/ {puntosCanje.toFixed(2)}</span>
                    </div>
                  )}
                  {montoPersonal > 0 && descuentoPersonal && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--cp-rust)', fontWeight: 700 }}>
                      <span>Descuento del personal {descuentoPersonal.pct}%</span>
                      <span>- S/ {montoPersonal.toFixed(2)}</span>
                    </div>
                  )}
                  {personalSinConfirmar && (
                    <div style={{ fontSize: 11, color: 'var(--cp-soft)' }}>El descuento del personal se confirma al guardar.</div>
                  )}
                  {modalidad === 'delivery' && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Envío ({zonaInfo?.zona || 'Por calcular'})</span>
                      <span>
                        {!cliPuntoMapa
                          ? 'Por calcular'
                          : envioCalculado === 0
                          ? 'GRATIS'
                          : `S/ ${envioCalculado.toFixed(2)}`}
                      </span>
                    </div>
                  )}
                  <div
                    className="np-total-final"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontWeight: 800,
                      fontSize: '16px',
                    }}
                  >
                    <span>Total</span>
                    <span>{calculandoDescuento ? 'Calculando descuentos…' : `S/ ${total.toFixed(2)}`}</span>
                  </div>
                </div>

                {/* Editar pedido: resumen del nuevo total y botón para guardar (con confirmación) */}
                {edicion && (
                  <>
                    <div style={{ fontSize: 13, color: 'var(--cp-navy)', display: 'flex', justifyContent: 'space-between' }} data-testid="resumen-edicion">
                      <span>Total antes: S/ {edicion.datos.total.toFixed(2)}</span>
                      <b>Total nuevo: S/ {total.toFixed(2)}</b>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--cp-soft)' }}>El servidor confirma el total final al guardar.</div>
                    <button
                      type="button"
                      className="salon-pie-fijo np-enviar"
                      onClick={() => {
                        if (errorGuardarEdicion) {
                          setErrorEnvio(errorGuardarEdicion);
                          return;
                        }
                        setErrorEnvio(null);
                        setConfirmarGuardar(true);
                      }}
                      style={{
                        minHeight: '52px',
                        border: 0,
                        borderRadius: '12px',
                        background: 'var(--cp-orange)',
                        color: 'var(--cp-navy)',
                        fontFamily: 'Montserrat, sans-serif',
                        fontWeight: 800,
                        fontSize: '15px',
                        cursor: 'pointer',
                      }}
                    >
                      Guardar cambios · S/ {total.toFixed(2)}
                    </button>
                  </>
                )}

                {/* Paso 1: «Continuar» pasa al pago; se habilita con productos y datos del cliente válidos */}
                {!edicion && (<>
                <button
                  type="button"
                  onClick={intentarContinuar}
                  disabled={erroresPedido.length > 0}
                  className="salon-pie-fijo np-enviar"
                  aria-label="Continuar"
                  style={{
                    minHeight: '56px',
                    border: 0,
                    borderRadius: '12px',
                    background: 'var(--cp-orange)',
                    color: 'var(--cp-navy)',
                    fontFamily: 'Montserrat, sans-serif',
                    fontWeight: 800,
                    fontSize: '16px',
                    opacity: erroresPedido.length > 0 ? 0.5 : 1,
                    cursor: erroresPedido.length > 0 ? 'not-allowed' : 'pointer',
                  }}
                >
                  Continuar · S/ {total.toFixed(2)}
                </button>
                {motivoNoContinuar && (
                  <div role="status" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--cp-soft)', textAlign: 'center' }}>
                    {motivoNoContinuar}
                  </div>
                )}
                </>)}
              </div>
            </div>
          )}
          </div>
        </div>
      </div>

      {cargoAbierto && (
        <ModalCargoLibre
          productos={extra ? [] : lineas.filter((l) => !l.bloqueada).map((l) => ({ id: l.id, nombre: l.nombre }))}
          ayuda={extra ? 'Se cobra en este pedido extra, con su propio pago y comprobante.' : undefined}
          alCerrar={() => setCargoAbierto(false)}
          alConfirmar={(d) => {
            setCargos((prev) => [...prev, { ...d, id: `cl-${Date.now()}-${prev.length}` }]);
            setCargoAbierto(false);
          }}
        />
      )}

      {/* Ventana de Opciones de Producto */}
      {fotoVista && (
        <div
          className="np-foto-visor"
          role="dialog"
          aria-modal="true"
          aria-label={`Foto de ${fotoVista.nombre}`}
          data-testid="np-foto-visor"
          onClick={() => setFotoVista(null)}
        >
          <button type="button" className="np-foto-visor-cerrar" aria-label="Cerrar foto" onClick={() => setFotoVista(null)}>
            ✕
          </button>
          <div className="np-foto-visor-caja" onClick={(e) => e.stopPropagation()}>
            {fotoVista.fotoUrl ? (
              <img src={fotoVista.fotoUrl} alt={fotoVista.nombre} />
            ) : (
              <span className="np-foto-visor-sin">Sin foto</span>
            )}
          </div>
          <div className="np-foto-visor-pie" onClick={(e) => e.stopPropagation()}>
            <b>{fotoVista.nombre}</b>
            <span>
              {(fotoVista.tamanos || []).length > 0 ? 'Desde ' : ''}S/ {Number(fotoVista.precio || 0).toFixed(2)}
            </span>
            <button
              type="button"
              onClick={() => {
                setProductoSeleccionado(fotoVista);
                setFotoVista(null);
              }}
            >
              Agregar al pedido
            </button>
          </div>
        </div>
      )}

      {productoSeleccionado && (
        <VentanaOpcionesProducto
          producto={productoConSaldoLibre(productoSeleccionado, lineas)}
          alCerrar={() => {
            setProductoSeleccionado(null);
            setLineaEnCambio(null);
          }}
          alAgregar={handleAgregarProductoConfigurado}
          nombreCliente={nombreMesa}
          oferta={comboDeProducto(ofertasCombo, productoSeleccionado.id)}
          categoriaNombre={categorias.find((c) => (c.productos || []).some((x) => String(x.id) === String(productoSeleccionado.id)))?.nombre}
          enCarrito={lineas
            .filter((l) => String(l.productoId) === String(productoSeleccionado.id))
            .reduce((acc, l) => acc + unidadesDeLinea(l), 0)}
        />
      )}

      {/* Editar pedido: confirmación antes de guardar */}
      {edicion && (
        <Confirmar
          abierto={confirmarGuardar}
          titulo="¿Guardar los cambios del pedido?"
          mensaje={`Se actualizará el pedido ${edicion.datos.codigo}: el total pasa de S/ ${edicion.datos.total.toFixed(2)} a S/ ${total.toFixed(2)}. Cocina y el stock se ajustan solos.`}
          textoConfirmar="Sí, guardar cambios"
          textoNo="No, revisar"
          cargando={enviando}
          alConfirmar={handleGuardarEdicion}
          alCancelar={() => setConfirmarGuardar(false)}
        />
      )}

      {/* Cerrar con algo escrito: nunca se bota en silencio */}
      {salirPregunta && (
        <DialogoOpciones
          titulo="¿Salir del pedido?"
          mensaje={
            (mesaBorrador
              ? 'Puedes guardarlo como borrador y seguirlo después. El borrador no ocupa la mesa ni va a cocina.'
              : 'Si sales, se pierde lo que escribiste.') + (errorBorrador ? ` ${errorBorrador}` : '')
          }
          opciones={[
            ...(mesaBorrador ? [{ texto: 'Guardar como borrador', variante: 'primario' as const, alElegir: () => void guardarComoBorrador() }] : []),
            { texto: 'Salir sin guardar', variante: 'peligro' as const, alElegir: () => { setSalirPregunta(false); alCerrar(); } },
            { texto: 'Seguir con el pedido', alElegir: () => { setSalirPregunta(false); setErrorBorrador(null); } },
          ]}
        />
      )}
      {reemplazoPregunta && (
        <DialogoOpciones
          titulo="Ya tienes un borrador de esta mesa"
          mensaje={`Ya tienes un borrador de ${reemplazoPregunta.mesaNombre} (${reemplazoPregunta.productos} producto${reemplazoPregunta.productos === 1 ? '' : 's'}, ${haceTexto(reemplazoPregunta.actualizadoEn)}). ¿Lo reemplazas con este?`}
          opciones={[
            { texto: 'Reemplazar', variante: 'peligro' as const, alElegir: () => void guardarComoBorrador(true) },
            { texto: 'No, volver al pedido', alElegir: () => setReemplazoPregunta(null) },
          ]}
        />
      )}
      {borradorPregunta && (
        <DialogoOpciones
          titulo={`Tienes un borrador de ${borradorPregunta.mesaNombre || 'esta mesa'}`}
          mensaje={`Lo dejaste con ${borradorPregunta.productos} producto${borradorPregunta.productos === 1 ? '' : 's'}, ${haceTexto(borradorPregunta.actualizadoEn)}. Es solo tuyo: nadie más lo ve. ¿Sigues donde lo dejaste o empiezas de cero?`}
          opciones={[
            {
              texto: 'Empezar de cero (borra el borrador)',
              variante: 'peligro' as const,
              alElegir: () => {
                const id = borradorPregunta.mesaId;
                setBorradorPregunta(null);
                // Si no se pudo borrar, se avisa: de lo contrario volvería a preguntar en la próxima vez
                void Promise.resolve()
                  .then(() => salonApi.eliminarBorradorMesa(id))
                  .catch(() => setAvisoMesa('No se pudo borrar el borrador. Se conserva; bórralo desde «Mis pedidos».'));
              },
            },
            {
              texto: 'Continuar mi borrador',
              variante: 'primario' as const,
              alElegir: () => {
                const b = borradorPregunta;
                setBorradorPregunta(null);
                void restaurarBorrador(b);
              },
            },
          ]}
        />
      )}

      {/* Diálogo Confirmar Enviar Pedido (el extra tiene su propio resumen) */}
      <Confirmar
        abierto={confirmarEnviar}
        titulo={
          extra
            ? '¿Agregar este extra?'
            : modalidad === 'local'
              ? '¿Enviar pedido directo a cocina?'
              : '¿Registrar este pedido?'
        }
        mensaje={
          extra
            ? `Vas a agregar al pedido ${extra.codigo} (${[extra.modalidad === 'MESA' ? extra.mesa_nombre || 'Mesa' : extra.modalidad === 'DELIVERY' ? 'Delivery' : 'Para llevar', extra.cliente_nombre].filter(Boolean).join(' · ')}). Cocina lo recibirá como EXTRA y suma a la cuenta del pedido.`
            : modalidad === 'local'
            ? `${cuandoPaga === 'ahora' ? (canalActual === 'CAJA' ? 'El pedido se cobra ahora y sale a cocina. ' : 'El pedido sale a cocina y queda pagado por mozo, por verificar. ') : ''}Se enviarán los productos ${enEspera ? 'a la lista de espera de mesa (se asigna la mesa cuando se libere una)' : `para la mesa ${textoMesas}`}. Comenzará su preparación en cocina y se descontará el stock.${clientePideId && clienteEncontrado ? ` Pide ${clienteEncontrado.nombre}: el pedido suma sus puntos al cobrar.` : ''}`
            : `Se registrará el pedido (${modalidad === 'delivery' ? 'Delivery' : 'Para llevar'}) a nombre de ${cliNombre || (clientePideId && clienteEncontrado ? clienteEncontrado.nombre : 'Cliente')} por S/ ${total.toFixed(2)}.`
        }
        textoConfirmar={extra ? 'Sí, agregar' : modalidad === 'local' ? 'Sí, enviar comanda' : 'Sí, registrar'}
        textoNo={extra ? 'No, volver' : 'No, revisar'}
        focoInicialNo={Boolean(extra)}
        error={extra ? errorExtra : null}
        cargando={enviando}
        alConfirmar={handleEnviarPedido}
        alCancelar={() => {
          setConfirmarEnviar(false);
          setErrorExtra(null);
        }}
      >
        {extra && (
          <ul data-testid="extra-resumen" style={{ margin: '4px 0 0', paddingLeft: '18px', fontSize: '14px', color: 'var(--cp-navy)' }}>
            {lineas.map((l) => (
              <li key={l.id}>
                {l.cantidad}× {l.nombre}
                {l.tamanoNombre ? ` (${l.tamanoNombre})` : ''}
                {l.opciones.length ? ` · ${l.opciones.map((o) => o.nombre).join(', ')}` : ''}
                {l.nota ? ` · «${l.nota}»` : ''}
              </li>
            ))}
            <li style={{ listStyle: 'none', marginLeft: '-18px', fontWeight: 800, marginTop: '6px' }}>
              Total del extra: S/ {total.toFixed(2)} · Paga con{' '}
              {planAhora.length
                ? planAhora.map((f) => `${f.medio.charAt(0) + f.medio.slice(1).toLowerCase()} S/ ${f.monto.toFixed(2)}`).join(' + ')
                : 'Efectivo'}
              {pagaConValido() !== undefined ? ` (paga con S/ ${pagaConValido()!.toFixed(2)})` : ''}
            </li>
          </ul>
        )}
      </Confirmar>

      {/* Aviso de capacidad: las mesas no alcanzan para las personas (el local decide) */}
      <Confirmar
        abierto={avisoCapacidad}
        titulo="¿Enviar con menos asientos que personas?"
        mensaje={`Las mesas elegidas suman ${capacidadElegida} asientos y son ${personasNum ?? 0} personas: faltan ${asientosFaltan}. Si el local lo confirma, el pedido se abre igual.`}
        textoConfirmar="Sí, enviar igual"
        textoNo="No, revisar"
        alConfirmar={() => {
          setAvisoCapacidad(false);
          setCapacidadAceptada(true);
          setConfirmarEnviar(true);
        }}
        alCancelar={() => setAvisoCapacidad(false)}
      />

      {/* Capturas por medio digital (y registro del pago con «Pagar ahora») */}
      {capturasPago && (
        <ModalCapturasPedido
          pedido={capturasPago.pedido}
          plan={capturasPago.plan}
          errorInicial={capturasPago.errorInicial}
          registrarPago={
            capturasPago.registrar
              ? async (sinCaptura) => {
                  await registrarPagoAhora(capturasPago.pedido.id, capturasPago.plan, capturasPago.pagaCon, sinCaptura);
                  await terminarCapturas();
                }
              : undefined
          }
          alTerminar={terminarCapturas}
        />
      )}

      {/* Voucher del pedido digital recién creado */}
      {pedidoVoucher && (
        <ModalVoucherPedido
          pedido={pedidoVoucher.pedido}
          alCerrar={terminarPedidoDigital}
          alSubirDespues={terminarPedidoDigital}
        />
      )}

      {/* Vista previa de la mesa ocupada (mantener 2 s): forzar liberación solo con permiso mesas/liberar */}
      {vistaPreviaId && pisos.flatMap((p) => p.mesas || []).find((m) => String(m.id) === vistaPreviaId) && (
        <VistaPreviaMesa
          mesa={pisos.flatMap((p) => p.mesas || []).find((m) => String(m.id) === vistaPreviaId) as MesaSalon}
          puedeForzar={puedeForzarLiberacion}
          alCerrar={() => setVistaPreviaId(null)}
          alCambiar={async () => {
            await refrescarMesas();
            await alRefrescarMesas?.();
          }}
        />
      )}
    </>
  );
}
