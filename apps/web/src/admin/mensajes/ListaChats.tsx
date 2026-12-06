import React from 'react';
import { horaHasta } from './BloqueoSpam';
import { horaListaChat } from './fechasChat';
import { diaDeChat, encabezadoDia, FiltroDia, textoVacioDia } from './diasBandeja';
import { MenuFilaChat } from './MenuFilaChat';
import { InsigniaPos } from './InsigniaPos';
import { InsigniaCumpleHoy } from '../../comun/InsigniaCumpleHoy';
import { ChatResumen, FiltroChat, FiltroPos, RespuestaListarChats } from './mensajesTipos';
import { SIN_RESPUESTA_MIN_VISIBLE, obtenerColorAvatar, obtenerIniciales } from './utilidadesChat';

export interface ListaChatsProps {
  controles?: React.ReactNode;
  conteos: RespuestaListarChats['conteos'];
  busqueda: string;
  onBuscar: (texto: string) => void;
  filtro: FiltroChat;
  onFiltro: (filtro: FiltroChat) => void;
  /** Filtro del punto de venta (opcional): faltan procesar / ya procesados. */
  pos?: FiltroPos | null;
  onPos?: (pos: FiltroPos | null) => void;
  soloBloqueados: boolean;
  onToggleSoloBloqueados: () => void;
  cargando: boolean;
  chats: ChatResumen[];
  chatSeleccionadoId: string | null;
  onSeleccionar: (id: string) => void;
  onMarcarNoVisto?: (id: string) => void;
  onMarcarVisto?: (id: string) => void;
  /** Check de cada fila: marca el chat como atendido sin abrirlo. */
  onAtendido?: (id: string, nombre: string) => void;
  /** En «Atendidos», el mismo botón devuelve el chat a «Por atender». */
  onVolverPorAtender?: (id: string, nombre: string) => void;
  /** Filtro por día (solo cuando la pestaña tiene chats de días anteriores). */
  dia?: FiltroDia;
  onDia?: (dia: FiltroDia) => void;
  dias?: { hoy: number; ayer: number; manana: number; anteriores: number; total: number } | null;
  /** La lista llega por páginas: «Cargar más» pide la siguiente. */
  hayMas?: boolean;
  cargandoMas?: boolean;
  onCargarMas?: () => void;
  /** Party de quien usa el panel: el filtro rápido «Míos» compara contra `tomadoPorParty`. */
  miPartyId?: string | null;
}

/** Filtros rápidos tipo WhatsApp Business: se combinan entre sí y con la pestaña actual (sobre los chats ya cargados). */
export type FiltroRapido = 'noLeidos' | 'conPedido' | 'esperando' | 'mios';
export const FILTROS_RAPIDOS: { id: FiltroRapido; texto: string }[] = [
  { id: 'noLeidos', texto: 'No leídos' },
  { id: 'conPedido', texto: 'Con pedido hoy' },
  { id: 'esperando', texto: 'Esperando respuesta' },
  { id: 'mios', texto: 'Míos' },
];
export function pasaRapido(c: ChatResumen, f: FiltroRapido, miPartyId?: string | null): boolean {
  if (f === 'noLeidos') return c.sinLeer > 0 || Boolean(c.marcadoNoVisto);
  if (f === 'conPedido') return !!c.pos && c.pos.estado !== 'SIN_PEDIDO';
  if (f === 'esperando') return Boolean(c.porResponder);
  return !!miPartyId && c.tomadoPorParty === miPartyId;
}

/** Checks del último mensaje nuestro: ✓ enviado, ✓✓ entregado, ✓✓ azul leído. Sin dato de estado, solo ✓. */
function checksDe(estado?: string | null): { simbolo: string; etiqueta: string } | null {
  if (estado === 'LEIDO') return { simbolo: '✓✓', etiqueta: 'Leído' };
  if (estado === 'ENTREGADO') return { simbolo: '✓✓', etiqueta: 'Entregado' };
  if (estado === 'FALLIDO' || estado === 'REVISAR') return { simbolo: '!', etiqueta: 'No se pudo enviar' };
  if (estado === 'ENCOLADO' || estado === 'ENVIANDO') return { simbolo: '🕓', etiqueta: 'Enviando' };
  return { simbolo: '✓', etiqueta: 'Enviado' };
}

