import { useState, useMemo, useEffect, useRef } from 'react';
import { useConfirmarImpresion } from '../impresion/useConfirmarImpresion';
import { Boton } from '../../comun/Boton';
import { IconoMedioPago } from '../../comun/IconoMedioPago';
import { Confirmar } from '../../comun/Confirmar';
import { pedidosApi, montoPorCobrar, Pedido, PagoItem, CobrarDto } from './pedidosApi';
import { api, ErrorApi } from '../../comun/api';
import { SubirVoucherMozo } from '../vouchers/SubirVoucherMozo';
import { TarjetaLecturaVoucher } from '../vouchers/TarjetaLecturaVoucher';
import { FotoAmpliable } from '../vouchers/FotoAmpliable';
import { vouchersApi } from '../vouchers/vouchersApi';
import type { RespuestaSubirVoucherAdmin, VoucherExtraido } from '../vouchers/tipos';
import { digitalesDelPlan, medioDigitalVoucher, mismoMedio } from './mediosPago';
import type { QuitaPromoMedio } from './pedidosApi';
import { useMediosCanal, segunOrdenMedios } from './mediosCanal';
import { InsigniaMedio, resaltoMedio } from './InsigniaMedio';
import { CapturasPlanDigital } from './CapturasPlanDigital';
import { AvisoSinCelular, tieneCelularReal, TEXTO_SIN_CELULAR_PEDIDO } from '../../comun/AvisoSinCelular';

const MEDIOS_PAGO = [
  'Efectivo',
  'Yape',
  'Plin',
  'Tarjeta',
  'Transferencia',
] as const;



export interface ModalCobrarProps {
  pedido: Pedido;
  alCerrar: () => void;
  alCobrarExitoso: () => void;
  /** Cobro por otro endpoint (p. ej. un pedido de otro día desde el cierre). Por defecto, la caja de hoy. */
  cobrar?: (dto: CobrarDto) => Promise<unknown>;
  /** Se ubicó el pedido desde el aviso (por defecto solo cierra) */
  alActualizarPedido?: () => void;
}

interface FilaPago {
  medio: string;
  monto: string;
  recibido: string;
}

