import { ReactNode, useCallback, useState } from 'react';
import { Confirmar } from '../../comun/Confirmar';
import { useSesion } from '../../comun/sesion';
import { useConfirmarImpresion } from '../impresion/useConfirmarImpresion';
import { pedidosApi, montoPorCobrar, type Pedido } from './pedidosApi';
import { ModalConfirmarPago } from './ModalConfirmarPago';
import { ModalCobrar } from './ModalCobrar';
import { useAvisoCocinaPendiente } from './avisoCocinaPendiente';
import { useAvisoCobroPendiente } from './avisoCobroPendiente';
import { esDeliveryContraEntrega } from './mediosPago';
import { esCerrado, esEfectivoPorRecibir, esEntregadoPorCobrar, esPorConfirmar, estadoVisual } from './estadosCaja';

/** Botón grande del pie de la tarjeta: la acción que sigue para ese pedido. */
export type TipoAccionCaja = 'confirmar_pago' | 'cobrar' | 'estado' | 'detalle';

export interface AccionCaja {
  tipo: TipoAccionCaja;
  texto: string;
  bg: string;
  fg: string;
  /** Estado al que pasa (solo tipo «estado») */
  nuevoEstado?: string;
}

const mayus = (v: unknown) => String(v || '').toUpperCase();

/** Pedidos de una cuenta que «ENTREGAR TODO» intenta entregar: LISTO y no delivery (el delivery sale con repartidor). */
export function entregablesEnLote(pedidos: Pedido[], tieneAccion: (p: Pedido) => boolean): Pedido[] {
  return pedidos.filter((p) => mayus(p.estado) === 'LISTO' && mayus(p.modalidad) !== 'DELIVERY' && tieneAccion(p));
}

/** Aviso corto del lote: «Entregados 2 de 3; CP-… no se pudo: motivo». */
export function textoResultadoLote(r: { entregados: string[]; omitidos: Array<{ codigo: string | null; motivo: string }> }, enviados: number): string {
  const base = `Entregados ${r.entregados.length} de ${enviados}`;
  if (r.omitidos.length === 0) return `${base}.`;
  return `${base}; ${r.omitidos.map((o) => `${o.codigo ?? 'Un pedido'} no se pudo: ${o.motivo}`).join('; ')}.`;
}

/**
 * Acción siguiente de un pedido, con los mismos permisos y reglas que el detalle.
 * Cerrados: ninguna. Sin permiso para la acción: ninguna (el detalle sigue disponible al tocar la tarjeta).
 */
export function accionDePedido(p: Pedido, tiene: (permiso: string) => boolean): AccionCaja | null {
  if (esCerrado(p) || esEfectivoPorRecibir(p)) return null;
  const est = mayus(p.estado);
  const mod = mayus(p.modalidad);
  const pagado = mayus(p.pago_estado) === 'PAGADO';
  const coordinado = Boolean(p.pago_coordinado_en) || mayus(p.pago_estado) === 'COORDINADO';
  const v = estadoVisual(p);
  const puedeCambiar = tiene('pedidos/cambiar_estado');

  if (esPorConfirmar(p)) {
    return { tipo: 'confirmar_pago', texto: esDeliveryContraEntrega(p) ? 'CONFIRMAR PEDIDO' : 'CONFIRMAR PAGO', bg: '#E67929', fg: '#0B2C3E' };
  }
  // Para llevar o mesa, ya listo y sin cobrar: lo que falta es cobrar (el delivery se cobra con el reparto)
  // Entregado sin cobrar (mesa, o forzado sin cobro): sigue visible hasta cobrarlo
  if (((est === 'LISTO' && mod !== 'DELIVERY') || esEntregadoPorCobrar(p)) && !pagado && !coordinado && tiene('caja/cobrar')) {
    return { tipo: 'cobrar', texto: `COBRAR S/ ${montoPorCobrar(p).toFixed(2)}`, bg: '#2F7A45', fg: '#FFFFFF' };
  }
  // Programado sin pagar: se puede cobrar hoy completo (entra a la caja de hoy); si no, espera su día sin botón
  if (est === 'PROGRAMADO') {
    return !pagado && tiene('caja/cobrar') ? { tipo: 'cobrar', texto: `COBRAR S/ ${montoPorCobrar(p).toFixed(2)}`, bg: '#2F7A45', fg: '#FFFFFF' } : null;
  }
  if (!puedeCambiar) return null;
  // Respaldo: el servidor pasa solo a En preparación al confirmar el pago; un COLA que aún quede (pago en línea
  // aprobado, pedidos anteriores al cambio) sigue con PREPARAR a mano
  if (est === 'COLA' || est === 'NUEVO') {
    return { tipo: 'estado', texto: 'PREPARAR', nuevoEstado: 'PREPARANDO', bg: v.bg, fg: v.fg };
  }
  if (est === 'PREPARANDO' || est === 'PREP') {
    return { tipo: 'estado', texto: 'LISTO', nuevoEstado: 'LISTO', bg: v.bg, fg: v.fg };
  }
  if (est === 'LISTO') {
    if (mod === 'DELIVERY') {
      // Sin repartidor no sale: el detalle explica cómo asignarlo (Repartos)
      return p.repartidor_party_id
        ? { tipo: 'estado', texto: 'ENVIAR', nuevoEstado: 'EN_CAMINO', bg: v.bg, fg: v.fg }
        : { tipo: 'detalle', texto: 'ENVIAR', bg: v.bg, fg: v.fg };
    }
    return { tipo: 'estado', texto: 'ENTREGAR', nuevoEstado: 'ENTREGADO', bg: v.bg, fg: v.fg };
  }
  if (est === 'EN_CAMINO' || est === 'RUTA') {
    return { tipo: 'estado', texto: 'ENTREGAR', nuevoEstado: 'ENTREGADO', bg: v.bg, fg: v.fg };
  }
  return null;
}

