import { totalDe } from './resumenDia';
import { memo } from 'react';
import { montoPorCobrar, type Pedido } from './pedidosApi';
import { PastillaEspera } from './PastillaEspera';
import { IconoCanal, claveCanal, claveModalidad, textoMesa } from './InsigniaModalidad';
import { CabeceraPedido } from './CabeceraPedido';
import { fechaSiNoEsHoy, mesaTexto } from './columnasCaja';
import { MARCA_FALTA_UBICACION, deliverySinUbicacion } from './ubicacionDelivery';
import { canalLabel, ChipCobroMozo } from './PedidosAdminView';
import { InsigniaDireccionEditada } from './InsigniaDireccionEditada';
import { InsigniaCambioCobro } from './PanelCambioCobro';
import { BotonCambiarPago } from './CambiarPago';
import { FranjaCumpleHoy, InsigniaCumpleHoy } from '../../comun/InsigniaCumpleHoy';
import { EtiquetaCajaCerrada } from './BannerCajaCerrada';
import { esCerrado, estadoVisual } from './estadosCaja';
import type { AccionCaja } from './accionesCaja';
import { ReimprimirPedido } from './ReimprimirPedido';
import { itemsCaja, textoDetalle, MAX_PRODUCTOS_TARJETA, type ItemCaja } from './detalleCaja';
import { AccionesComerLocal } from '../salon/componentes/AccionesComerLocal';
import { BloqueEncargoTarjeta, ChipProgramado } from './ProgramadoInfo';
import { esCargoLibre } from './ModalCargoLibre';
import { ChipParaLlevar, ResumenParaLlevar, modalidadPermiteParaLlevar } from './paraLlevar';
import { EtiquetaEsperaPagoEnLinea, TITULO_ESPERA_PAGO_EN_LINEA, esperaPagoEnLinea } from './EsperaPagoEnLinea';
import { MotivoAnulacion } from './MotivoAnulacion';

const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' });

/** Nombre del cliente (es lo único que se acorta); la mesa va en su propia insignia. */
export function NombreCliente({ pedido }: { pedido: Pick<Pedido, 'cliente_nombre' | 'clienteCumpleHoy' | 'clienteCumpleEnDias' | 'id'> }) {
  const nombre = pedido.cliente_nombre?.trim() || 'Cliente';
  return (
    <h3 className="cj-pc-nombre cj2-nombre" title={nombre}>
      {nombre}
      <InsigniaCumpleHoy visible={pedido.clienteCumpleHoy} enDias={pedido.clienteCumpleEnDias} id={`nombre-${pedido.id}`} />
    </h3>
  );
}

function chipPago(o: Pedido): { texto: string; clase: string; espera?: boolean } {
  const pag = String(o.pago_estado || '').toUpperCase();
  // Consumo del personal: se carga al crédito del trabajador, no se cobra en caja
  if (o.es_personal) return { texto: 'Crédito del personal', clase: 'info' };
  if (esperaPagoEnLinea(o)) return { texto: 'Esperando pago en línea (Culqi)', clase: 'info', espera: true };
  // Crédito del personal con delivery: los productos van a su crédito y solo el envío se cobra
  const credito = Number(o.monto_credito || 0);
  if (credito > 0 && pag !== 'PAGADO') return { texto: `Crédito S/ ${credito.toFixed(2)} · Por cobrar S/ ${montoPorCobrar(o).toFixed(2)}`, clase: 'pend' };
  if (pag === 'PAGADO') return { texto: Number(o.monto_credito || 0) > 0 ? `Pagado · Crédito S/ ${Number(o.monto_credito).toFixed(2)}` : 'Pagado', clase: 'ok' };
  if (pag === 'COORDINADO') return { texto: 'Pago coordinado', clase: 'info' };
  return { texto: 'Por cobrar', clase: 'pend' };
}

function ProductoTarjeta({ it }: { it: ItemCaja }) {
  const texto = textoDetalle(it);
  return (
    <span className="cj2-prod" data-testid="producto-tarjeta">
      <span className="cj2-prod-nombre">{it.cantidad}× {it.nombre}</span>
      {texto && <span className="cj2-prod-det" data-testid="producto-detalle">{texto}</span>}
      {it.paraLlevar && <ChipParaLlevar compacto />}
      {it.regalo && <span data-testid="producto-regalo" style={{ fontWeight: 800, color: '#0B2C3E', background: '#FFF3C4', border: '1px solid #D99E39', borderRadius: 6, padding: '0 6px' }}>🎁 Regalo</span>}
      {it.nota && <span className="cj2-prod-nota">Nota: {it.nota}</span>}
      {it.partes.map((p) => (
        <span key={p.id} className="cj2-prod-parte" data-testid="producto-parte">→ {p.nombre}{textoDetalle(p) ? ` · ${textoDetalle(p)}` : ''}</span>
      ))}
    </span>
  );
}

