import { useState } from 'react';
import { Boton } from '../../comun/Boton';
import { Confirmar } from '../../comun/Confirmar';
import { pedidosApi, Pedido, DestinoDineroAnulacion } from './pedidosApi';
import { ErrorApi } from '../../comun/api';
import '../cierre/pendientes-cierre.css';

const MOTIVOS_COMUNES = [
  'Cliente no recibió',
  'Pedido duplicado',
  'El cliente desistió',
  'Error al digitar',
  'Falta un insumo',
  'No contesta',
] as const;

export interface ModalAnularProps {
  pedidoId: string | number;
  codigoPedido: string;
  esCobro?: boolean;
  /** Ya no cambia nada: todo pedido se anula completo (se deja para no romper a quien lo pasa). */
  completo?: boolean;
  cobroId?: string | number;
  /** Solo el administrador puede anular el cobro de una caja ya cerrada. */
  esAdmin?: boolean;
  /** Detalle del pedido para el encabezado (cliente, modalidad, estado, total, líneas). Opcional. */
  pedido?: Pedido | null;
  alCerrar: () => void;
  alAnularExitoso: () => void;
}

const MEDIOS_DEVOLUCION = [
  ['EFECTIVO', 'Efectivo'],
  ['YAPE', 'Yape'],
  ['PLIN', 'Plin'],
  ['TRANSFERENCIA', 'Transferencia'],
  ['TARJETA', 'Tarjeta'],
] as const;

const ETIQUETA_ESTADO: Record<string, string> = {
  COLA: 'En cola',
  PREPARANDO: 'Preparando',
  LISTO: 'Listo',
  EN_CAMINO: 'En camino',
  ENTREGADO: 'Entregado',
  ANULADO: 'Anulado',
};

const soles = (v: string | number | null | undefined) => `S/ ${Number(v || 0).toFixed(2)}`;