interface Opciones {
  alActualizar: () => void;
  /** Abre la ventana del detalle del pedido (acciones que se resuelven allí) */
  abrirDetalle: (p: Pedido) => void;
}

interface Pendiente {
  titulo: string;
  mensaje: string;
  textoConfirmar: string;
  ejecutar: () => Promise<void>;
}

/**
 * Acciones del botón de la tarjeta. Reproduce las del detalle con los mismos modales y endpoints:
 * ModalConfirmarPago, ModalCobrar, pedidosApi.cambiarEstado (con aviso de impresora al pasar a preparar)
 * y salonApi.marcarEntregadoMesa. Una sola instancia para toda la lista.
 */
export function useAccionesCaja({ alActualizar, abrirDetalle }: Opciones): {
  accionDe: (p: Pedido) => AccionCaja | null;
  ejecutar: (p: Pedido, accion: AccionCaja) => void;
  entregarTodo: (ps: Pedido[]) => Promise<void>;
  dialogos: ReactNode;
} {
  const { tiene } = useSesion();
  const { pedir: pedirImpresion, dialogo: dialogoImpresion } = useConfirmarImpresion();
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [pagoDe, setPagoDe] = useState<Pedido | null>(null);
  const [cobroDe, setCobroDe] = useState<Pedido | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const { manejar: avisoCocina, dialogo: dialogoCocina } = useAvisoCocinaPendiente(() => alActualizar());
  const { manejar: avisoCobro, dialogo: dialogoCobro } = useAvisoCobroPendiente(() => alActualizar());

  const accionDe = useCallback((p: Pedido) => accionDePedido(p, tiene), [tiene]);

  const correr = async (fn: () => Promise<void>, pedido?: { id: string | number; estado: string; cobrar?: () => void }) => {
    setProcesando(true);
    setError(null);
    try {
      await fn();
      alActualizar();
    } catch (err: any) {
      if (pedido && avisoCocina(err, pedido.id, pedido.estado)) return;
      if (pedido && avisoCobro(err, pedido.id, pedido.estado, pedido.cobrar)) return;
      setError(err?.message || 'No se pudo completar la acción');
    } finally {
      setProcesando(false);
    }
  };

  /** «Entregar todo» de una cuenta: sin diálogo; cada pedido pasa por su misma regla y el aviso dice cuáles no se pudieron. */
  const entregarTodo = async (ps: Pedido[]) => {
    setError(null);
    setAviso(null);
    try {
      const r = await pedidosApi.entregarLote(ps.map((p) => String(p.id)));
      setAviso(textoResultadoLote(r, ps.length));
    } catch (err: any) {
      setError(err?.message || 'No se pudo entregar la cuenta');
    } finally {
      alActualizar();
    }
  };

  const ejecutar = (p: Pedido, a: AccionCaja) => {
    setError(null);
    if (a.tipo === 'detalle') return abrirDetalle(p);
    if (a.tipo === 'confirmar_pago') return setPagoDe(p);
    if (a.tipo === 'cobrar') return setCobroDe(p);
    const nuevo = a.nuevoEstado as string;
    const cambiar = () => correr(() => pedidosApi.cambiarEstado(p.id, nuevo).then(() => undefined), { id: p.id, estado: nuevo, cobrar: () => setCobroDe(p) });
    // ENTREGAR entrega directo, sin diálogo (el servidor marca también servido en mesa)
    if (nuevo === 'ENTREGADO') return void cambiar();
    setPendiente({
      titulo: `¿${a.texto === 'LISTO' ? 'Marcar como listo' : a.texto === 'PREPARAR' ? 'Pasar a preparar' : a.texto === 'ENVIAR' ? 'Enviar con repartidor' : 'Entregar al cliente'} ${p.codigo}?`,
      mensaje: `El pedido pasa a «${nuevo === 'PREPARANDO' ? 'En preparación' : nuevo === 'LISTO' ? 'Listo' : nuevo === 'EN_CAMINO' ? 'En camino' : 'Entregado'}».`,
      textoConfirmar: 'Sí, continuar',
      // Pasar a preparar manda las etiquetas a imprimir: se avisa si falta una máquina (igual que el detalle)
      ejecutar: () => (nuevo === 'PREPARANDO' ? pedirImpresion(cambiar) : cambiar()),
    });
  };

  const dialogos = (
    <>
      {dialogoImpresion}
      {dialogoCocina}
      {dialogoCobro}
      {aviso && (
        <div role="status" className="cj2-aviso" style={{ position: 'fixed', left: 16, right: 16, bottom: 16, zIndex: 70, background: '#E8F4EA', border: '1.5px solid #2F7A45', borderRadius: 12, padding: '10px 14px', fontSize: 14, fontWeight: 700, color: '#0B2C3E', display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <span>{aviso}</span>
          <button type="button" onClick={() => setAviso(null)} aria-label="Cerrar aviso" style={{ border: 0, background: 'transparent', fontWeight: 800, cursor: 'pointer' }}>×</button>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="cj2-aviso"
          style={{ position: 'fixed', left: 16, right: 16, bottom: 16, zIndex: 70, background: '#FDECE8', border: '1.5px solid var(--cp-rust, #B2500F)', borderRadius: 12, padding: '10px 14px', fontSize: 14, fontWeight: 700, color: 'var(--cp-rust, #B2500F)', display: 'flex', justifyContent: 'space-between', gap: 12 }}
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Cerrar aviso" style={{ border: 0, background: 'transparent', fontWeight: 800, cursor: 'pointer' }}>×</button>
        </div>
      )}
      {pagoDe && (
        <ModalConfirmarPago
          pedido={pagoDe}
          alCerrar={() => setPagoDe(null)}
          alActualizarPedido={() => {
            setPagoDe(null);
            alActualizar();
          }}
          alConfirmarExitoso={() => {
            setPagoDe(null);
            alActualizar();
          }}
        />
      )}
      {cobroDe && (
        <ModalCobrar
          pedido={cobroDe}
          alCerrar={() => setCobroDe(null)}
          alCobrarExitoso={() => {
            setCobroDe(null);
            alActualizar();
          }}
          alActualizarPedido={() => {
            setCobroDe(null);
            alActualizar();
          }}
        />
      )}
      <Confirmar
        abierto={Boolean(pendiente)}
        titulo={pendiente?.titulo || '¿Confirmar acción?'}
        mensaje={pendiente?.mensaje || ''}
        textoConfirmar={pendiente?.textoConfirmar || 'Sí'}
        textoNo="No"
        cargando={procesando}
        alConfirmar={async () => {
          if (pendiente) {
            const fn = pendiente.ejecutar;
            setPendiente(null);
            await fn();
          }
        }}
        alCancelar={() => setPendiente(null)}
      />
    </>
  );

  return { accionDe, ejecutar, entregarTodo, dialogos };
}