const ROJO = { background: '#A3261A', borderColor: '#A3261A', color: '#FFFFFF' } as const;
/** Alertas útiles de la fila, de más a menos importante; la lista muestra 2 y el resto va en el title. */
function alertasDeFila(c: ChatResumen, espera: number | null) {
  const a: { id: string; texto: string; estilo?: React.CSSProperties }[] = [];
  if (espera !== null) a.push({ id: 'esperando', texto: `Esperando ${espera < 1 ? 'ahora' : textoTiempoEspera(espera)}`, estilo: espera >= 15 ? ROJO : undefined });
  if (c.bloqueoSpam?.activo && !(c.bloqueoSpam.hastaEn && new Date(c.bloqueoSpam.hastaEn).getTime() <= Date.now())) {
    const h = horaHasta(c.bloqueoSpam.hastaEn);
    a.push({ id: 'bloqueo-spam', texto: `Spam${h ? ` · hasta ${h}` : ''}`, estilo: { background: '#FFE0A3', borderColor: '#E9A93B', color: '#7A4A00' } });
  }
  if (c.numeroBloqueado || c.numeroPropio) {
    a.push({ id: 'numero-bloqueado', texto: c.numeroPropio ? 'Número del negocio' : 'Número bloqueado', estilo: { background: '#F6D5CB', borderColor: '#B2500F', color: '#7A2E0A' } });
  }
  if (c.volvioAEscribir) a.push({ id: 'volvio', texto: 'Volvió a escribir', estilo: { background: '#FDE8D3', borderColor: '#E67929', color: '#6B2F00' } });
  if (c.porReprogramar) a.push({ id: 'reprogramar', texto: 'Por reprogramar' });
  if (c.urgente) a.push({ id: 'urgente', texto: 'Urgente', estilo: { background: '#F8C9C9', color: '#7A1A12' } });
  return a;
}

