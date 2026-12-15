import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { calcularSubtotalPedido } from '@caprichos/compartido';
import { api } from '../comun/api';
import { emitirEventoCarta } from './eventosCarta';
import { CategoriaCarta, LineaCarrito, PedidoConfirmado, ProductoCarta, SaborLinea, UnidadPersonalizada } from './tipos';
import { repreciarLineas, type LineaQuitada } from './repreciarCarrito';
import type { PedidoGuardado } from './seguimiento';
import { INTERVALO_REFRESCO_STOCK_MS, InfoStock, InventarioCarta, acotarLlevar, infoStockDe, recortarLineasProducto, recortarSaboresAlTotal } from './stock';

const CLAVE_SESSION_STORAGE = 'caprichos_carrito';
const TTL_CARRITO_MS = 24 * 60 * 60 * 1000;

export interface NotificacionAgregadoItem {
  nombre: string;
  detalle: string;
  fotoUrl?: string | null;
}

interface CarritoContextoValor {
  lineas: LineaCarrito[];
  cantidadTotal: number;
  subtotal: number;
  agregarLinea: (linea: Omit<LineaCarrito, 'id' | 'llevar'> & { llevar?: number }) => void;
  actualizarCantidad: (id: string, delta: number) => void;
  eliminarLinea: (id: string) => void;
  /** Fija cuántas unidades de la línea van para llevar (0..cantidad; solo importa con Comer en el local). */
  marcarParaLlevar: (id: string, llevar: number) => void;
  /** Todo para llevar (true) o todo aquí (false) en todas las líneas. */
  marcarTodoParaLlevar: (paraLlevar: boolean) => void;
  limpiarCarrito: () => void;
  cajonAbierto: boolean;
  abrirCajon: () => void;
  cerrarCajon: () => void;
  checkoutAbierto: boolean;
  abrirCheckout: () => void;
  cerrarCheckout: () => void;
  productoEnModal: ProductoCarta | null;
  abrirModalProducto: (producto: ProductoCarta) => void;
  cerrarModalProducto: () => void;
  notificacion: NotificacionAgregadoItem | null;
  cerrarToast: () => void;
  pedidoConfirmado: PedidoConfirmado | null;
  setPedidoConfirmado: (p: PedidoConfirmado | null) => void;
  seguimientoAbierto: PedidoGuardado | null;
  setSeguimientoAbierto: (p: PedidoGuardado | null) => void;
  listaPedidosAbierta: boolean;
  setListaPedidosAbierta: (abierta: boolean) => void;
  inventario: InventarioCarta;
  /** Guarda el stock de la carta que se acaba de cargar. */
  aplicarCarta: (productos: ProductoCarta[]) => void;
  /** Vuelve a pedir la carta (como mucho cada 20 s) para tener quedan al día. */
  refrescarStock: () => Promise<void>;
  /** Fija quedan de un producto tras un 409 STOCK_INSUFICIENTE. */
  marcarQuedan: (productoId: string, quedan: number) => void;
  /** Recorta las líneas del producto para que sumen como mucho `maximo`. */
  ajustarCantidadProducto: (productoId: string, maximo: number) => void;
  /** Fija quedan de un sabor tras un 409 (SABOR_AGOTADO o STOCK_INSUFICIENTE). */
  marcarQuedanSabor: (productoId: string, saborId: string, quedan: number) => void;
  /** Cambia cantidad y mezcla de una línea (la edición de sabores desde el carrito o el checkout). */
  actualizarLinea: (id: string, cambios: { cantidad: number; sabores: SaborLinea[] }) => void;
  /** Línea cuyos sabores se están ajustando (ventana de ajuste); null si no hay ninguna abierta. */
  lineaAjustandoId: string | null;
  abrirAjusteLinea: (id: string) => void;
  cerrarAjusteLinea: () => void;
  /** Líneas que la carta vigente quitó del carrito (aviso fijo en el cajón hasta que el cliente lo descarte). */
  lineasQuitadas: LineaQuitada[];
  descartarQuitadas: () => void;
}

const CarritoContext = createContext<CarritoContextoValor | undefined>(undefined);

/** Migra la línea guardada antes de «para llevar por unidad» (booleano paraLlevar): true → todas, false/ausente → 0. */
function migrarLinea(guardada: any): LineaCarrito {
  const { paraLlevar, ...resto } = guardada ?? {};
  const cantidad = Number(resto.cantidad) || 0;
  const llevar = typeof resto.llevar === 'number' ? resto.llevar : paraLlevar === true ? cantidad : 0;
  return { ...resto, llevar: acotarLlevar(llevar, cantidad) } as LineaCarrito;
}