export interface TarjetaPedidoCajaProps {
  pedido: Pedido;
  seleccionado: boolean;
  resaltado: boolean;
  cajaCerradaEspera: boolean;
  cambioCobroPendiente: boolean;
  /** Acción discreta «Cambiar método de pago» (permiso pedidos/ajustar_pago) */
  puedeCambiarPago?: boolean;
  alSeleccionar: (id: Pedido['id']) => void;
  /** Botón grande del pie (confirmar pago, preparar, listo…); null en los cerrados */
  accion?: AccionCaja | null;
  alAccion?: (pedido: Pedido, accion: AccionCaja) => void;
  /** Abre el detalle de la venta (modal de cuadre). */
  alVerDetalle?: (pedido: Pedido) => void;
  /** Refresca la lista tras asignar mesa o mandar a la lista de espera (pedidos «Comer en el local»). */
  alComerLocal?: () => void;
  /** Para pruebas: instante actual en ms. */
  ahora?: number;
}

/**
 * Tarjeta de la lista de Caja: barra de color por estado, código y nombre, espera, modalidad, productos, estado/pago/total
 * y un botón grande con la acción siguiente. El botón de abrir el detalle y el de acción son hermanos (no se anidan).
 */
export const TarjetaPedidoCaja = memo(function TarjetaPedidoCaja({
  pedido: o, seleccionado, resaltado, cajaCerradaEspera, cambioCobroPendiente, puedeCambiarPago, alSeleccionar, accion, alAccion, alVerDetalle, alComerLocal, ahora,
}: TarjetaPedidoCajaProps) {
  const visual = estadoVisual(o);
  const pago = chipPago(o);
  const canal = claveCanal(o.canal, o.codigo);
  const clave = claveModalidad(o.modalidad);
  const cerrado = esCerrado(o);
  const conMesa = !!o.mesa_nombre?.trim() && (clave === 'MESA' || /^en espera/i.test(o.mesa_nombre));
  const nombreCompleto = o.cliente_nombre?.trim() || 'Cliente';
  const lineas = o.lineas || [];
  // Lo libre («Servicio / encargo») va en su bloque aparte; los productos de la carta, en su lista
  // Para llevar solo en pedidos de comer en el local: en delivery o recoger no hay chip ni resumen
  const llevarOk = modalidadPermiteParaLlevar(o.modalidad);
  const items = itemsCaja(lineas.filter((l) => !esCargoLibre(l))).map((i) => (llevarOk ? i : { ...i, paraLlevar: false }));
  const hayEncargo = lineas.some((l) => esCargoLibre(l));
  const esDelivery = clave === 'DELIVERY';
  const zona = esDelivery ? o.zona?.nombre || null : null;
  const sinUbicacion = esDelivery && deliverySinUbicacion(o);
  const lugar = esDelivery ? (sinUbicacion ? MARCA_FALTA_UBICACION : o.entrega_direccion || null) : null;

  return (
    <div
      style={{ position: 'relative' }}
      className={`cj2-card ${resaltado ? 'cj-resaltado' : ''} ${seleccionado ? 'cj2-card--sel' : ''}`}
      data-estado={visual.clave}
    >
      <div className="cj2-barra" data-testid="barra-estado" aria-hidden="true" style={{ background: visual.barra }} />
      <button
        type="button"
        onClick={() => alSeleccionar(o.id)}
        className="cj2-abrir"
        aria-label={conMesa ? `Pedido ${o.codigo}, ${textoMesa(o.mesa_nombre)}, de ${nombreCompleto}` : `Pedido ${o.codigo} de ${nombreCompleto}`}
      >
        <FranjaCumpleHoy visible={o.clienteCumpleHoy} id={String(o.id)} />
        <InsigniaCumpleHoy visible={false} enDias={o.clienteCumpleEnDias} id={`tarjeta-${o.id}`} />
        <CabeceraPedido
          modalidad={o.modalidad}
          numeroDia={o.numero_dia}
          nombre={nombreCompleto}
          codigo={o.codigo}
          mesa={conMesa ? mesaTexto(o.mesa_nombre) : null}
          enEsperaMesa={conMesa && /^en espera/i.test(o.mesa_nombre ?? '')}
          extraDe={o.pedido_origen?.codigo}
          fecha={fechaSiNoEsHoy(o.creado_en, ahora != null ? new Date(ahora) : undefined)}
        />

        <span className="cj2-canal" data-canal={canal}>
          <IconoCanal clave={canal} />
          {canalLabel(canal === 'WHATSAPP' ? 'WHATSAPP' : o.canal)}
          {o.creado_en && ` · ${hora(o.creado_en)}`}
        </span>

        {/* La espera va aquí y no en la cabecera: allí tapaba el número del día */}
        <span className="cj2-espera-fila">
          <PastillaEspera creadoEn={o.creado_en} programadoPara={o.programado_para} cerrado={cerrado || o.estado === 'PROGRAMADO'} ahora={ahora} />
        </span>

        {llevarOk && <ResumenParaLlevar lineas={lineas.filter((l) => !esCargoLibre(l))} />}

        {lugar && (
          <span className="cj2-lugar" style={sinUbicacion ? { color: 'var(--cp-rust, #B2500F)', fontWeight: 800 } : undefined}>
            {lugar}
            {zona && ` · ${zona}`}
          </span>
        )}

        <ChipProgramado pedido={o} ahora={ahora != null ? new Date(ahora) : undefined} />

        <BloqueEncargoTarjeta lineas={lineas} />

        <span className="cj2-prods" data-testid="productos-tarjeta">
          {items.length === 0 && !hayEncargo && <span className="cj2-prod-nombre">1 producto</span>}
          {items.slice(0, MAX_PRODUCTOS_TARJETA).map((it) => (
            <ProductoTarjeta key={it.id} it={it} />
          ))}
          {items.length > MAX_PRODUCTOS_TARJETA && <span className="cj2-mas">+{items.length - MAX_PRODUCTOS_TARJETA} más · Ver detalle</span>}
        </span>

        {(cajaCerradaEspera || o.pedido_origen || o.cobroMozo || o.ubicacion_editada_en || cambioCobroPendiente) && (
          <span className="cj2-avisos">
            {cajaCerradaEspera && <EtiquetaCajaCerrada />}
            {o.pedido_origen && <span className="cj-pc-chip" data-testid="insignia-extra" style={{ background: '#FFF4D6', color: 'var(--cp-navy)' }}>EXTRA de {o.pedido_origen.codigo}</span>}
            <ChipCobroMozo cobro={o.cobroMozo} />
            {o.ubicacion_editada_en && <InsigniaDireccionEditada />}
            {cambioCobroPendiente && <InsigniaCambioCobro />}
          </span>
        )}

        <span className="cj2-pie-info">
          <MotivoAnulacion pedido={o} />
          <span className="cj2-chips">
            <span className="cj-pc-chip" data-testid="chip-estado" style={{ background: visual.bg, color: visual.fg, border: visual.clave === 'anulado' ? '1.5px solid var(--cp-rust, #B2500F)' : undefined }}>{visual.clave === 'anulado' ? visual.l.toUpperCase() : visual.l}</span>
            <span className={`cj-pc-chip cj-pc-pago-${pago.clase}`} {...(pago.espera ? { 'data-testid': 'espera-pago-en-linea', title: TITULO_ESPERA_PAGO_EN_LINEA } : {})}>{pago.espera ? <EtiquetaEsperaPagoEnLinea /> : pago.texto}</span>
            {o.total_con_extras != null && <span className="cj-pc-chip" data-testid="total-con-extras" style={{ background: '#FFF4D6', color: 'var(--cp-navy)' }}>Total con extras S/ {o.total_con_extras.toFixed(2)}</span>}
          </span>
          <span className={`cj2-total${visual.clave === 'anulado' ? ' cj2-total--anulado' : ''}`}>S/ {totalDe(o).toFixed(2)}{visual.clave === 'anulado' && <span className="cj2-nosuma"> no suma</span>}</span>
        </span>
      </button>
      <ReimprimirPedido pedido={o} variante="tarjeta" />
      {(alVerDetalle || puedeCambiarPago) && (
        <div className="cj2-sec-acciones">
          {alVerDetalle && (
            <div className="cj2-ver-detalle">
              <button type="button" aria-label={`Ver detalle de la venta (${o.codigo})`} onClick={() => alVerDetalle(o)}>Ver detalle</button>
            </div>
          )}
          {puedeCambiarPago && <BotonCambiarPago permitido pedido={o} variante="tarjeta" />}
        </div>
      )}
      {accion ? (
        <div className="cj2-accion-caja">
          <button
            type="button"
            className="cj2-accion"
            data-accion={accion.tipo}
            aria-label={`${accion.texto} ${o.codigo}`}
            style={{ background: accion.bg, color: accion.fg }}
            onClick={() => alAccion?.(o, accion)}
          >
            {accion.texto}
          </button>
        </div>
      ) : (
        <div aria-hidden="true" style={{ height: 6 }} />
      )}
      {String(o.modalidad).toUpperCase() === 'COMER_LOCAL' && <AccionesComerLocal pedido={o} alCambio={alComerLocal} compacto />}
    </div>
  );
});
