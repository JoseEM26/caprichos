import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { textoSabores } from './cocinaTipos';
import type { ColorComanda, Comanda, LineaComanda } from './cocinaTipos';
import { useTiempoEnVivo } from './tiempoEnVivo';
import { COLOR_COMBO, InsigniaCombo, comboDeLinea } from './InsigniaCombo';
import { COLOR_REGALO, InsigniaRegalo } from './InsigniaRegalo';
import { colorPorMinutos } from './tiempoEnVivo';
import { TiempoEspera } from './TiempoEspera';
import { InsigniaMesa, textoMesa } from './InsigniaMesa';
import { CabeceraPedido } from '../pedidos/CabeceraPedido';
import { etiquetaParte } from './cuentaExtras';
import type { GrupoCuenta } from './cuentaExtras';

/** Tiempo para deshacer un «completa» (la línea vuelve a 0) antes de que el botón desaparezca. */
export const SEGUNDOS_DESHACER = 5;

export interface ComandaTarjetaProps {
  comanda: Comanda;
  onDespejar?: (comanda: Comanda) => void;
  despejando?: boolean;
  soloLectura?: boolean;
  mostrarArea?: boolean;
  /** Vista de un área: la boleta muestra solo las líneas de esa área y resalta su casilla. */
  soloArea?: boolean;
  /** Vista de un área: cada toque en la casilla de una línea suma una unidad lista. */
  alMarcarUnidades?: (linea: LineaComanda, listas: number) => void;
  /** Vista Todas, con permiso cocina/despachar: botones de despachar por línea y de despachar todo. */
  puedeDespachar?: boolean;
  alDespacharLinea?: (linea: LineaComanda, unidades: number) => void;
  alDespacharTodo?: (comanda: Comanda) => void;
  /** La última unidad acaba de despejar el área: la tarjeta queda en verde con «Deshacer» un rato. */
  alDeshacerSalida?: () => void;
  /** Alto fijo de la tarjeta (px): todas miden igual y lo largo se desplaza dentro. Sin valor, mide lo que pide su contenido. */
  alto?: number;
  /** Dentro de una tarjeta de cuenta (original + extras): etiqueta de la sección; oculta cliente, mesa y modalidad (van en la cabecera única). */
  enGrupo?: string;
}

/** Color por minutos con los umbrales por defecto (la tarjeta usa los del servidor). */
export function obtenerColorMinutos(minutos: number): ColorComanda {
  return colorPorMinutos(minutos);
}

const normalizarOpcion = (o: any): string => {
  if (!o) return '';
  if (typeof o === 'string') return o;
  if (o.nombre) return o.nombre;
  if (o.texto) return o.texto;
  return '';
};

const VERDE_LISTO = '#2F7A45';

/** Nombres de las otras áreas del pedido que todavía no despejaron. */
export function areasQueFaltan(comanda: Comanda): string[] {
  return (comanda.areas || [])
    .filter((a) => !a.despejada && a.areaId !== comanda.areaId)
    .map((a) => a.areaNombre);
}

/** Texto oculto a la vista y leído por lectores de pantalla: la opción es la menos pedida de su grupo. */
const sinVista: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
};

/**
 * Tamaño, sabor, opciones y nota de la línea. Una opción «menos pedida» va más oscura, en negrita y con
 * fondo y borde de acento; las demás van normales.
 */