export function ModalCobrar({
  pedido,
  alCerrar,
  alCobrarExitoso,
  cobrar = pedidosApi.cobrar,
}: ModalCobrarProps) {
  const { medios: encendidos, presentacion } = useMediosCanal('CAJA');
  const { pedir: pedirImpresion, dialogo: dialogoImpresion } = useConfirmarImpresion();
  // Lo que se cobra: la venta más la propina (la propina va aparte: no es venta ni comprobante)
  const propinaGuardada = Number(pedido.propina) || 0;
  // Propina escrita aquí (pedido que se paga al final, delivery o WhatsApp sin propina): monto libre, solo si Caja la tiene encendida
  const [propinaTexto, setPropinaTexto] = useState('');
  const [cfgPropina, setCfgPropina] = useState<{ caja: boolean; tope: number }>({ caja: false, tope: 200 });
  useEffect(() => {
    if (propinaGuardada > 0 || pedido.es_personal) return;
    let vigente = true;
    Promise.resolve(api.get<{ propina?: { caja?: boolean; tope?: number } }>('/carta/local'))
      .then((d) => {
        if (vigente && d?.propina) setCfgPropina({ caja: d.propina.caja === true, tope: d.propina.tope && d.propina.tope > 0 ? d.propina.tope : 200 });
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [pedido.id]);
  const puedeEscribirPropina = propinaGuardada === 0 && !pedido.es_personal && cfgPropina.caja;
  const propinaLimpia = propinaTexto.trim().replace(',', '.');
  const propinaFormatoOk = /^\d+(\.\d{1,2})?$/.test(propinaLimpia);
  const propinaEscrita = puedeEscribirPropina && propinaLimpia !== '' && propinaFormatoOk ? Math.round(Number(propinaLimpia) * 100) / 100 : 0;
  const errorPropina =
    puedeEscribirPropina && propinaLimpia !== '' && (!propinaFormatoOk || propinaEscrita > cfgPropina.tope)
      ? `La propina debe ser un monto entre S/ 0 y S/ ${cfgPropina.tope.toFixed(2)}, con hasta 2 decimales`
      : '';
  const propinaPedido = propinaGuardada > 0 ? propinaGuardada : errorPropina ? 0 : propinaEscrita;
  const totalBase = montoPorCobrar(pedido) + propinaPedido;
  // Promo por medio de pago: si se cobra con otro medio, el descuento se quita y el total sube (se ve antes de cobrar)
  const [quita, setQuita] = useState<QuitaPromoMedio | null>(null);
  const totalPedido = Math.round((totalBase + (quita?.descuento ?? 0)) * 100) / 100;

  // Con plan de pago (pago dividido) se precargan sus filas por medio; sin plan, una fila como antes
  const [pagos, setPagos] = useState<FilaPago[]>(() =>
    pedido.planPago && pedido.planPago.length > 0
      ? pedido.planPago.map((f) => ({
          medio: f.medio,
          monto: Number(f.monto).toFixed(2),
          recibido: f.medio === 'EFECTIVO' && pedido.paga_con ? String(pedido.paga_con) : '',
        }))
      : [
          {
            medio: (pedido.pago_metodo || pedido.pago_preferido || 'Efectivo'),
            monto: totalPedido.toFixed(2),
            recibido: pedido.paga_con ? String(pedido.paga_con) : '',
          },
        ],
  );

  const [errorMensaje, setErrorMensaje] = useState<string>('');

  const mediosKey = pagos.map((p) => p.medio.toUpperCase()).join(',');
  useEffect(() => {
    if (!(Number(pedido.descuento) > 0)) return;
    let vigente = true;
    (async () => {
      try {
        const r = await pedidosApi.promoPorMedio(pedido.id, mediosKey.split(','));
        if (vigente) setQuita(r?.quita ?? null);
      } catch {
        /* sin vista previa: el servidor igual pide confirmar si se quita el descuento */
      }
    })();
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediosKey, pedido.id]);
  // Con un solo medio el monto sigue al total (sin el descuento quitado, o con él de vuelta)
  useEffect(() => {
    setPagos((prev) => (prev.length === 1 && prev[0].monto !== totalPedido.toFixed(2) ? [{ ...prev[0], monto: totalPedido.toFixed(2) }] : prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalPedido]);
  const [enviando, setEnviando] = useState<boolean>(false);
  const [mostrarConfirmar, setMostrarConfirmar] = useState<boolean>(false);

  // Comprobante del pago digital: la foto subida (id) y su lectura informativa
  const [voucher, setVoucher] = useState<{ id: string | number } | null>(null);
  const [lectura, setLectura] = useState<RespuestaSubirVoucherAdmin | null>(null);
  const [fotoArchivoId, setFotoArchivoId] = useState<string | number | null>(null);

  // Pago dividido con 2 o más medios digitales: una captura por medio (CapturasPlanDigital), como el servidor
  const mediosPlanDigital = digitalesDelPlan(pedido.planPago);
  const multiples = mediosPlanDigital.length >= 2;
  // Medios digitales del plan sin captura; hasta que cargue, todos cuentan como faltantes
  const [faltanCapturas, setFaltanCapturas] = useState<string[]>(mediosPlanDigital);

  // Foto que ya subió el mozo, el cliente o la carta: Caja la ve y cobra con ella, sin subir otra
  useEffect(() => {
    if (mediosPlanDigital.length >= 2) return;
    let vigente = true;
    vouchersApi
      .listarVouchers({ pedidoId: pedido.id, estado: 'todos' })
      .then((items) => {
        if (!vigente || items.length === 0) return;
        const recientes = [...items].sort((a, b) => b.creadoEn.localeCompare(a.creadoEn));
        const legible = recientes.find((v) => v.semaforo !== 'ILEGIBLE');
        if (!legible) {
          // Solo hay fotos ilegibles: no cuentan como comprobante (se puede cobrar sin captura)
          return;
        }
        setVoucher({ id: legible.id });
        setFotoArchivoId(legible.archivoId);
        setLectura({
          id: legible.id,
          legible: true,
          semaforo: legible.semaforo,
          motivos: legible.motivos,
          extraido: legible.extraido as VoucherExtraido,
          medio: legible.medio ?? undefined,
        });
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [pedido.id]);

  // Normalizar medio de pago para la API (en mayúsculas: EFECTIVO, YAPE, etc.)
  const normalizarMedio = (m: string) => m.toUpperCase();

  // Medio digital con foto obligatoria (YAPE, PLIN, TRANSFERENCIA); la IA solo informa
  const medioDigital = pagos
    .map((p) => medioDigitalVoucher(p.medio))
    .find((m) => m !== null) ?? undefined;
  const hayDigital = medioDigital !== undefined;
  // La captura es opcional: nunca frena el cobro (sin ella queda «Pagado sin captura»)

  // Calcular suma actual de los pagos
  const sumaPagos = useMemo(() => {
    return pagos.reduce((acc, p) => {
      const val = parseFloat(p.monto);
      return acc + (isNaN(val) ? 0 : val);
    }, 0);
  }, [pagos]);

  // Diferencia contra el total
  const diferencia = useMemo(() => {
    return Number((sumaPagos - totalPedido).toFixed(2));
  }, [sumaPagos, totalPedido]);

  const cuadra = Math.abs(diferencia) < 0.005;

  const cambiarPropina = (texto: string) => {
    const limpio = texto.trim().replace(',', '.');
    const nueva = /^\d+(\.\d{1,2})?$/.test(limpio) && Number(limpio) <= cfgPropina.tope ? Math.round(Number(limpio) * 100) / 100 : 0;
    const delta = Math.round((nueva - propinaPedido) * 100) / 100;
    setPropinaTexto(texto);
    setErrorMensaje('');
    // lo que entrega el cliente sube o baja con la propina: la diferencia va al primer renglón
    if (delta !== 0) {
      setPagos((prev) =>
        prev.map((f, i) => (i === 0 ? { ...f, monto: Math.max(0, Number(((parseFloat(f.monto) || 0) + delta).toFixed(2))).toFixed(2) } : f)),
      );
    }
  };

  const cambiarFila = (index: number, parche: Partial<FilaPago>) => {
    setErrorMensaje('');
    setPagos((prev) =>
      prev.map((fila, i) => (i === index ? { ...fila, ...parche } : fila)),
    );
  };

  const agregarFila = () => {
    setErrorMensaje('');
    const falta = Math.max(0, Number((totalPedido - sumaPagos).toFixed(2)));
    setPagos((prev) => [
      ...prev,
      {
        medio: 'Yape',
        monto: falta > 0 ? falta.toFixed(2) : '',
        recibido: '',
      },
    ]);
  };

  const quitarFila = (index: number) => {
    setErrorMensaje('');
    if (pagos.length <= 1) return;
    setPagos((prev) => prev.filter((_, i) => i !== index));
  };

  const validarAntesDeConfirmar = (): boolean => {
    setErrorMensaje('');

    for (let i = 0; i < pagos.length; i++) {
      const p = pagos[i];
      const m = parseFloat(p.monto);
      if (isNaN(m) || m <= 0) {
        setErrorMensaje('Escribe un monto válido mayor a 0 para cada medio de pago.');
        return false;
      }

      if (mismoMedio(p.medio, 'Efectivo') && p.recibido.trim() !== '') {
        const r = parseFloat(p.recibido);
        if (isNaN(r) || r < m) {
          setErrorMensaje('El efectivo recibido es menor al monto en efectivo.');
          return false;
        }
      }
    }

    if (!cuadra) {
      if (diferencia < 0) {
        setErrorMensaje(`Falta cobrar S/ ${Math.abs(diferencia).toFixed(2)}.`);
      } else {
        setErrorMensaje(`La suma se pasa por S/ ${diferencia.toFixed(2)}.`);
      }
      return false;
    }

    return true;
  };

  const iniciarCobro = () => {
    if (validarAntesDeConfirmar()) {
      setMostrarConfirmar(true);
    }
  };

  // Guarda síncrona: el estado `enviando` llega tarde a un segundo clic rápido
  const cobrando = useRef(false);

  const ejecutarCobro = async () => {
    if (cobrando.current) return;
    cobrando.current = true;
    setMostrarConfirmar(false);
    setEnviando(true);
    setErrorMensaje('');

    const itemsDto: PagoItem[] = pagos.map((p) => {
      const item: PagoItem = {
        medio: normalizarMedio(p.medio),
        monto: parseFloat(p.monto),
      };
      if (mismoMedio(p.medio, 'Efectivo') && p.recibido.trim() !== '') {
        item.recibido = parseFloat(p.recibido);
      }
      return item;
    });

    // Con foto, va el voucherId; sin foto el cobro sale igual y el servidor lo audita «sin captura»
    const comprobante: Partial<CobrarDto> = multiples
      ? faltanCapturas.length > 0
        ? { confirmaSinCaptura: true }
        : {}
      : !hayDigital
        ? {}
        : voucher
          ? { voucherId: voucher.id }
          : { confirmaSinCaptura: true };

    try {
      await cobrar({
        pedidoId: pedido.id,
        pagos: itemsDto,
        ...(propinaGuardada === 0 && propinaPedido > 0 ? { propina: propinaPedido } : {}),
        ...comprobante,
        ...(quita ? { confirmaSinDescuento: true } : {}),
      });
      alCobrarExitoso();
    } catch (err: any) {
      if (err instanceof ErrorApi && err.codigo === 'YA_COBRADO') {
        // el primer envío sí cobró (doble clic o reintento): no es un error, se refresca
        window.alert('Este pedido ya estaba cobrado: el cobro se registró una sola vez.');
        alCobrarExitoso();
      } else if (err instanceof ErrorApi) {
        setErrorMensaje(err.message || 'Error al procesar el cobro');
      } else {
        setErrorMensaje(err?.message || 'Error al conectar con la caja');
      }
    } finally {
      cobrando.current = false;
      setEnviando(false);
    }
  };

  return (
    <>
      <div
        onClick={alCerrar}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 50,
          background: 'rgba(11, 44, 62, 0.55)',
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cobrar el pedido"
        style={{
          position: 'fixed',
          zIndex: 60,
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          width: 'min(670px, calc(100% - 24px))',
          maxHeight: 'calc(100% - 24px)',
          overflowY: 'auto',
          background: 'var(--cp-cream, #FBF4EC)',
          borderRadius: 20,
          boxShadow: '0 20px 50px rgba(11, 44, 62, 0.4)',
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div
            style={{
              fontFamily: 'Montserrat, sans-serif',
              fontWeight: 800,
              fontSize: 20,
              color: 'var(--cp-navy, #0B2C3E)',
            }}
          >
            Cobrar {pedido.codigo}
          </div>
          <button
            onClick={alCerrar}
            aria-label="Cerrar"
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              border: '1.5px solid var(--cp-navy, #0B2C3E)',
              background: 'transparent',
              color: 'var(--cp-navy, #0B2C3E)',
              fontSize: 20,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            X
          </button>
        </div>

        {/* Resumen Total */}
        <div
          style={{
            background: 'var(--cp-white, #FFFFFF)',
            border: '1px solid var(--cp-line, #E3D6C6)',
            borderRadius: 12,
            padding: '10px 14px',
            display: 'flex',
            justifyContent: 'space-between',
            fontFamily: 'Montserrat, sans-serif',
            fontWeight: 800,
            fontSize: 20,
            color: 'var(--cp-navy, #0B2C3E)',
          }}
        >
          <span>Total a cobrar</span>
          <span>S/ {totalPedido.toFixed(2)}</span>
        </div>

        {!tieneCelularReal(pedido.cliente_telefono) && !pedido.es_personal && (
          <AvisoSinCelular texto={`${TEXTO_SIN_CELULAR_PEDIDO}. Puedes agregar el celular en «Corregir cliente» del detalle.`} />
        )}

        {puedeEscribirPropina && (
          <div data-testid="cobro-propina-escribir" style={{ marginTop: -6, marginBottom: 6 }}>
            <label htmlFor="cobro-propina-input" style={{ fontSize: 13, fontWeight: 700, color: 'var(--cp-navy, #0B2C3E)', display: 'block', marginBottom: 4 }}>
              Propina para el equipo (opcional, S/)
            </label>
            <input
              id="cobro-propina-input"
              type="text"
              inputMode="decimal"
              value={propinaTexto}
              placeholder="0.00"
              aria-invalid={errorPropina !== ''}
              onChange={(e) => cambiarPropina(e.target.value)}
              style={{ width: '100%', minHeight: 44, borderRadius: 10, border: '1.5px solid var(--cp-navy, #0B2C3E)', padding: '0 12px', fontSize: 16 }}
            />
            {errorPropina && (
              <div role="alert" style={{ fontSize: 12, color: 'var(--cp-rust, #B2500F)', marginTop: 4 }}>
                {errorPropina}
              </div>
            )}
          </div>
        )}

        {propinaPedido > 0 && (
          <div data-testid="cobro-propina" style={{ fontSize: 13, color: 'var(--cp-navy, #0B2C3E)', marginTop: -6, marginBottom: 6 }}>
            Venta S/ {(totalPedido - propinaPedido).toFixed(2)} + propina S/ {propinaPedido.toFixed(2)} (va aparte, no es venta)
          </div>
        )}

        {/* Cambio de dirección con ajuste sin resolver: saldo por cobrar o devolución pendiente (solo si aplica) */}
        {pedido.ajusteUbicacionPendiente && (
          <div data-testid="cobro-ajuste-ubicacion" style={{ fontSize: 13, fontWeight: 700, color: 'var(--cp-navy, #0B2C3E)', marginTop: -6, marginBottom: 6 }}>
            {pedido.ajusteUbicacionPendiente.tipo === 'SALDO'
              ? `Ajuste por cambio de dirección: +S/ ${pedido.ajusteUbicacionPendiente.monto.toFixed(2)}`
              : `Devolución pendiente S/ ${pedido.ajusteUbicacionPendiente.monto.toFixed(2)}`}
          </div>
        )}

        {/* Filas de pagos */}
        {pagos.map((fila, idx) => {
          const esEfectivo = mismoMedio(fila.medio, 'Efectivo');
          const recNum = parseFloat(fila.recibido);
          const montoNum = parseFloat(fila.monto);
          const vuelto =
            esEfectivo && !isNaN(recNum) && !isNaN(montoNum) && recNum >= montoNum
              ? Number((recNum - montoNum).toFixed(2))
              : null;

          return (
            <div
              key={idx}
              style={{
                border: '1.5px solid var(--cp-navy, #0B2C3E)',
                borderRadius: 12,
                padding: 12,
                background: 'var(--cp-white, #FFFFFF)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span style={{ fontWeight: 800, fontSize: 14 }}>
                  Pago {idx + 1}
                </span>
                {pagos.length > 1 && (
                  <button
                    onClick={() => quitarFila(idx)}
                    style={{
                      minHeight: 36,
                      padding: '0 10px',
                      border: '1.5px solid var(--cp-rust, #B2500F)',
                      borderRadius: 10,
                      background: 'transparent',
                      color: 'var(--cp-rust, #B2500F)',
                      fontWeight: 700,
                      fontSize: 12,
                    }}
                  >
                    Quitar
                  </button>
                )}
              </div>

              {/* Botones de medio de pago */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {segunOrdenMedios(MEDIOS_PAGO, encendidos, (m) => m).map((m) => {
                  const seleccionado = mismoMedio(fila.medio, m);
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => cambiarFila(idx, { medio: m })}
                      style={{
                        minHeight: 44,
                        padding: '0 12px',
                        borderRadius: 9999,
                        border: '1.5px solid var(--cp-navy, #0B2C3E)',
                        background: seleccionado
                          ? 'var(--cp-navy, #0B2C3E)'
                          : 'transparent',
                        color: seleccionado
                          ? 'var(--cp-cream, #FBF4EC)'
                          : 'var(--cp-navy, #0B2C3E)',
                        ...(seleccionado ? {} : resaltoMedio(presentacion, m, false)),
                        fontWeight: 700,
                        fontSize: 13,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <IconoMedioPago medio={m.toUpperCase()} tamano={18} ariaHidden />
                      <span>{m}</span>
                      <InsigniaMedio presentacion={presentacion} medio={m} />
                    </button>
                  );
                })}
              </div>

              {/* Monto del medio */}
              <div>
                <label
                  htmlFor={`pago-monto-${idx}`}
                  style={{
                    fontWeight: 700,
                    fontSize: 13,
                    display: 'block',
                    marginBottom: 4,
                  }}
                >
                  Monto (S/)
                </label>
                <input
                  id={`pago-monto-${idx}`}
                  type="text"
                  inputMode="decimal"
                  value={fila.monto}
                  onChange={(e) => cambiarFila(idx, { monto: e.target.value })}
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

              {/* Si es efectivo: recibido y cálculo de vuelto */}
              {esEfectivo && (
                <div>
                  <label
                    htmlFor={`pago-recibido-${idx}`}
                    style={{
                      fontWeight: 700,
                      fontSize: 13,
                      display: 'block',
                      marginBottom: 4,
                    }}
                  >
                    Con cuánto paga el cliente (para el vuelto, opcional)
                  </label>
                  <input
                    id={`pago-recibido-${idx}`}
                    type="text"
                    inputMode="decimal"
                    value={fila.recibido}
                    placeholder="S/"
                    onChange={(e) =>
                      cambiarFila(idx, { recibido: e.target.value })
                    }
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
                  {vuelto !== null && (
                    <div
                      style={{
                        marginTop: 6,
                        fontFamily: 'Montserrat, sans-serif',
                        fontWeight: 800,
                        fontSize: 18,
                        color: 'var(--cp-green, #2F7A45)',
                      }}
                    >
                      Vuelto: S/ {vuelto.toFixed(2)}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Botón agregar otro medio de pago */}
        {pagos.length < 5 && (
          <button
            type="button"
            onClick={agregarFila}
            style={{
              alignSelf: 'flex-start',
              minHeight: 44,
              padding: '0 14px',
              border: '1.5px dashed var(--cp-navy, #0B2C3E)',
              borderRadius: 10,
              background: 'transparent',
              color: 'var(--cp-navy, #0B2C3E)',
              fontWeight: 800,
              fontSize: 13,
            }}
          >
            + Pagar parte con otro medio
          </button>
        )}

        {/* Pago dividido con 2 o más medios digitales: una captura por cada uno (opcional) */}
        {multiples && (
          <div
            data-testid="seccion-comprobante-cobro"
            style={{
              border: '1.5px solid var(--cp-navy, #0B2C3E)',
              borderRadius: 12,
              padding: 12,
              background: 'var(--cp-white, #FFFFFF)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontWeight: 800, fontSize: 14 }}>Comprobantes de los pagos digitales</div>
            <CapturasPlanDigital pedidoId={pedido.id} planPago={pedido.planPago ?? []} alCambiar={setFaltanCapturas} />
            {faltanCapturas.length > 0 && (
              <div style={{ fontSize: 13, color: 'var(--cp-soft, #2C4C5D)' }}>
                La captura es opcional: puedes cobrar sin ella y queda «Pagado sin captura». Se puede subir después.
              </div>
            )}
          </div>
        )}

        {/* Comprobante del pago digital: la foto es opcional; la lectura de la IA solo informa */}
        {!multiples && hayDigital && medioDigital && (
          <div
            data-testid="seccion-comprobante-cobro"
            style={{
              border: '1.5px solid var(--cp-navy, #0B2C3E)',
              borderRadius: 12,
              padding: 12,
              background: 'var(--cp-white, #FFFFFF)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontWeight: 800, fontSize: 14 }}>
              Comprobante del pago digital ({medioDigital}, opcional)
            </div>

            {!voucher && (
              <>
                <SubirVoucherMozo
                  pedidoId={pedido.id}
                  medio={medioDigital}
                  ofrecerExcepcion
                  alVoucherValido={(info) => {
                    // Solo una foto legible queda como comprobante del cobro
                    if (info.legible) setVoucher({ id: info.id });
                  }}
                  alRespuesta={(r) => {
                    if ('semaforo' in r) setLectura(r);
                  }}
                />
                <div style={{ fontSize: 13, color: 'var(--cp-soft, #2C4C5D)' }}>
                  La captura es opcional: puedes cobrar sin ella y queda «Pagado sin captura». Se puede subir después.
                </div>
              </>
            )}

            {voucher && (
              <>
                <div
                  data-testid="voucher-guardado"
                  style={{ fontSize: 13, fontWeight: 700, color: 'var(--cp-green, #2F7A45)' }}
                >
                  Foto del comprobante enlazada al pedido como prueba del cobro.
                </div>
                {fotoArchivoId && <FotoAmpliable archivoId={fotoArchivoId} alt="Foto del voucher" />}
                {lectura && (
                  <TarjetaLecturaVoucher
                    voucher={{
                      id: lectura.id,
                      semaforo: lectura.semaforo,
                      motivos: lectura.motivos,
                      extraido: lectura.extraido,
                      medio: medioDigital,
                    }}
                    pedido={{ total: totalPedido, medio: medioDigital }}
                    puedeVer
                  />
                )}
                <button
                  type="button"
                  data-testid="btn-cambiar-foto-cobro"
                  onClick={() => {
                    setVoucher(null);
                    setLectura(null);
                    setFotoArchivoId(null);
                                      }}
                  style={{
                    minHeight: 44,
                    border: '1.5px solid var(--cp-navy, #0B2C3E)',
                    borderRadius: 10,
                    background: 'transparent',
                    color: 'var(--cp-navy, #0B2C3E)',
                    fontWeight: 700,
                    fontSize: 13,
                    cursor: 'pointer',
                  }}
                >
                  Subir otra foto
                </button>
              </>
            )}

          </div>
        )}

        {/* Indicador de cuadre */}
        <div
          style={{
            fontSize: 13,
            fontWeight: 700,
            color: cuadra
              ? 'var(--cp-green, #2F7A45)'
              : 'var(--cp-rust, #B2500F)',
          }}
        >
          {cuadra
            ? 'Cuadra con el total.'
            : diferencia < 0
              ? `Falta cobrar S/ ${Math.abs(diferencia).toFixed(2)}.`
              : `Se pasa por S/ ${diferencia.toFixed(2)}.`}
        </div>

        {/* Mensaje de error si hubo */}
        {errorMensaje && (
          <div
            role="alert"
            style={{
              fontSize: 13,
              fontWeight: 700,
              color: 'var(--cp-rust, #B2500F)',
              background: '#FFF0E6',
              padding: '8px 12px',
              borderRadius: 8,
              border: '1px solid var(--cp-rust, #B2500F)',
            }}
          >
            {errorMensaje}
          </div>
        )}

        {quita && (
          <div role="alert" data-testid="aviso-sin-descuento" style={{ background: '#FEF3C7', border: '1.5px solid #F59E0B', borderRadius: 12, padding: '10px 12px', fontSize: 14, fontWeight: 700, color: 'var(--cp-navy, #0B2C3E)' }}>
            Sin descuento {quita.nombre}: total S/ {totalPedido.toFixed(2)}
            <div style={{ fontWeight: 500, fontSize: 12.5, marginTop: 2 }}>
              El descuento era solo con otro medio de pago. Antes pagaba S/ {(totalPedido - quita.descuento).toFixed(2)}.
            </div>
          </div>
        )}

        {/* Acciones */}
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <Boton
            variante="primario"
            cargando={enviando}
            disabled={!cuadra || enviando}
            onClick={iniciarCobro}
            style={{
              flex: 1,
              minHeight: 52,
              borderRadius: 12,
              fontFamily: 'Montserrat, sans-serif',
              fontWeight: 800,
              fontSize: 15,
            }}
          >
            Registrar cobro
          </Boton>
          <Boton
            variante="secundario"
            disabled={enviando}
            onClick={alCerrar}
            style={{
              flex: 1,
              minHeight: 52,
              borderRadius: 12,
              fontWeight: 800,
            }}
          >
            Cancelar
          </Boton>
        </div>
      </div>

      {mostrarConfirmar && (
        <Confirmar
          abierto={mostrarConfirmar}
          titulo={`Registrar el cobro de ${pedido.codigo}`}
          mensaje={`${quita ? `Sin descuento ${quita.nombre}. ` : ''}Queda cobrado por S/ ${totalPedido.toFixed(2)} con ${pagos
            .map((p) => `${p.medio} S/ ${parseFloat(p.monto).toFixed(2)}`)
            .join(' + ')}.`}
          textoSi="Cobrar"
          alConfirmar={() => pedirImpresion(ejecutarCobro)}
          alCancelar={() => setMostrarConfirmar(false)}
        />
      )}
      {dialogoImpresion}
    </>
  );
}