/** Lee un carrito de un storage: acepta el formato viejo (arreglo plano) y el nuevo {v, ts, lineas}. Vencido o corrupto = []. */
function leerStorage(almacen: 'sessionStorage' | 'localStorage'): LineaCarrito[] {
  try {
    const raw = window[almacen]?.getItem(CLAVE_SESSION_STORAGE);
    if (!raw) return [];
    const p = JSON.parse(raw);
    if (Array.isArray(p)) return p.map(migrarLinea);
    if (p && Array.isArray(p.lineas) && Number(p.ts) > Date.now() - TTL_CARRITO_MS) return p.lineas.map(migrarLinea);
  } catch {
    // JSON corrupto o storage bloqueado: carrito vacío; no se tocan otras claves
  }
  return [];
}

/** sessionStorage primero; si viene vacío, el respaldo de localStorage vigente (24 h). */
function cargarLineasIniciales(): LineaCarrito[] {
  if (typeof window === 'undefined') return [];
  const deSesion = leerStorage('sessionStorage');
  if (deSesion.length > 0) return deSesion;
  return leerStorage('localStorage');
}

/** Guarda en ambos storages: sessionStorage como siempre (arreglo plano) y localStorage con envoltorio {v, ts, lineas} (cada uno con su try/catch). */
function guardarLineas(lineas: LineaCarrito[]) {
  if (typeof window === 'undefined') return;
  const valores = { sessionStorage: JSON.stringify(lineas), localStorage: JSON.stringify({ v: 1, ts: Date.now(), lineas }) };
  for (const almacen of ['sessionStorage', 'localStorage'] as const) {
    try {
      window[almacen]?.setItem(CLAVE_SESSION_STORAGE, valores[almacen]);
    } catch {
      // cuota excedida o modo privado estricto
    }
  }
}

function borrarGuardado() {
  if (typeof window === 'undefined') return;
  for (const almacen of ['sessionStorage', 'localStorage'] as const) {
    try {
      window[almacen]?.removeItem(CLAVE_SESSION_STORAGE);
    } catch {
      // storage bloqueado
    }
  }
}

/** `unidades` (opciones/persona por unidad) debe tener tantos elementos como `cantidad`: recorta, o repite las opciones de la última (sin su nombre de persona). */
export function ajustarUnidades(unidades: UnidadPersonalizada[], cantidad: number): UnidadPersonalizada[] {
  if (unidades.length === 0 || unidades.length === cantidad) return unidades;
  const ultima = unidades[unidades.length - 1];
  return Array.from({ length: cantidad }, (_, i) => unidades[i] ?? { ...ultima, persona: undefined });
}

/** El regalo de una promo independiente sale del carrito con su paquete: sin la línea del paquete no hay regalo. */
function sinRegalosHuerfanos(lineas: LineaCarrito[]): LineaCarrito[] {
  const ofertas = new Set(lineas.filter((l) => l.ofertaId).map((l) => String(l.ofertaId)));
  const paquetes = new Set(lineas.filter((l) => l.paqueteId).map((l) => String(l.paqueteId)));
  return lineas.filter((l) => !l.esRegalo || (l.regaloDePaqueteId ? paquetes.has(String(l.regaloDePaqueteId)) : ofertas.has(String(l.regaloDeOfertaId))));
}