function DescripcionLinea({ it }: { it: LineaComanda }) {
  const opciones = (it.opciones || []).filter((o) => normalizarOpcion(o));
  const partes: ReactNode[] = [];
  if (it.paraLlevar)
    partes.push(
      <span key="para-llevar" data-testid="linea-para-llevar" style={{ fontWeight: 900, color: '#8A3A07', background: '#FDE9D9', border: '2px solid #E67929', borderRadius: '6px', padding: '0 6px' }}>
        🥡 PARA LLEVAR
      </span>,
    );
  if (it.tamano) partes.push(<span key="tamano">{it.tamano}</span>);
  opciones.forEach((o, i) => {
    const texto = normalizarOpcion(o);
    const destacada = typeof o === 'object' && o !== null && o.pocoPedida === true;
    const manual = destacada && typeof o === 'object' && o.motivoResaltado === 'MANUAL';
    partes.push(
      destacada ? (
        <span
          key={`op-${i}`}
          data-testid={manual ? 'opcion-resaltada-manual' : 'opcion-poco-pedida'}
          data-resaltada="true"
          title={
            manual
              ? 'Resaltada siempre: marcada a mano en el producto para que cocina la vea'
              : 'Poco pedida: la opción que menos se eligió en su grupo (últimos 30 días)'
          }
          style={{
            fontWeight: 800,
            color: '#0B2C3E',
            background: '#FFE08A',
            border: '2px solid #D99E39',
            borderRadius: '6px',
            padding: '0 5px',
          }}
        >
          {texto}
          {manual ? <span style={{ fontSize: '0.75em' }}> ⭐ SIEMPRE</span> : <span style={sinVista}> (poco pedida)</span>}
        </span>
      ) : (
        <span key={`op-${i}`}>{texto}</span>
      ),
    );
  });
  if (it.nota)
    partes.push(
      <span
        key="nota"
        data-testid="linea-nota"
        style={{
          fontWeight: 700,
          color: 'var(--cp-navy)',
          background: '#FFF3C4',
          padding: '0 4px',
          borderRadius: '4px',
        }}
      >
        {it.nota}
      </span>,
    );

  // nombre que el cliente puso a cada bebida (una línea por unidad, en el orden en que se pidió)
  const personas = (it.personas || []).map((p) => p?.trim()).filter(Boolean);
  const nombres =
    personas.length > 0 ? (
      <span data-testid="linea-personas" style={{ display: 'block', fontSize: '13px', fontWeight: 800, color: 'var(--cp-navy)' }}>
        {personas.map((p, i) => (
          <span key={i} style={{ display: 'block' }}>
            {it.nombre} — para {p}
          </span>
        ))}
      </span>
    ) : null;

  const sabores = textoSabores(it);
  const saboresVista = sabores ? (
    <span data-testid="linea-sabores" style={{ display: 'block', fontSize: '14px', fontWeight: 800, color: 'var(--cp-navy)' }}>
      {sabores}
    </span>
  ) : null;

  if (partes.length === 0 && !nombres && !saboresVista) return null;
  return (
    <>
      {saboresVista}
      {nombres}
      {partes.length === 0 ? null : <br />}
      <span style={{ fontSize: '12px', color: 'var(--cp-soft)' }}>
        {partes.map((p, i) => (
          <span key={i}>
            {i > 0 && ' · '}
            {p}
          </span>
        ))}
      </span>
    </>
  );
}

function IconoListo({ listo }: { listo: boolean }) {
  if (listo) {
    return (
      <span
        role="img"
        aria-label="listo"
        title="Listo en su área"
        style={{ display: 'inline-flex', color: VERDE_LISTO, flexShrink: 0, marginTop: 2 }}
      >
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
          <path
            d="M3 8.5l3 3 7-7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }
  return (
    <span
      role="img"
      aria-label="pendiente"
      title="Pendiente en su área"
      style={{ display: 'inline-flex', color: 'var(--cp-soft)', flexShrink: 0, marginTop: 2 }}
    >
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
        <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    </span>
  );
}

/** Casilla de 44 px por unidad: vacía, con el avance o con check verde cuando está completa. */
function CasillaUnidad({ listas, cantidad }: { listas: number; cantidad: number }) {
  const completa = listas >= cantidad;
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '28px',
        height: '28px',
        borderRadius: '8px',
        border: `2px solid ${completa ? VERDE_LISTO : 'var(--cp-soft)'}`,
        background: completa ? VERDE_LISTO : 'var(--cp-white)',
        color: completa ? '#FFFFFF' : 'var(--cp-navy)',
        fontWeight: 800,
        fontSize: '12px',
      }}
    >
      {completa ? (
        <svg width="16" height="16" viewBox="0 0 16 16">
          <path d="M3.5 8.5l3 3 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        listas
      )}
    </span>
  );
}

interface MarcarLinea {
  onTocar: () => void;
}

interface DespachoLinea {
  onDespachar: (unidades: number) => void;
}