/** «12 min», «2 h 5 min»: tiempo que lleva esperando el cliente. */
export function textoTiempoEspera(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Columna izquierda: buscador, filtros y una fila compacta por chat. */
export function ListaChats({
  controles,
  conteos,
  busqueda,
  onBuscar,
  filtro,
  onFiltro,
  pos = null,
  onPos,
  soloBloqueados,
  onToggleSoloBloqueados,
  cargando,
  chats,
  chatSeleccionadoId,
  onSeleccionar,
  onMarcarNoVisto,
  onMarcarVisto,
  onAtendido,
  onVolverPorAtender,
  dia = 'todos',
  onDia,
  dias = null,
  hayMas = false,
  cargandoMas = false,
  onCargarMas,
  miPartyId = null,
}: ListaChatsProps) {
  const [rapidos, setRapidos] = React.useState<FiltroRapido[]>([]);
  const visibles = React.useMemo(() => (rapidos.length ? chats.filter((c) => rapidos.every((f) => pasaRapido(c, f, miPartyId))) : chats), [chats, rapidos, miPartyId]);
  const pendientes = conteos.atender;
  const sinVerTotal = conteos.sinVer ?? 0;
  const [panelAbierto, setPanelAbierto] = React.useState(false);
  const cabRef = React.useRef<HTMLDivElement>(null);
  const botonFiltrosRef = React.useRef<HTMLButtonElement>(null);
  const pestanasRef = React.useRef<HTMLDivElement>(null);
  // Con mouse la rueda solo mueve en vertical: sobre las pestañas la convertimos en desplazamiento lateral (solo si hay desborde)
  React.useEffect(() => {
    const el = pestanasRef.current;
    if (!el) return;
    const alRodar = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener('wheel', alRodar, { passive: false });
    return () => el.removeEventListener('wheel', alRodar);
  }, []);
  const hayDias = Boolean(dias && onDia);
  const diaActivo = hayDias && dia !== 'hoy';
  const posActivo = Boolean(onPos) && pos !== null;
  const nFiltros = (diaActivo ? 1 : 0) + (posActivo ? 1 : 0);
  const textoDia = (d: FiltroDia) =>
    d === 'hoy' ? 'Hoy' : d === 'ayer' ? 'Ayer' : d === 'manana' ? 'Mañana' : d === 'todos' ? 'Todos' : d.split('-').reverse().join('/');
  const textoPos = pos === 'faltan' ? 'faltan procesar' : 'ya procesados';

  // Cierra con Escape (devuelve el foco al botón) y al tocar fuera del encabezado.
  React.useEffect(() => {
    if (!panelAbierto) return;
    const alTeclado = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPanelAbierto(false);
        botonFiltrosRef.current?.focus();
      }
    };
    const alTocar = (e: Event) => {
      if (cabRef.current && !cabRef.current.contains(e.target as Node)) setPanelAbierto(false);
    };
    document.addEventListener('keydown', alTeclado);
    document.addEventListener('mousedown', alTocar);
    document.addEventListener('touchstart', alTocar);
    return () => {
      document.removeEventListener('keydown', alTeclado);
      document.removeEventListener('mousedown', alTocar);
      document.removeEventListener('touchstart', alTocar);
    };
  }, [panelAbierto]);

  const limpiarFiltros = () => {
    if (onDia) onDia('hoy');
    if (onPos) onPos(null);
  };
  const hayFiltros = hayDias || Boolean(onPos);

  return (
    <aside className="msg-lista" aria-label="Lista de chats">
      <div className="msg-cab" ref={cabRef} data-testid="cabecera-compacta">
        <div className="msg-cab-fila">
          <h2 className="msg-title msg-solo-lectores">Chats</h2>
          <div className="msg-cab-controles">{controles}</div>
          {hayFiltros && (
            <button
              ref={botonFiltrosRef}
              type="button"
              className="msg-filtros-btn"
              data-testid="boton-filtros"
              aria-expanded={panelAbierto}
              aria-controls="msg-panel-filtros"
              aria-label={nFiltros > 0 ? `Filtros, ${nFiltros} ${nFiltros === 1 ? 'activo' : 'activos'}` : 'Filtros'}
              onClick={() => setPanelAbierto((v) => !v)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M4 6h16M7 12h10M10 18h4" />
              </svg>
              <span>Filtros</span>
              {nFiltros > 0 && (
                <span className="msg-filtros-badge" data-testid="badge-filtros" aria-hidden="true">
                  {nFiltros}
                </span>
              )}
            </button>
          )}
        </div>

        <div className="msg-buscar">
          <input
            type="text"
            placeholder="Buscar un chat o un celular"
            aria-label="Buscar un chat"
            value={busqueda}
            onChange={(e) => onBuscar(e.target.value)}
          />
          <span className="msg-sub" data-al-dia={pendientes === 0 ? '1' : '0'}>
            <span className="msg-punto" aria-hidden="true" />
            {pendientes === 0 ? 'Todo al día' : `${pendientes} por atender`}
            {sinVerTotal > 0 && (
              <>
                {' · '}
                <span className="msg-sin-ver-total" data-testid="total-sin-ver" role="status">
                  {sinVerTotal} sin ver
                </span>
              </>
            )}
          </span>
        </div>

        {panelAbierto && hayFiltros && (
          <div className="msg-panel-filtros" id="msg-panel-filtros" role="group" aria-label="Filtros de la bandeja" data-testid="panel-filtros">
            {dias && onDia && (
              <section className="msg-panel-sec">
                <h3>Día</h3>
                <div className="msg-panel-chips" role="group" aria-label="Filtrar por día">
                  {(
                    [
                      ['hoy', 'Hoy', dias.hoy],
                      ['ayer', 'Ayer', dias.ayer],
                      ['manana', 'Mañana', dias.manana],
                      ['todos', 'Todos', dias.total],
                    ] as const
                  ).map(([id, label, n]) => (
                    <button
                      key={id}
                      type="button"
                      className="msg-tab msg-tab-dia"
                      aria-pressed={dia === id}
                      aria-label={`${label}: ${n} ${n === 1 ? 'chat' : 'chats'}`}
                      onClick={() => onDia(id)}
                    >
                      {label} <b>{n}</b>
                    </button>
                  ))}
                  <input
                    type="date"
                    className="msg-dia-fecha"
                    aria-label="Elegir fecha"
                    title="Elegir fecha"
                    value={/^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : ''}
                    onChange={(e) => onDia(e.target.value || 'todos')}
                  />
                </div>
              </section>
            )}
            {onPos && (
              <section className="msg-panel-sec">
                <h3>Punto de venta</h3>
                <div className="msg-panel-chips" role="group" aria-label="Punto de venta">
                  {([
                    ['faltan', `Faltan procesar${conteos.faltanProcesar ? ` (${conteos.faltanProcesar})` : ''}`],
                    ['procesados', 'Ya procesados'],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className="msg-tab"
                      aria-pressed={pos === id}
                      onClick={() => onPos(pos === id ? null : id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </section>
            )}
            <button type="button" className="msg-link msg-limpiar" data-testid="limpiar-filtros" onClick={limpiarFiltros}>
              Limpiar filtros
            </button>
          </div>
        )}
      </div>

      <div ref={pestanasRef} className="msg-tabs" role="group" aria-label="Filtrar chats" data-testid="pestanas">
        {[
          // Decisión del dueño (20/11): solo dos pestañas; «Atendidos» son los archivados
          { id: 'todos', label: 'Todos', count: conteos.todos },
          { id: 'atendidos', label: 'Atendidos', count: conteos.atendidos },
        ].map((tab) => {
          const activa = filtro === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className="msg-tab msg-tab-principal"
              aria-pressed={activa}
              data-pendiente={(tab.id === 'atender' || tab.id === 'responder') && tab.count > 0 ? '1' : '0'}
              onClick={() => onFiltro(tab.id as FiltroChat)}
            >
              {tab.label} <b>{tab.count}</b>
            </button>
          );
        })}
        {((conteos.bloqueadosSpam ?? 0) > 0 || soloBloqueados) && (
          <button
            type="button"
            className="msg-tab msg-tab-principal msg-tab-spam"
            aria-pressed={soloBloqueados}
            data-testid="filtro-bloqueados-spam"
            onClick={onToggleSoloBloqueados}
          >
            Bloqueados por spam ({conteos.bloqueadosSpam})
          </button>
        )}
      </div>

      <div className="msg-rapidos" role="group" aria-label="Filtros rápidos" data-testid="filtros-rapidos">
        {FILTROS_RAPIDOS.map((f) => (
          <button
            key={f.id}
            type="button"
            className="msg-rapido"
            aria-pressed={rapidos.includes(f.id)}
            data-testid={`rapido-${f.id}`}
            onClick={() => setRapidos((r) => (r.includes(f.id) ? r.filter((x) => x !== f.id) : [...r, f.id]))}
          >
            {f.texto}
          </button>
        ))}
      </div>

      {(diaActivo || posActivo) && (
        <div className="msg-activos" data-testid="filtros-activos" aria-label="Filtros activos">
          {diaActivo && (
            <button type="button" className="msg-chip-activo" aria-label={`Quitar filtro Día: ${textoDia(dia)}`} onClick={() => onDia?.('hoy')}>
              Día: {textoDia(dia)} <span aria-hidden="true">✕</span>
            </button>
          )}
          {posActivo && (
            <button type="button" className="msg-chip-activo" aria-label={`Quitar filtro POS: ${textoPos}`} onClick={() => onPos?.(null)}>
              POS: {textoPos} <span aria-hidden="true">✕</span>
            </button>
          )}
        </div>
      )}
      {dias && onDia && dia === 'hoy' && dias.anteriores > 0 && (
        <button type="button" className="msg-aviso-anteriores" data-testid="aviso-anteriores" onClick={() => onDia('todos')}>
          {dias.anteriores} de días anteriores {filtro === 'atendidos' ? 'archivados' : 'sin atender'} · Ver
        </button>
      )}

      {cargando ? (
        <div className="msg-vacio">Cargando conversaciones...</div>
      ) : visibles.length === 0 ? (
        <div className="msg-vacio" data-testid="vacio-lista">
          {rapidos.length > 0 && chats.length > 0
            ? 'Ningún chat cumple los filtros rápidos.'
            : dias && onDia && dia !== 'todos' && dia !== 'hoy' && !busqueda
            ? `${textoVacioDia(dia)}.`
            : filtro === 'atender' && !busqueda
              ? 'Todo al día: no hay chats por atender.'
              : 'No hay conversaciones en esta pestaña.'}
          {dias && onDia && dia !== 'hoy' && dia !== 'todos' && (
            <>
              {' '}
              <button type="button" className="msg-link" data-testid="volver-hoy" onClick={() => onDia('hoy')}>
                Volver a Hoy
              </button>
            </>
          )}
          {dias && onDia && dia !== 'todos' && dias.total > 0 && (
            <>
              {' '}
              <button type="button" className="msg-link" onClick={() => onDia('todos')}>
                Ver todos los días ({dias.total})
              </button>
            </>
          )}
        </div>
      ) : (
        <ul className="msg-filas" aria-label="Conversaciones">
          {visibles.map((c, i) => {
            const diaFila = dias ? diaDeChat(c) : '';
            const nuevoDia = dias && (i === 0 || diaDeChat(visibles[i - 1]) !== diaFila);
            const seleccionado = c.id === chatSeleccionadoId;
            const sinVer = c.sinLeer > 0 || Boolean(c.marcadoNoVisto);
            const espera = c.porResponder || (c.sinRespuestaMin ?? 0) >= SIN_RESPUESTA_MIN_VISIBLE ? c.sinRespuestaMin ?? null : null;
            const alertas = alertasDeFila(c, espera);
            const visiblesChips = alertas.slice(0, 2);
            const ocultas = alertas.slice(2).map((x) => x.texto).join(' · ');
            const checks = checksDe(c.ultimoEstado);
            return (
              <React.Fragment key={c.id}>
              {nuevoDia && (
                <li className="msg-encabezado-dia" role="presentation" data-testid={`dia-${diaFila}`}>
                  {encabezadoDia(diaFila)} · {visibles.filter((x) => diaDeChat(x) === diaFila).length}
                </li>
              )}
              <li className="msg-li-fila">
                <button
                  type="button"
                  className="msg-fila"
                  data-sin-ver={sinVer ? '1' : '0'}
                  data-por-responder={c.porResponder ? '1' : '0'}
                  aria-current={seleccionado ? 'true' : undefined}
                  onClick={() => onSeleccionar(c.id)}
                >
                  <span className="msg-av" aria-hidden="true" style={{ background: obtenerColorAvatar(c.id) }}>
                    {obtenerIniciales(c.nombre)}
                  </span>
                  <span className="msg-fila-cuerpo">
                    <span className="msg-fila-l1">
                      <span className="msg-nombre" style={c.porResponder || sinVer ? { fontWeight: 800 } : undefined}>{c.nombre}</span>
                      <span className={c.sinLeer > 0 ? 'msg-hora msg-hora-nueva' : 'msg-hora'} data-testid={`hora-${c.id}`}>{c.fecha ? horaListaChat(c.fecha) : c.hora}</span>
                    </span>
                    <span className="msg-fila-l2">
                      <span className="msg-vista" data-testid={`vista-${c.id}`} title={c.ultimo} style={c.porResponder || sinVer ? { fontWeight: 700, color: 'inherit' } : undefined}>
                        {c.ultimoAutor && checks && (
                          <span className="msg-checks" data-estado={c.ultimoEstado ?? ''} aria-label={checks.etiqueta} title={checks.etiqueta}>
                            {checks.simbolo}{' '}
                          </span>
                        )}
                        {c.ultimoAutor ? `${c.ultimoAutor}: ` : ''}
                        {c.ultimo}
                      </span>
                      {c.sinLeer > 0 ? (
                        <span
                          className="msg-sin-leer"
                          data-testid={`sin-leer-${c.id}`}
                          role="status"
                          aria-label={`${c.sinLeer} ${c.sinLeer === 1 ? 'mensaje sin ver' : 'mensajes sin ver'}`}
                        >
                          {c.sinLeer}
                        </span>
                      ) : c.marcadoNoVisto ? (
                        <span className="msg-sin-leer msg-sin-leer-punto" data-testid={`no-visto-${c.id}`} role="status" aria-label="Marcado como no visto" title="No visto">
                          ●
                        </span>
                      ) : null}
                    </span>
                    {(visiblesChips.length > 0 || c.pos || c.cumpleHoy || c.cumpleEnDias) && (
                      <span className="msg-chips" title={ocultas || undefined}>
                        <InsigniaCumpleHoy visible={c.cumpleHoy} enDias={c.cumpleEnDias} id={c.id} />
                        <InsigniaPos pos={c.pos} id={c.id} />
                        {visiblesChips.map((x) => (
                          <span key={x.id} className="msg-chip" data-testid={`${x.id}-${c.id}`} style={x.estilo} title={x.texto}>
                            {x.texto}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                </button>
                {c.estado === 'atendido' ? (
                  onVolverPorAtender && (
                    <button
                      type="button"
                      className="msg-check msg-check-hecho"
                      aria-label="Volver a Por atender"
                      title={`Volver a Por atender el chat de ${c.nombre}`}
                      data-testid={`check-${c.id}`}
                      onClick={() => onVolverPorAtender(c.id, c.nombre)}
                    >
                      <span aria-hidden="true">✓</span>
                    </button>
                  )
                ) : (
                  onAtendido && (
                    <button
                      type="button"
                      className="msg-check"
                      aria-label="Marcar como atendido"
                      title={`Marcar como atendido el chat de ${c.nombre}`}
                      data-testid={`check-${c.id}`}
                      onClick={() => onAtendido(c.id, c.nombre)}
                    >
                      <span aria-hidden="true">✓</span>
                    </button>
                  )
                )}
                {onMarcarNoVisto && onMarcarVisto && (
                  <MenuFilaChat
                    nombre={c.nombre}
                    sinVer={sinVer}
                    onMarcarNoVisto={() => onMarcarNoVisto(c.id)}
                    onMarcarVisto={() => onMarcarVisto(c.id)}
                  />
                )}
              </li>
              </React.Fragment>
            );
          })}
          {hayMas && onCargarMas && (
            <li className="msg-li-fila" style={{ justifyContent: 'center', padding: '8px' }}>
              <button type="button" className="msg-btn" data-testid="cargar-mas-chats" disabled={cargandoMas} onClick={onCargarMas}>
                {cargandoMas ? 'Cargando…' : 'Cargar más chats'}
              </button>
            </li>
          )}
        </ul>
      )}
    </aside>
  );
}