export function CarritoProvider({ children }: { children: React.ReactNode }) {
  const [lineas, setLineas] = useState<LineaCarrito[]>(cargarLineasIniciales);
  const [cajonAbierto, setCajonAbierto] = useState(false);
  const [checkoutAbierto, setCheckoutAbierto] = useState(false);
  const [productoEnModal, setProductoEnModal] = useState<ProductoCarta | null>(null);
  const [notificacion, setNotificacion] = useState<NotificacionAgregadoItem | null>(null);
  const [pedidoConfirmado, setPedidoConfirmado] = useState<PedidoConfirmado | null>(null);
  const [seguimientoAbierto, setSeguimientoAbierto] = useState<PedidoGuardado | null>(null);
  const [listaPedidosAbierta, setListaPedidosAbierta] = useState(false);
  const [inventario, setInventario] = useState<InventarioCarta>({});
  const [lineaAjustandoId, setLineaAjustandoId] = useState<string | null>(null);
  const [lineasQuitadas, setLineasQuitadas] = useState<LineaQuitada[]>([]);
  const ultimoRefrescoStock = useRef(0);
  const lineasRef = useRef<LineaCarrito[]>(lineas);
  lineasRef.current = lineas;

  // Guardar ante cada cambio y al cerrar/ocultar la página (celular: el navegador puede matar la pestaña)
  useEffect(() => {
    guardarLineas(lineas);
  }, [lineas]);
  useEffect(() => {
    const alOcultar = () => guardarLineas(lineasRef.current);
    window.addEventListener('pagehide', alOcultar);
    return () => window.removeEventListener('pagehide', alOcultar);
  }, []);

  const agregarLinea = (nueva: Omit<LineaCarrito, 'id' | 'llevar'> & { llevar?: number }) => {
    const id = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const lineaCompleta: LineaCarrito = { ...nueva, llevar: acotarLlevar(nueva.llevar ?? 0, nueva.cantidad), id };

    setLineas((prev) => [...prev, lineaCompleta]);
    emitirEventoCarta('CARRITO');

    // Resumen para el toast
    const detallesPartes: string[] = [];
    if (nueva.tamanoNombre) detallesPartes.push(nueva.tamanoNombre);
    detallesPartes.push(`${nueva.cantidad} ${nueva.cantidad === 1 ? 'unidad' : 'unidades'}`);
    const detalle = detallesPartes.join(' · ');

    setNotificacion({
      nombre: nueva.nombre,
      detalle,
      fotoUrl: nueva.fotoUrl,
    });
  };

  const actualizarCantidad = (id: string, delta: number) => {
    setLineas((prev) => {
      // Un regalo no cambia de cantidad: lo fija la promo
      return sinRegalosHuerfanos(prev
        .map((lin) => {
          if (lin.id !== id || lin.esRegalo) return lin;
          const nuevaCant = lin.cantidad + delta;
          if (nuevaCant <= 0) return null;
          const nuevoSubtotal = Number((lin.precioUnitario * nuevaCant).toFixed(2));
          // mezcla de sabores: si baja la cantidad, se quitan sabores hasta cuadrar; si sube, la línea pide elegir
          const sabores = lin.sabores && lin.unidadesPorMezcla !== undefined ? recortarSaboresAlTotal(lin.sabores, lin.unidadesPorMezcla * nuevaCant) : lin.sabores;
          return {
            ...lin,
            cantidad: nuevaCant,
            ...(lin.unidades ? { unidades: ajustarUnidades(lin.unidades, nuevaCant) } : {}),
            llevar: acotarLlevar(lin.llevar, nuevaCant),
            subtotal: nuevoSubtotal,
            sabores,
          };
        })
        .filter((l): l is LineaCarrito => l !== null));
    });
  };

  const eliminarLinea = (id: string) => {
    setLineas((prev) => sinRegalosHuerfanos(prev.filter((l) => l.id !== id)));
  };

  const marcarParaLlevar = (id: string, llevar: number) => {
    setLineas((prev) => prev.map((l) => (l.id === id ? { ...l, llevar: acotarLlevar(llevar, l.cantidad) } : l)));
  };

  const marcarTodoParaLlevar = (paraLlevar: boolean) => {
    setLineas((prev) => prev.map((l) => ({ ...l, llevar: paraLlevar ? l.cantidad : 0 })));
  };

  const limpiarCarrito = () => {
    lineasRef.current = [];
    setLineas([]);
    borrarGuardado();
  };

  const aplicarCarta = (productos: ProductoCarta[]) => {
    const nuevo: InventarioCarta = {};
    for (const p of productos) nuevo[String(p.id)] = infoStockDe(p);
    setInventario(nuevo);
    // Carta vigente: el carrito guardado puede traer precios viejos o productos que ya no están (carta vacía = aún no cargó)
    if (productos.length > 0) {
      const r = repreciarLineas(lineasRef.current, productos);
      if (r.repreciadas.length > 0 || r.quitadas.length > 0) {
        lineasRef.current = sinRegalosHuerfanos(r.lineas);
        setLineas(lineasRef.current);
        if (r.quitadasMotivo.length > 0) setLineasQuitadas((prev) => [...prev, ...r.quitadasMotivo]);
        setNotificacion({
          nombre: 'Actualizamos tu carrito',
          detalle: [r.repreciadas.length ? `Precio al día: ${r.repreciadas.join(', ')}` : '', r.quitadas.length ? `Ya no disponible: ${r.quitadas.join(', ')}` : ''].filter(Boolean).join(' · '),
        });
      }
    }
  };

  const refrescarStock = async () => {
    const ahora = Date.now();
    if (ahora - ultimoRefrescoStock.current < INTERVALO_REFRESCO_STOCK_MS) return;
    ultimoRefrescoStock.current = ahora;
    try {
      const categorias = await api.get<CategoriaCarta[]>('/carta');
      if (Array.isArray(categorias)) aplicarCarta(categorias.flatMap((c) => c.productos));
    } catch {
      // Sin red: se queda el último stock conocido y el servidor valida al enviar
    }
  };

  const marcarQuedan = (productoId: string, quedan: number) => {
    setInventario((prev) => {
      const actual: InfoStock = prev[productoId] ?? { controlaStock: true, quedan, disponible: quedan > 0 };
      return { ...prev, [productoId]: { ...actual, controlaStock: true, quedan, disponible: quedan > 0 } };
    });
  };

  const ajustarCantidadProducto = (productoId: string, maximo: number) => {
    setLineas((prev) => recortarLineasProducto(prev, productoId, maximo));
  };

  const marcarQuedanSabor = (productoId: string, saborId: string, quedan: number) => {
    setInventario((prev) => {
      const actual = prev[productoId];
      if (!actual?.sabores?.[saborId]) return prev;
      const sabores = { ...actual.sabores, [saborId]: { ...actual.sabores[saborId], quedan, disponible: quedan > 0 } };
      return { ...prev, [productoId]: { ...actual, sabores } };
    });
  };

  const actualizarLinea = (id: string, cambios: { cantidad: number; sabores: SaborLinea[] }) => {
    setLineas((prev) =>
      prev.map((lin) =>
        lin.id === id
          ? {
              ...lin,
              cantidad: cambios.cantidad,
              ...(lin.unidades ? { unidades: ajustarUnidades(lin.unidades, cambios.cantidad) } : {}),
              llevar: acotarLlevar(lin.llevar, cambios.cantidad),
              sabores: cambios.sabores,
              subtotal: Number((lin.precioUnitario * cambios.cantidad).toFixed(2)),
            }
          : lin,
      ),
    );
  };

  const abrirAjusteLinea = (id: string) => setLineaAjustandoId(id);
  const cerrarAjusteLinea = () => setLineaAjustandoId(null);

  const cantidadTotal = lineas.reduce((acc, l) => acc + l.cantidad, 0);
  const subtotal = calcularSubtotalPedido(lineas);

  const abrirCajon = () => {
    setNotificacion(null);
    setCajonAbierto(true);
    void refrescarStock();
  };

  const cerrarCajon = () => setCajonAbierto(false);

  const abrirCheckout = () => {
    setCajonAbierto(false);
    setCheckoutAbierto(true);
    void refrescarStock();
  };

  const cerrarCheckout = () => setCheckoutAbierto(false);

  const abrirModalProducto = (producto: ProductoCarta) => setProductoEnModal(producto);
  const cerrarModalProducto = () => setProductoEnModal(null);

  const cerrarToast = () => setNotificacion(null);

  return (
    <CarritoContext.Provider
      value={{
        lineas,
        cantidadTotal,
        subtotal,
        agregarLinea,
        actualizarCantidad,
        eliminarLinea,
        marcarParaLlevar,
        marcarTodoParaLlevar,
        limpiarCarrito,
        cajonAbierto,
        abrirCajon,
        cerrarCajon,
        checkoutAbierto,
        abrirCheckout,
        cerrarCheckout,
        productoEnModal,
        abrirModalProducto,
        cerrarModalProducto,
        notificacion,
        cerrarToast,
        pedidoConfirmado,
        setPedidoConfirmado,
        seguimientoAbierto,
        setSeguimientoAbierto,
        listaPedidosAbierta,
        setListaPedidosAbierta,
        inventario,
        aplicarCarta,
        refrescarStock,
        marcarQuedan,
        ajustarCantidadProducto,
        marcarQuedanSabor,
        actualizarLinea,
        lineaAjustandoId,
        abrirAjusteLinea,
        cerrarAjusteLinea,
        lineasQuitadas,
        descartarQuitadas: () => setLineasQuitadas([]),
      }}
    >
      {children}
    </CarritoContext.Provider>
  );
}

export function useCarrito(): CarritoContextoValor {
  const ctx = useContext(CarritoContext);
  if (!ctx) {
    throw new Error('useCarrito debe usarse dentro de un CarritoProvider');
  }
  return ctx;
}