export function ModalAnular({
  pedidoId,
  codigoPedido,
  esCobro = false,
  cobroId,
  esAdmin = false,
  pedido,
  alCerrar,
  alAnularExitoso,
}: ModalAnularProps) {
  const [motivo, setMotivo] = useState<string>('');
  const [errorMensaje, setErrorMensaje] = useState<string>('');
  const [enviando, setEnviando] = useState<boolean>(false);
  const [mostrarConfirmar, setMostrarConfirmar] = useState<boolean>(false);
  // El servidor dijo CAJA_CERRADA: el administrador puede seguir con el ajuste en la caja de hoy
  const [cajaCerrada, setCajaCerrada] = useState<boolean>(false);
  const minimoMotivo = cajaCerrada ? 10 : 5;
  // Solo con el Control de almacén encendido y consumo registrado (el API avisa con tieneConsumoAlmacen)
  const [consumoAlmacen, setConsumoAlmacen] = useState<'MERMA' | 'DEVOLVER'>('MERMA');
  const preguntaAlmacen = !esCobro && pedido?.tieneConsumoAlmacen === true;
  // Pedido ya pagado: no se anula sin decidir qué pasa con el dinero (el servidor también lo exige: 400 DESTINO_DINERO_REQUERIDO)
  const [pideDinero, setPideDinero] = useState<boolean>(false);
  const [destino, setDestino] = useState<'' | 'DEVOLVER' | 'REPROGRAMAR'>('');
  const [medioDev, setMedioDev] = useState<string>('');
  const [montoDev, setMontoDev] = useState<string>(pedido?.total != null ? String(pedido.total) : '');
  const [codigoDev, setCodigoDev] = useState<string>('');
  // Un pedido todo cortesía (total S/ 0) nace «Pagado» pero no recibió dinero: no hay nada que devolver
  const pagadoConocido =
    !esCobro && !!pedido && (!!pedido.cobro_vigente_id || (['PAGADO', 'COORDINADO'].includes(String(pedido.pago_estado || '').toUpperCase()) && !(pedido.total != null && Number(pedido.total) <= 0)));
  const mostrarDinero = !esCobro && (pagadoConocido || pideDinero);
  const puedeReprogramar = !pedido || String(pedido.modalidad || '').toUpperCase() === 'DELIVERY';
  // Pago aprobado por Culqi: «Devolver por Culqi» es la primera opción y la recomendada (el cajero puede elegir otro medio)
  const culqiDisponible = !esCobro && !!pedido?.pagoCulqi && pedido.pagoCulqi.restante > 0;
  const montoNum = Number(montoDev.replace(',', '.'));
  const dineroCompleto =
    !mostrarDinero ||
    destino === 'REPROGRAMAR' ||
    (destino === 'DEVOLVER' && medioDev !== '' && montoNum > 0 && (medioDev === 'EFECTIVO' || medioDev === 'CULQI' || codigoDev.trim().length > 0));
  const dineroParaEnviar = (): DestinoDineroAnulacion | undefined => {
    if (!mostrarDinero || !destino) return undefined;
    if (destino === 'REPROGRAMAR') return { destinoDinero: 'REPROGRAMAR' };
    return {
      destinoDinero: 'DEVOLVER',
      devolucionMedio: medioDev,
      devolucionMonto: Math.round(montoNum * 100) / 100,
      ...(medioDev !== 'EFECTIVO' && medioDev !== 'CULQI' ? { devolucionCodigo: codigoDev.trim() } : {}),
    };
  };
  // Todos los roles anulan el pedido completo con la misma advertencia; anular un cobro es aparte
  const pedidoCompleto = !esCobro;

  const validarCampos = (): boolean => {
    setErrorMensaje('');
    const motivoTrim = motivo.trim();
    if (motivoTrim.length < minimoMotivo) {
      setErrorMensaje(`El motivo es obligatorio y debe tener al menos ${minimoMotivo} caracteres.`);
      return false;
    }
    if (!dineroCompleto) {
      setErrorMensaje('Elige qué pasa con el dinero y completa los datos de la devolución.');
      return false;
    }

    return true;
  };

  const iniciarAnulacion = () => {
    if (validarCampos()) {
      setMostrarConfirmar(true);
    }
  };

  const ejecutarAnulacion = async () => {
    const motivoParaEnviar = motivo.trim();

    setMostrarConfirmar(false);
    setEnviando(true);
    setErrorMensaje('');

    try {
      let idCobro = cobroId;
      if (esCobro && !idCobro) {
        try {
          const pedDet = await pedidosApi.obtenerPorId(pedidoId);
          if (pedDet.cobro_vigente_id) {
            idCobro = pedDet.cobro_vigente_id;
          }
        } catch {
          // Continuar
        }
      }

      if (esCobro && idCobro) {
        if (cajaCerrada) await pedidosApi.anularCobroCajaCerrada(idCobro, motivoParaEnviar);
        else await pedidosApi.anularCobro(idCobro, motivoParaEnviar);
      } else {
        const dinero = dineroParaEnviar();
        if (dinero) await pedidosApi.cambiarEstado(pedidoId, 'ANULADO', motivoParaEnviar, undefined, preguntaAlmacen ? consumoAlmacen : undefined, undefined, dinero);
        else if (preguntaAlmacen) await pedidosApi.cambiarEstado(pedidoId, 'ANULADO', motivoParaEnviar, undefined, consumoAlmacen);
        else await pedidosApi.cambiarEstado(pedidoId, 'ANULADO', motivoParaEnviar);
      }
      alAnularExitoso();
    } catch (err: any) {
      if (err instanceof ErrorApi && err.codigo === 'CAJA_CERRADA' && esCobro) {
        setCajaCerrada(true);
        setErrorMensaje(
          esAdmin
            ? 'La caja de este cobro ya está cerrada. Como administrador puedes anularlo de todos modos.'
            : 'La caja de este cobro ya está cerrada. Pide al administrador que lo anule.',
        );
      } else if (err instanceof ErrorApi && err.codigo === 'DESTINO_DINERO_REQUERIDO') {
        setPideDinero(true);
        setErrorMensaje('Este pedido ya está pagado: elige qué pasa con el dinero.');
      } else if (err instanceof ErrorApi) {
        setErrorMensaje(err.message || 'Error al anular');
      } else {
        setErrorMensaje(err?.message || 'Error al procesar la anulación');
      }
    } finally {
      setEnviando(false);
    }
  };

  const manejarCerrar = () => {
    alCerrar();
  };

  // Pedido con cobro: el servidor reversa puntos y stock al anularlo; si está entregado con cobro vigente lo rechaza
  const tieneCobro = !!pedido && (!!pedido.cobro_vigente_id || pedido.pago_estado === 'PAGADO');
  const lineas = pedido?.lineas ?? [];
  const nombreCliente = pedido?.cliente_nombre?.trim() || (pedido?.modalidad === 'MESA' && pedido?.mesa_nombre) || 'Sin nombre';

  return (
    <>
      <div
        onClick={manejarCerrar}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 50,
          background: 'rgba(11, 44, 62, 0.55)',
        }}
      />
      <div role="dialog" aria-modal="true" aria-label={esCobro ? 'Anular cobro' : 'Anular pedido'} className="ad-dialogo">
        <div className="ad-cabecera">
          <div className="ad-titulo">
            {esCobro
              ? `Anular cobro del pedido ${codigoPedido}`
              : `Anular pedido ${codigoPedido}`}
          </div>
          <button type="button" className="ad-cerrar" onClick={manejarCerrar} aria-label="Cerrar">
            X
          </button>
        </div>

        <div className="ad-cuerpo">
          {pedido && (
            <dl className="ad-resumen" aria-label="Resumen del pedido">
              <div>
                <dt>Cliente</dt>
                <dd>{nombreCliente}</dd>
              </div>
              <div>
                <dt>Modalidad</dt>
                <dd>{pedido.modalidad}</dd>
              </div>
              <div>
                <dt>Estado</dt>
                <dd>{ETIQUETA_ESTADO[pedido.estado] ?? pedido.estado}</dd>
              </div>
              <div>
                <dt>Total</dt>
                <dd>{soles(pedido.total)}</dd>
              </div>
            </dl>
          )}

          {pedido && (
            <details className="ad-lineas">
              <summary>
                Líneas del pedido ({lineas.length})
              </summary>
              <ul>
                {lineas.map((l) => (
                  <li key={l.id}>
                    <span>
                      {l.cantidad} × {l.nombre}
                    </span>
                    <span>{soles(l.subtotal)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}

          <div className="ad-aviso" role="note">
            {esCobro
              ? `La anulación del cobro revierte el estado de pago del pedido a PENDIENTE y queda registrada en auditoría a nombre de quien la anula.`
              : `Un pedido anulado sale de cocina y reparto, y libera sus mesas. Requiere motivo de 5 o más caracteres.`}
            {pedidoCompleto && (
              <div style={{ marginTop: 6, fontWeight: 700 }}>
                Se anula el pedido COMPLETO, con todas sus áreas (no solo la que ves en esta pantalla). Se devuelve el stock; si ya estaba cobrado, su cobro también se anula y sale de la caja, y se reversan sus puntos y cupones. Queda registrado a tu nombre.
              </div>
            )}
            {tieneCobro && !esCobro && (
              <div style={{ marginTop: 6 }}>
                Este pedido tiene un cobro registrado: al anularlo se devuelve su stock y se reversan sus puntos. Si ya está entregado con cobro vigente, el sistema no lo anula: primero hay que anular el cobro.
              </div>
            )}
          </div>

          {/* Motivos comunes */}
          <div>
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>
              Elige o escribe el motivo
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              {MOTIVOS_COMUNES.map((m) => {
                const seleccionado = motivo === m;
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={seleccionado}
                    onClick={() => {
                      setMotivo(m);
                      setErrorMensaje('');
                    }}
                    style={{
                      minHeight: 44,
                      padding: '0 12px',
                      borderRadius: 9999,
                      border: '1.5px solid var(--cp-navy, #0B2C3E)',
                      background: seleccionado ? 'var(--cp-navy, #0B2C3E)' : 'transparent',
                      color: seleccionado ? 'var(--cp-cream, #FBF4EC)' : 'var(--cp-navy, #0B2C3E)',
                      fontWeight: 700,
                      fontSize: 12,
                    }}
                  >
                    {m}
                  </button>
                );
              })}
            </div>

            <label
              htmlFor="anular-motivo"
              style={{ fontWeight: 700, fontSize: 13, display: 'block', marginBottom: 4 }}
            >
              Motivo detallado (al menos 5 caracteres)
            </label>
            <input
              id="anular-motivo"
              type="text"
              value={motivo}
              onChange={(e) => {
                setMotivo(e.target.value);
                setErrorMensaje('');
              }}
              placeholder="Escribe el motivo de anulación..."
              style={{
                width: '100%',
                boxSizing: 'border-box',
                minHeight: 44,
                borderRadius: 10,
                border: '1.5px solid var(--cp-line, #E3D6C6)',
                background: 'var(--cp-white, #FFFFFF)',
                padding: '0 12px',
                fontSize: 14,
              }}
            />
          </div>

          {preguntaAlmacen && (
            <fieldset style={{ border: '1.5px solid var(--cp-line, #E3D6C6)', borderRadius: 10, padding: 10, margin: 0 }}>
              <legend style={{ fontWeight: 700, fontSize: 13 }}>¿Se llegó a preparar?</legend>
              <label style={{ display: 'flex', gap: 8, minHeight: 44, alignItems: 'center', fontSize: 13 }}>
                <input type="radio" name="consumo-almacen" checked={consumoAlmacen === 'MERMA'} onChange={() => setConsumoAlmacen('MERMA')} />
                Sí, se llegó a preparar: los ingredientes quedan como merma
              </label>
              <label style={{ display: 'flex', gap: 8, minHeight: 44, alignItems: 'center', fontSize: 13 }}>
                <input type="radio" name="consumo-almacen" checked={consumoAlmacen === 'DEVOLVER'} onChange={() => setConsumoAlmacen('DEVOLVER')} />
                No, nunca se preparó: devolver los ingredientes a Cocina
              </label>
            </fieldset>
          )}

          {mostrarDinero && (
            <fieldset data-testid="destino-dinero" style={{ border: '1.5px solid var(--cp-line, #E3D6C6)', borderRadius: 10, padding: 10, margin: 0 }}>
              <legend style={{ fontWeight: 700, fontSize: 13 }}>¿Qué pasa con el dinero?</legend>
              <label style={{ display: 'flex', gap: 8, minHeight: 44, alignItems: 'center', fontSize: 13 }}>
                <input type="radio" name="destino-dinero" checked={destino === 'DEVOLVER'} onChange={() => {
                  setDestino('DEVOLVER');
                  if (culqiDisponible && medioDev === '') {
                    setMedioDev('CULQI');
                    setMontoDev(String(pedido!.pagoCulqi!.restante));
                  }
                }} />
                Se devuelve al cliente
              </label>
              {destino === 'DEVOLVER' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 8 }}>
                  <label style={{ fontSize: 13, fontWeight: 700 }}>
                    Medio de la devolución
                    <select value={medioDev} onChange={(e) => setMedioDev(e.target.value)} style={{ display: 'block', width: '100%', minHeight: 44, marginTop: 4 }}>
                      <option value="">Elige el medio…</option>
                      {culqiDisponible && <option value="CULQI">Devolver por Culqi (a la tarjeta/Yape del cliente) — recomendado</option>}
                      {MEDIOS_DEVOLUCION.map(([v, t]) => (
                        <option key={v} value={v}>{t}</option>
                      ))}
                    </select>
                  </label>
                  <label style={{ fontSize: 13, fontWeight: 700 }}>
                    Monto devuelto (S/)
                    <input type="text" inputMode="decimal" value={montoDev} onChange={(e) => setMontoDev(e.target.value)} style={{ display: 'block', width: '100%', boxSizing: 'border-box', minHeight: 44, marginTop: 4 }} />
                  </label>
                  {medioDev !== '' && medioDev !== 'EFECTIVO' && medioDev !== 'CULQI' && (
                    <label style={{ fontSize: 13, fontWeight: 700 }}>
                      Código de operación
                      <input type="text" value={codigoDev} onChange={(e) => setCodigoDev(e.target.value)} style={{ display: 'block', width: '100%', boxSizing: 'border-box', minHeight: 44, marginTop: 4 }} />
                    </label>
                  )}
                  {medioDev === 'CULQI' && (
                    <span style={{ fontSize: 12 }} data-testid="nota-culqi">
                      {esAdmin
                        ? 'Se anula el pedido y se pide el reembolso a Culqi. Si Culqi falla, queda pendiente para reintentar.'
                        : 'Se anula el pedido y la devolución queda pendiente de aprobación del administrador.'}
                    </span>
                  )}
                  {medioDev === 'EFECTIVO' && <span style={{ fontSize: 12 }}>La devolución en efectivo queda en la caja de hoy (debe estar abierta).</span>}
                </div>
              )}
              {puedeReprogramar && (
                <label style={{ display: 'flex', gap: 8, minHeight: 44, alignItems: 'center', fontSize: 13 }}>
                  <input type="radio" name="destino-dinero" checked={destino === 'REPROGRAMAR'} onChange={() => setDestino('REPROGRAMAR')} />
                  Se reprograma el pedido (no se anula; vuelve a reparto con el pago intacto)
                </label>
              )}
            </fieldset>
          )}

          {errorMensaje && (
            <div role="alert" className="ad-error">
              {errorMensaje}
            </div>
          )}

          {cajaCerrada && esAdmin && (
            <div className="ad-aviso" role="note" data-testid="aviso-caja-cerrada">
              Si sigues, el pedido vuelve a «por cobrar» y se registra un egreso de ajuste por el efectivo de este cobro en la caja de hoy.
              La caja cerrada no cambia. Necesitas tener la caja de hoy abierta y escribir un motivo de al menos 10 caracteres.
            </div>
          )}
        </div>

        <div className="ad-pie">
          <Boton
            variante="secundario"
            disabled={enviando}
            onClick={manejarCerrar}
            style={{ minHeight: 44, borderRadius: 12, fontWeight: 800 }}
          >
            Cancelar
          </Boton>
          <Boton
            variante="peligro"
            cargando={enviando}
            disabled={enviando || motivo.trim().length < minimoMotivo || (cajaCerrada && !esAdmin) || !dineroCompleto}
            onClick={iniciarAnulacion}
            style={{ minHeight: 44, borderRadius: 12, fontWeight: 800 }}
          >
            {cajaCerrada ? 'Anular de todos modos (caja cerrada)' : 'Confirmar anulación'}
          </Boton>
        </div>
      </div>

      {mostrarConfirmar && (
        <Confirmar
          abierto={mostrarConfirmar}
          titulo={
            esCobro
              ? `¿Anular el cobro de ${codigoPedido}?`
              : destino === 'REPROGRAMAR'
                ? `¿Reprogramar el pedido ${codigoPedido}? (no se anula)`
                : `¿Anular el pedido ${codigoPedido}?`
          }
          mensaje={`${cajaCerrada ? 'La caja ya está cerrada: el pedido vuelve a por cobrar y se registra un egreso de ajuste en la caja de hoy. ' : ''}${pedidoCompleto && destino !== 'REPROGRAMAR' ? 'Se anula el pedido COMPLETO, todas las áreas. ' : ''}Motivo: ${motivo.trim()}.`}
          textoSi="Sí, anular"
          peligro
          alConfirmar={ejecutarAnulacion}
          alCancelar={() => setMostrarConfirmar(false)}
        />
      )}
    </>
  );
}