function LineaFila({
  it,
  etiquetaArea,
  listo,
  marcar,
  despacho,
}: {
  it: LineaComanda;
  etiquetaArea?: string;
  listo?: boolean;
  marcar?: MarcarLinea;
  despacho?: DespachoLinea;
}) {
  const listas = it.listas ?? (listo ? it.cantidad : 0);
  const despachadas = it.despachadas ?? 0;
  const completa = listas >= it.cantidad;
  const todoDespachado = it.cantidad > 0 && despachadas >= it.cantidad;
  const pendientesDespacho = Math.max(0, listas - despachadas);
  const atenuada = completa;

  return (
    <div
      data-testid={`linea-${it.id}`}
      data-completa={completa ? 'true' : 'false'}
      style={{
        display: 'flex',
        gap: '8px',
        alignItems: 'flex-start',
        opacity: atenuada || todoDespachado ? 0.6 : 1,
        ...(comboDeLinea(it) ? { borderLeft: `5px solid ${COLOR_COMBO.borde}`, paddingLeft: '6px' } : {}),
        ...(it.esRegalo ? { borderLeft: `5px solid ${COLOR_REGALO.borde}`, paddingLeft: '6px' } : {}),
        ...(it.paraLlevar ? { background: '#FFF1E6', borderLeft: '4px solid #E67929', borderRadius: '6px', padding: '2px 6px' } : {}),
      }}
    >
      {marcar && (
        <button
          type="button"
          onClick={marcar.onTocar}
          aria-label={
            completa
              ? `${it.nombre}: ${listas} de ${it.cantidad} listas. Tocar para volver a pendiente`
              : `${it.nombre}: ${listas} de ${it.cantidad} listas. Tocar para sumar una lista`
          }
          style={{
            minWidth: '44px',
            minHeight: '44px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: 0,
            background: 'transparent',
            padding: 0,
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <CasillaUnidad listas={listas} cantidad={it.cantidad} />
        </button>
      )}
      <span style={{ fontWeight: 800, color: 'var(--cp-navy)' }}>{it.cantidad}×</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span
          style={{
            fontWeight: 700,
            color: todoDespachado ? 'var(--cp-soft)' : 'var(--cp-navy)',
            textDecoration: todoDespachado ? 'line-through' : undefined,
          }}
        >
          {it.nombre}
        </span>
        {comboDeLinea(it) && (
          <div>
            <InsigniaCombo nombre={comboDeLinea(it)!} />
          </div>
        )}
        {it.esRegalo && (
          <div>
            <InsigniaRegalo />
          </div>
        )}
        {it.cantidad > 1 && !todoDespachado && (
          <span
            data-testid="unidades-linea"
            style={{
              fontSize: '12px',
              fontWeight: 700,
              border: '1px solid var(--cp-soft)',
              borderRadius: '9999px',
              padding: '0 6px',
              color: 'var(--cp-navy)',
              marginLeft: '6px',
            }}
          >
            {`${listas} de ${it.cantidad}`}
          </span>
        )}
        {despachadas > 0 && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '12px',
              fontWeight: 700,
              color: todoDespachado ? VERDE_LISTO : 'var(--cp-soft)',
              marginLeft: '6px',
            }}
          >
            {todoDespachado && (
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16">
                <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
            {todoDespachado ? 'Despachado' : `${despachadas} de ${it.cantidad} despachados`}
          </span>
        )}
        {etiquetaArea && (
          <span
            style={{
              fontSize: '12px',
              fontWeight: 700,
              border: '1px solid var(--cp-soft)',
              borderRadius: '9999px',
              padding: '0 6px',
              color: 'var(--cp-soft)',
              marginLeft: '6px',
            }}
          >
            {etiquetaArea}
          </span>
        )}
        <DescripcionLinea it={it} />
      </span>
      {despacho && pendientesDespacho > 0 && (
        <button
          type="button"
          onClick={() => despacho.onDespachar(pendientesDespacho)}
          aria-label={`Despachar ${pendientesDespacho} de ${it.nombre}`}
          style={{
            minHeight: '44px',
            minWidth: '44px',
            padding: '0 12px',
            border: 0,
            borderRadius: '10px',
            background: 'var(--cp-navy)',
            color: 'var(--cp-white)',
            fontWeight: 800,
            fontSize: '13px',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          Despachar
        </button>
      )}
      {!marcar && listo !== undefined && <IconoListo listo={listo} />}
    </div>
  );
}

/**
 * Casilla de estado de un área: marcada con check si ya despejó, en blanco si falta.
 */
function CasillaArea({ listo }: { listo: boolean }) {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" style={{ flexShrink: 0 }}>
      <rect
        x="1.5"
        y="1.5"
        width="13"
        height="13"
        rx="3"
        fill={listo ? VERDE_LISTO : 'none'}
        stroke={listo ? VERDE_LISTO : 'var(--cp-soft)'}
        strokeWidth="1.8"
      />
      {listo && (
        <path
          d="M4 8.5l2.6 2.6 5.4-5.4"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

/**
 * Franja con una casilla por área del pedido. El área de la pantalla (vista de área) va resaltada.
 */
export function EstadoAreas({ comanda, areaActual }: { comanda: Comanda; areaActual?: string }) {
  if (!comanda.areas || comanda.areas.length === 0) return null;
  return (
    <div
      aria-label="Estado por área"
      style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}
    >
      {comanda.areas.map((area) => {
        const esActual = area.areaId === areaActual;
        return (
          <span
            key={area.areaId}
            role="img"
            aria-label={`${area.areaNombre}: ${area.despejada ? 'lista' : 'falta'}`}
            data-testid={`estado-area-${area.areaId}`}
            data-despejada={area.despejada ? 'true' : 'false'}
            data-actual={esActual ? 'true' : 'false'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: '12px',
              fontWeight: esActual ? 800 : 600,
              color: 'var(--cp-navy)',
              border: esActual ? '1.5px solid var(--cp-navy)' : '1px solid var(--cp-line)',
              borderRadius: '9999px',
              padding: '2px 8px',
              background: esActual ? 'var(--cp-cream)' : 'transparent',
            }}
          >
            <CasillaArea listo={area.despejada} />
            {area.areaNombre}
          </span>
        );
      })}
    </div>
  );
}

/**
 * Un toque en la casilla: suma una unidad. Si la línea ya está completa, vuelve a lo que ya salió
 * (0 si nada salió; si ya despachó algo, eso queda). Quien la llama muestra «Deshacer».
 */
function tocarLinea(it: LineaComanda, alMarcar: (linea: LineaComanda, listas: number) => void) {
  const listas = it.listas ?? 0;
  if (listas >= it.cantidad) alMarcar(it, it.despachadas ?? 0);
  else alMarcar(it, listas + 1);
}

/**
 * Líneas del pedido. En la vista de un área (soloArea) muestra solo sus líneas, con el check
 * de listo de esa área. Si el servidor trae las áreas del pedido, en la vista Todas se agrupan
 * por área (subtítulo pequeño) con un check por línea. Sin áreas (respuesta anterior), lista plana.
 */
export function LineasComanda({
  comanda,
  mostrarArea = true,
  soloArea = false,
  alMarcarUnidades,
  alDespacharLinea,
}: {
  comanda: Comanda;
  mostrarArea?: boolean;
  soloArea?: boolean;
  alMarcarUnidades?: (linea: LineaComanda, listas: number) => void;
  alDespacharLinea?: (linea: LineaComanda, unidades: number) => void;
}) {
  const areas = comanda.areas || [];
  const conAreas = areas.length > 0;
  if (soloArea || !conAreas) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {(comanda.lineas || []).map((it, idx) => (
          <LineaFila
            key={it.id || idx}
            it={it}
            etiquetaArea={mostrarArea ? it.area || comanda.areaNombre || undefined : undefined}
            listo={soloArea && conAreas ? comanda.despejada === true : undefined}
            marcar={
              alMarcarUnidades && !comanda.despejada
                ? { onTocar: () => tocarLinea(it, alMarcarUnidades) }
                : undefined
            }
          />
        ))}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {areas.map((area) => (
        <div
          key={area.areaId}
          data-testid={`area-pedido-${area.areaId}`}
          style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}
        >
          <div
            style={{
              fontSize: '11px',
              fontWeight: 700,
              color: 'var(--cp-soft)',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
            }}
          >
            {area.areaNombre}
          </div>
          {area.lineas.map((it, idx) => (
            <LineaFila
              key={it.id || idx}
              it={it}
              listo={area.despejada}
              despacho={
                alDespacharLinea ? { onDespachar: (unidades) => alDespacharLinea(it, unidades) } : undefined
              }
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function ComandaTarjeta({
  comanda,
  onDespejar,
  despejando = false,
  soloLectura = false,
  mostrarArea = true,
  soloArea = false,
  alMarcarUnidades,
  puedeDespachar = false,
  alDespacharLinea,
  alDespacharTodo,
  alDeshacerSalida,
  enGrupo,
  alto,
}: ComandaTarjetaProps) {
  // Color de urgencia de la franja superior (el mismo umbral que la pastilla de tiempo)
  const colorUrgencia = useTiempoEnVivo(comanda.espera_desde ?? comanda.creado_en, comanda.minutos ?? 0, comanda.umbrales).color;
  // Última línea que se completó: se puede deshacer unos segundos (vuelve a su cantidad anterior)
  const [deshacer, setDeshacer] = useState<{ linea: LineaComanda; previas: number } | null>(null);
  useEffect(() => {
    if (!deshacer) return;
    const t = setTimeout(() => setDeshacer(null), SEGUNDOS_DESHACER * 1000);
    return () => clearTimeout(t);
  }, [deshacer]);

  // Combos presentes en el pedido (sin repetir): la franja morada los nombra bajo la cabecera
  const nombresCombo = Array.from(
    new Set(
      [...(comanda.lineas || []), ...(comanda.areas || []).flatMap((a) => a.lineas || [])]
        .map(comboDeLinea)
        .filter((n): n is string => !!n),
    ),
  );

  const despejada = comanda.despejada === true;
  const faltan = areasQueFaltan(comanda);

  return (
    <div
      data-testid={`comanda-${comanda.codigo || comanda.ticket}`}
      data-despejada={despejada ? 'true' : 'false'}
      style={{
        background: despejada ? '#F3F6F4' : 'var(--cp-white)',
        border: despejada ? `1.5px solid ${VERDE_LISTO}` : '1.5px solid var(--cp-line)',
        borderRadius: '12px',
        padding: '10px',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        fontFamily: 'Montserrat, system-ui, sans-serif',
        boxSizing: 'border-box',
        boxShadow: '0 2px 8px rgba(11, 44, 62, 0.05)',
        width: '100%',
        overflow: 'hidden',
        ...(alto ? { height: `${alto}px` } : {}),
      }}
    >
      {/* Franja de urgencia (azul en tiempo, naranja atención, roja urgente; verde si ya está lista) */}
      <div
        data-testid="barra-urgencia"
        data-color={despejada ? 'LISTA' : colorUrgencia}
        aria-hidden="true"
        style={{
          margin: '-10px -10px 2px',
          height: '6px',
          flex: 'none',
          background: despejada ? VERDE_LISTO : colorUrgencia === 'ROJO' ? '#C73E2A' : colorUrgencia === 'NARANJA' ? 'var(--cp-orange)' : '#2C7FA3',
        }}
      />
      {enGrupo ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <strong data-testid="comanda-etiqueta-parte" style={{ fontSize: '13px', fontWeight: 900, textTransform: 'uppercase', color: comanda.extraDe ? 'var(--cp-rust)' : 'var(--cp-navy)' }}>{enGrupo}</strong>
          <span data-testid="comanda-codigo" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--cp-soft)' }}>{comanda.ticket || comanda.codigo}</span>
          <span style={{ marginLeft: 'auto' }}>
            <TiempoEspera desde={comanda.espera_desde ?? comanda.creado_en} minutosRespaldo={comanda.minutos ?? 0} umbrales={comanda.umbrales} />
          </span>
        </div>
      ) : (
        <>
          <CabeceraPedido
            modalidad={comanda.modalidad}
            numeroDia={comanda.numeroDia}
            nombre={comanda.cliente}
            codigo={comanda.ticket || comanda.codigo}
            mesa={textoMesa({ modalidad: comanda.modalidad, mesa: comanda.mesa, enEsperaMesa: comanda.enEsperaMesa })}
            enEsperaMesa={comanda.enEsperaMesa}
            extraDe={comanda.extraDe}
            derecha={
              <TiempoEspera
                desde={comanda.espera_desde ?? comanda.creado_en}
                minutosRespaldo={comanda.minutos ?? 0}
                umbrales={comanda.umbrales}
              />
            }
          />
          {nombresCombo.length > 0 && (
            <div
              data-testid="aviso-combo"
              style={{
                background: '#F1EAFB',
                border: `2px solid ${COLOR_COMBO.borde}`,
                borderRadius: '10px',
                padding: '4px 8px',
                fontSize: '13px',
                fontWeight: 800,
                color: COLOR_COMBO.texto,
              }}
            >
              🎁 Incluye combo: {nombresCombo.join(', ')}
            </div>
          )}
        </>
      )}

      {despejada && (
        <div
          role="status"
          data-testid="aviso-area-lista"
          style={{
            border: `1.5px solid ${VERDE_LISTO}`,
            borderRadius: '10px',
            padding: '6px 8px',
            fontSize: '12px',
            fontWeight: 700,
            color: 'var(--cp-navy)',
          }}
        >
          Tu área ya está lista
          {faltan.length > 0 ? `, falta: ${faltan.join(', ')}` : ''}
        </div>
      )}

      {despejada && alDeshacerSalida && (
        <div
          role="status"
          data-testid="deshacer-salida"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            border: '1.5px solid var(--cp-soft)',
            borderRadius: '10px',
            padding: '4px 8px',
            fontSize: '13px',
            fontWeight: 700,
            color: 'var(--cp-navy)',
          }}
        >
          <span>Sale de la pantalla en unos segundos</span>
          <button
            type="button"
            onClick={alDeshacerSalida}
            style={{
              minHeight: '44px',
              minWidth: '44px',
              padding: '0 12px',
              border: '1.5px solid var(--cp-navy)',
              borderRadius: '10px',
              background: 'var(--cp-white)',
              color: 'var(--cp-navy)',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Deshacer
          </button>
        </div>
      )}

      {deshacer && alMarcarUnidades && (
        <div
          role="status"
          data-testid="deshacer-unidades"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            border: '1.5px solid var(--cp-soft)',
            borderRadius: '10px',
            padding: '4px 8px',
            fontSize: '13px',
            fontWeight: 700,
            color: 'var(--cp-navy)',
          }}
        >
          <span>{`${deshacer.linea.nombre}: vuelve a pendiente`}</span>
          <button
            type="button"
            onClick={() => {
              alMarcarUnidades(deshacer.linea, deshacer.previas);
              setDeshacer(null);
            }}
            style={{
              minHeight: '44px',
              minWidth: '44px',
              padding: '0 12px',
              border: '1.5px solid var(--cp-navy)',
              borderRadius: '10px',
              background: 'var(--cp-white)',
              color: 'var(--cp-navy)',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Deshacer
          </button>
        </div>
      )}

      {comanda.nota && (
        <div
          data-testid="comanda-nota"
          style={{
            ...(alto ? { maxHeight: '96px', overflowY: 'auto', flex: 'none' } : {}),
            background: '#FFF3C4',
            border: '2px solid #D99E39',
            borderRadius: '10px',
            padding: '4px 8px',
            display: 'flex',
            flexDirection: 'column',
            gap: '0',
          }}
        >
          <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--cp-navy)' }}>NOTA DEL CLIENTE</span>
          <span style={{ fontSize: '16px', fontWeight: 700, color: 'var(--cp-navy)', overflowWrap: 'anywhere' }}>
            {comanda.nota}
          </span>
        </div>
      )}

      {(() => {
        const todas = comanda.lineas ?? [];
        const tot = todas.reduce((a, l) => a + (l.cantidad || 0), 0);
        const hechas = todas.reduce((a, l) => a + Math.min(l.listas ?? 0, l.cantidad || 0), 0);
        const pct = tot > 0 ? Math.round((hechas / tot) * 100) : 0;
        return (
          <div
            data-testid="progreso-comanda"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            title={`${hechas} de ${tot} unidades listas`}
            style={{ position: 'relative', height: '20px', flex: 'none', borderRadius: '9999px', background: 'var(--cp-line)', overflow: 'hidden' }}
          >
            <div style={{ height: '100%', width: `${pct}%`, background: VERDE_LISTO, transition: 'width .3s' }} />
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 10px', fontSize: '12px', fontWeight: 900, color: 'var(--cp-navy)', textShadow: '0 0 3px #fff, 0 0 3px #fff' }}>
              <span>{hechas} de {tot} listas</span>
              <span>{pct}%</span>
            </div>
          </div>
        );
      })()}

      <div data-testid="lineas-scroll" style={alto ? { flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', paddingRight: '2px' } : undefined}>
      <LineasComanda
        comanda={comanda}
        mostrarArea={mostrarArea}
        soloArea={soloArea}
        alMarcarUnidades={
          alMarcarUnidades
            ? (linea, listas) => {
                const previas = linea.listas ?? 0;
                // Una línea completa que vuelve a pendiente se puede deshacer unos segundos
                if (previas >= linea.cantidad && listas < previas) setDeshacer({ linea, previas });
                alMarcarUnidades(linea, listas);
              }
            : undefined
        }
        alDespacharLinea={puedeDespachar && comanda.modalidad?.toUpperCase() !== 'DELIVERY' ? alDespacharLinea : undefined}
      />
      </div>

      {puedeDespachar &&
        alDespacharTodo &&
        comanda.modalidad?.toUpperCase() !== 'DELIVERY' &&
        (comanda.areas ?? []).some((a) => a.lineas.some((l) => (l.listas ?? 0) > (l.despachadas ?? 0))) && (
          <button
            type="button"
            onClick={() => alDespacharTodo(comanda)}
            style={{
              minHeight: '44px',
              border: '1.5px solid var(--cp-navy)',
              borderRadius: '12px',
              background: 'var(--cp-white)',
              color: 'var(--cp-navy)',
              fontWeight: 800,
              fontSize: '14px',
              cursor: 'pointer',
            }}
          >
            Despachar todo lo listo
          </button>
        )}

      {!soloLectura && onDespejar && !despejada && (
        <button
          type="button"
          disabled={despejando}
          onClick={() => onDespejar(comanda)}
          style={{
            minHeight: '44px',
            border: 0,
            borderRadius: '12px',
            background: 'var(--cp-orange)',
            color: 'var(--cp-navy)',
            fontWeight: 800,
            fontSize: '14px',
            cursor: 'pointer',
            }}
        >
          Listo todo
        </button>
      )}
    </div>
  );
}

/**
 * Cocina «Todas»: el pedido original y sus extras en UNA tarjeta. Cabecera única (cliente, código del original,
 * «+ N extras», mesa y modalidad) y una sección por pedido; cada sección es una ComandaTarjeta normal (mismas acciones por línea).
 */
export function ComandaGrupo({ grupo, pintarParte }: { grupo: GrupoCuenta<Comanda>; pintarParte: (c: Comanda, etiqueta: string) => ReactNode }) {
  const c = grupo.principal;
  const nExtras = grupo.partes.length - 1;
  return (
    <div
      data-testid={`cuenta-${c.pedidoId}`}
      aria-label={`Pedido ${c.codigo} con ${nExtras} ${nExtras === 1 ? 'extra' : 'extras'}`}
      style={{ background: 'var(--cp-cream)', border: '2px solid var(--cp-navy)', borderRadius: '14px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px', width: '100%', boxSizing: 'border-box', fontFamily: 'Montserrat, system-ui, sans-serif' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <strong data-testid="cuenta-codigo" style={{ fontSize: '18px', fontWeight: 900, color: 'var(--cp-navy)' }}>{c.cliente || c.codigo}</strong>
        {c.cliente && <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--cp-soft)' }}>{c.codigo}</span>}
        <span data-testid="cuenta-extras" style={{ fontSize: '13px', fontWeight: 800, padding: '3px 10px', borderRadius: '9999px', background: '#FFE08A', border: '2px solid #D99E39', color: 'var(--cp-navy)' }}>
          + {nExtras} {nExtras === 1 ? 'extra' : 'extras'}
        </span>
      </div>
      <InsigniaMesa modalidad={c.modalidad} mesa={c.mesa} enEsperaMesa={c.enEsperaMesa} />
      {grupo.partes.map((x, i) => pintarParte(x, etiquetaParte(x, i)))}
    </div>
  );
}
