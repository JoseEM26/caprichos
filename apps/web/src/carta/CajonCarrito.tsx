import { useEffect, useRef, useState } from 'react';
import { useCarrito } from './CarritoContext';
import { CategoriaCarta, DatosLocalCarta, EstadoLocalCarta, LineaCarrito } from './tipos';
import { api } from '../comun/api';
import { OfertaItem } from '../admin/ofertas/ofertasApi';
import { AvisoTeFaltaPoco } from './AvisoTeFaltaPoco';
import {
  excesosDeStock,
  mensajeExceso,
  lineasSaborIncompletas,
  mensajeSaborQuedan,
  mezclasDisponibles,
  textoSabores,
  topeAgregable,
  unidadesDeLinea,
  unidadesEnCarrito,
} from './stock';
import { AjusteSaboresLinea } from './AjusteSaboresLinea';
import { AvisoProgramar, type ProgramarCarta } from './ProgramarPedido';
import { ElegirRegaloPromo } from './ElegirRegaloPromo';
import { FotoRegalo } from './FotoRegalo';
import { textoMotivoQuitada } from './repreciarCarrito';

export interface CajonCarritoProps {
  estadoLocal: EstadoLocalCarta | null;
  /** Local cerrado con «programar fuera de horario»: el pedido se puede seguir (programado). */
  programar?: ProgramarCarta | null;
  datosLocal?: DatosLocalCarta | null;
  ofertas?: OfertaItem[];
  categorias?: CategoriaCarta[];
}

export function CajonCarrito({
  estadoLocal,
  programar = null,
  datosLocal = null,
  ofertas = [],
  categorias = [],
}: CajonCarritoProps) {
  const {
    lineas,
    subtotal,
    cajonAbierto,
    cerrarCajon,
    actualizarCantidad,
    eliminarLinea,
    abrirCheckout,
    inventario,
    lineaAjustandoId,
    abrirAjusteLinea,
    lineasQuitadas,
    descartarQuitadas,
  } = useCarrito();
  const excesos = excesosDeStock(lineas, inventario);
  const pendientesSabor = lineasSaborIncompletas(lineas);

  const [cuponCodigo, setCuponCodigo] = useState('');
  const [cuponAplicado, setCuponAplicado] = useState<{
    codigo: string;
    descripcion: string;
    descuentoCalculado: number;
    mediosPago?: string[];
  } | null>(null);
  const [cargandoCupon, setCargandoCupon] = useState(false);
  const [mensajeCupon, setMensajeCupon] = useState<string | null>(null);
  // Promo independiente cuyo regalo se elige o se cambia (id de la promo)
  const [regaloCambiando, setRegaloCambiando] = useState<string | null>(null);
  // Paquete cuyo regalo se elige o cambia (cada paquete de la promo tiene el suyo)
  const [paqueteCambiando, setPaqueteCambiando] = useState<string | undefined>(undefined);

  const aplicarCupon = async () => {
    if (!cuponCodigo.trim()) return;
    setCargandoCupon(true);
    setMensajeCupon(null);
    try {
      const res = await api.post<any>('/carta/cupon/validar', {
        codigo: cuponCodigo.trim().toUpperCase(),
        subtotal,
        canal: 'CARTA',
      });
      if (res && res.cupon) {
        setCuponAplicado({
          codigo: res.cupon.codigoBase || cuponCodigo.trim().toUpperCase(),
          descripcion: res.cupon.descripcion || 'Descuento aplicado',
          descuentoCalculado: Number(res.cupon.descuentoCalculado || 0),
          mediosPago: Array.isArray(res.cupon.mediosPago) ? res.cupon.mediosPago : [],
        });
        setMensajeCupon(`Cupón aplicado: ${res.cupon.descripcion || ''}.`);
      }
    } catch (err: any) {
      setCuponAplicado(null);
      setMensajeCupon(err.response?.data?.mensaje || err.message || 'Código no válido');
    } finally {
      setCargandoCupon(false);
    }
  };

  // Si el carrito cambia, el descuento del cupón ya no vale: se quita y se avisa para aplicarlo otra vez
  const firmaCarritoCupon = lineas.map((l) => `${l.productoId}:${l.cantidad}:${l.subtotal}`).join('|');
  const firmaCuponRef = useRef(firmaCarritoCupon);
  useEffect(() => {
    if (firmaCuponRef.current === firmaCarritoCupon) return;
    firmaCuponRef.current = firmaCarritoCupon;
    if (cuponAplicado) {
      setCuponAplicado(null);
      setMensajeCupon('Tu pedido cambió: vuelve a aplicar el cupón.');
    }
  }, [firmaCarritoCupon, cuponAplicado]);

  const removerCupon = () => {
    setCuponAplicado(null);
    setCuponCodigo('');
    setMensajeCupon(null);
  };

  const handleAgregarProducto = (productoId: string) => {
    const linea = lineas.find((l) => !l.esRegalo && String(l.productoId) === String(productoId));
    if (linea) {
      actualizarCantidad(linea.id, 1);
    }
  };

  if (!cajonAbierto) return null;

  // Elegir o cambiar el regalo ocupa la pantalla: sus ventanas quedarían debajo del carrito (z-index 60)
  const ofertaCambiando = regaloCambiando ? ofertas.find((o) => String(o.id) === regaloCambiando) : undefined;
  if (ofertaCambiando) {
    return <ElegirRegaloPromo oferta={ofertaCambiando} categorias={categorias} paqueteId={paqueteCambiando} onCerrar={() => setRegaloCambiando(null)} />;
  }
  // Paquete de una promo independiente cuyo regalo aún no se eligió
  const esPaqueteSinRegalo = (linea: LineaCarrito): boolean => {
    const o = ofertas.find((x) => String(x.id) === String(linea.ofertaId));
    if (!o || o.tipo !== 'REGALO' || o.independiente !== true) return false;
    return !regaloDe(linea);
  };
  // Regalo de un paquete: el de su paqueteId; en carritos viejos (sin paqueteId), el de su promo
  const regaloDe = (linea: LineaCarrito): LineaCarrito | undefined =>
    linea.paqueteId
      ? lineas.find((x) => x.esRegalo && x.regaloDePaqueteId === linea.paqueteId)
      : lineas.find((x) => x.esRegalo && !x.regaloDePaqueteId && String(x.regaloDeOfertaId) === String(linea.ofertaId));
  const paqueteDeRegalo = (regalo: LineaCarrito): LineaCarrito | undefined =>
    lineas.find((x) => !x.esRegalo && x.ofertaId && (regalo.regaloDePaqueteId ? x.paqueteId === regalo.regaloDePaqueteId : !x.paqueteId && String(x.ofertaId) === String(regalo.regaloDeOfertaId)));

  // Tarjeta del regalo de un paquete; va dentro de la tarjeta de su paquete (anidada) o sola si el carrito es viejo
  const tarjetaRegalo = (linea: LineaCarrito, anidada: boolean) => {
        // Regalo: sin cantidad ni quitar; viene con la promo y solo se cambia
        const personasRegalo = (linea.personas || []).filter(Boolean).join(', ');
        const cambiar = () => {
          eliminarLinea(linea.id);
          setPaqueteCambiando(linea.regaloDePaqueteId);
          setRegaloCambiando(String(linea.regaloDeOfertaId));
        };
        const saboresRegalo = (linea.sabores?.length ?? 0) > 0 ? textoSabores(linea) : '';
        // Dentro de su paquete: una franja compacta (no otra tarjeta) con el sabor elegido
        if (anidada) {
          return (
            <div
              key={linea.id}
              data-testid="linea-regalo"
              style={{ marginTop: '8px', background: 'var(--cp-cream)', border: '1.5px dashed var(--cp-gold)', borderRadius: '12px', padding: '8px 10px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}
            >
              <div style={{ flex: '1 1 140px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '1px' }}>
                <span data-testid="chip-regalo" style={{ fontSize: '11px', fontWeight: 800, color: 'var(--cp-rust)', letterSpacing: '0.04em' }}>🎁 REGALO</span>
                <span style={{ fontFamily: 'var(--fuente-titulos)', fontWeight: 700, fontSize: '13px', lineHeight: '17px', color: 'var(--cp-navy)', overflowWrap: 'anywhere' }}>{linea.nombre}</span>
                {saboresRegalo && <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--cp-navy)', overflowWrap: 'anywhere' }}>{saboresRegalo}</span>}
                {linea.tamanoNombre && <span style={{ fontSize: '11px', color: 'var(--cp-soft)' }}>Tamaño: {linea.tamanoNombre}</span>}
                {linea.opciones && linea.opciones.length > 0 && <span style={{ fontSize: '11px', color: 'var(--cp-soft)' }}>{linea.opciones.map((o) => o.nombre).join(', ')}</span>}
                {personasRegalo && <span style={{ fontSize: '11px', color: 'var(--cp-soft)' }}>Para: {personasRegalo}</span>}
                {linea.nota && <span style={{ fontSize: '11px', color: 'var(--cp-soft)', fontStyle: 'italic' }}>Nota: {linea.nota}</span>}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px', flex: 'none' }}>
                <span style={{ fontFamily: 'var(--fuente-titulos)', fontWeight: 800, fontSize: '13px', color: 'var(--cp-green)' }}>{Number(linea.subtotal) > 0 ? `Gratis + S/ ${Number(linea.subtotal).toFixed(2)}` : 'Gratis'}</span>
                <button type="button" onClick={cambiar} style={{ border: 0, background: 'transparent', color: 'var(--cp-navy)', fontSize: '12px', fontWeight: 700, textDecoration: 'underline', minHeight: '32px', padding: 0, cursor: 'pointer' }}>
                  Cambiar regalo
                </button>
              </div>
            </div>
          );
        }
        return (
          <div
            key={linea.id}
            data-testid="linea-regalo"
            style={{ backgroundColor: 'var(--cp-white)', border: '1.5px solid var(--cp-gold)', borderRadius: '14px', padding: '12px', display: 'flex', gap: '12px', alignItems: 'flex-start' }}
          >
            <FotoRegalo url={linea.fotoUrl} nombre={linea.nombre} tamano={60} />
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span
                data-testid="chip-regalo"
                style={{ alignSelf: 'flex-start', fontSize: '11px', fontWeight: 800, background: 'var(--cp-gold)', color: 'var(--cp-navy)', borderRadius: '9999px', padding: '2px 8px', marginBottom: '2px' }}
              >
                🎁 REGALO
              </span>
              <div style={{ fontFamily: 'var(--fuente-titulos)', fontWeight: 700, fontSize: '14px', lineHeight: '18px', color: 'var(--cp-navy)' }}>{linea.nombre}</div>
              {saboresRegalo && <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--cp-navy)' }}>{saboresRegalo}</div>}
              {linea.tamanoNombre && <div style={{ fontSize: '12px', color: 'var(--cp-soft)' }}>Tamaño: {linea.tamanoNombre}</div>}
              {linea.opciones && linea.opciones.length > 0 && (
                <div style={{ fontSize: '11px', color: 'var(--cp-soft)' }}>{linea.opciones.map((o) => o.nombre).join(', ')}</div>
              )}
              {personasRegalo && <div style={{ fontSize: '11px', color: 'var(--cp-soft)' }}>Para: {personasRegalo}</div>}
              {linea.nota && <div style={{ fontSize: '11px', color: 'var(--cp-soft)', fontStyle: 'italic' }}>Nota: {linea.nota}</div>}
              <div style={{ fontFamily: 'var(--fuente-titulos)', fontWeight: 800, fontSize: '14px', color: 'var(--cp-green)', marginTop: '4px' }}>{Number(linea.subtotal) > 0 ? `Gratis + extras S/ ${Number(linea.subtotal).toFixed(2)}` : 'Gratis'}</div>
              <button
                type="button"
                onClick={cambiar}
                style={{ alignSelf: 'flex-start', border: 0, backgroundColor: 'transparent', color: 'var(--cp-navy)', fontSize: '12px', fontWeight: 700, textDecoration: 'underline', minHeight: '32px', padding: 0, cursor: 'pointer' }}
              >
                Cambiar regalo
              </button>
            </div>
          </div>
        );
  };

  // Cerrado por horario pero se puede programar: no se bloquea (se avisa con amabilidad)
  const programando = Boolean(programar && estadoLocal && !estadoLocal.abierta && !estadoLocal.pausaAltaDemanda);
  const localBloqueado = Boolean(
    estadoLocal && (!estadoLocal.abierta || estadoLocal.pausaAltaDemanda) && !programando,
  );
  const stockBloqueado = excesos.length > 0 || pendientesSabor.length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Carrito de compras"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        backgroundColor: 'rgba(11, 44, 62, 0.65)',
        display: 'flex',
        justifyContent: 'flex-end',
      }}
    >
      {lineaAjustandoId && <AjusteSaboresLinea />}
      {/* Fondo clickeable para cerrar */}
      <div
        onClick={cerrarCajon}
        style={{
          position: 'absolute',
          inset: 0,
        }}
      />

      {/* Panel lateral */}
      <div
        style={{
          position: 'relative',
          width: 'min(440px, 100%)',
          height: '100%',
          backgroundColor: 'var(--cp-cream)',
          boxShadow: '-10px 0 30px rgba(11, 44, 62, 0.25)',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 1,
        }}
      >
        {/* Cabecera del carrito */}
        <div
          style={{
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid var(--cp-line)',
            backgroundColor: 'var(--cp-white)',
          }}
        >
          <h2
            style={{
              fontFamily: 'var(--fuente-titulos)',
              fontWeight: 800,
              fontSize: '20px',
              color: 'var(--cp-navy)',
            }}
          >
            Mi pedido
          </h2>
          <button
            onClick={cerrarCajon}
            aria-label="Cerrar pedido"
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '22px',
              border: '1.5px solid var(--cp-navy)',
              backgroundColor: 'transparent',
              color: 'var(--cp-navy)',
              fontSize: '20px',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            ×
          </button>
        </div>

        {lineasQuitadas.length > 0 && (
          <div
            role="alert"
            data-testid="aviso-lineas-quitadas"
            style={{ margin: '12px 20px 0', padding: '12px', background: '#FBEDE9', border: '1.5px solid var(--cp-rust)', borderRadius: '12px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px', lineHeight: '18px', color: 'var(--cp-navy)' }}
          >
            <span>
              Quitamos de tu carrito: {lineasQuitadas.map((q) => `${q.nombre} (${textoMotivoQuitada(q.motivo)})`).join(', ')}.
            </span>
            <button
              type="button"
              onClick={descartarQuitadas}
              style={{ alignSelf: 'flex-start', minHeight: '44px', minWidth: '44px', padding: '0 16px', borderRadius: '9999px', border: '1.5px solid var(--cp-rust)', background: 'transparent', color: 'var(--cp-rust)', fontWeight: 800, cursor: 'pointer' }}
            >
              Entendido
            </button>
          </div>
        )}

        {/* Lista de productos en el carrito */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '16px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          {lineas.length === 0 ? (
            <div
              style={{
                marginTop: '48px',
                textAlign: 'center',
                color: 'var(--cp-soft)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <div
                style={{
                  fontFamily: 'var(--fuente-titulos)',
                  fontWeight: 700,
                  fontSize: '18px',
                  color: 'var(--cp-navy)',
                }}
              >
                Tu pedido está vacío
              </div>
              <p style={{ margin: 0, fontSize: '13px' }}>
                Elige algo de la carta para empezar.
              </p>
              <button
                onClick={cerrarCajon}
                style={{
                  marginTop: '16px',
                  minHeight: '44px',
                  padding: '0 20px',
                  border: 0,
                  borderRadius: '12px',
                  backgroundColor: 'var(--cp-orange)',
                  color: '#FFFFFF',
                  fontFamily: 'var(--fuente-titulos)',
                  fontWeight: 800,
                  fontSize: '14px',
                }}
              >
                Ir a la carta
              </button>
            </div>
          ) : (
            lineas.map((linea) => {
              if (linea.esRegalo) {
                // El regalo de un paquete se muestra dentro de la tarjeta de su paquete
                return paqueteDeRegalo(linea) ? null : tarjetaRegalo(linea, false);
              }
              const info = inventario[String(linea.productoId)];
              const esMezcla = linea.unidadesPorMezcla !== undefined;
              const tope = esMezcla ? null : topeAgregable(info, unidadesEnCarrito(lineas, linea.productoId));
              // en mezclas, el + llega hasta lo que queda de los sabores que no usan otras líneas
              const maxMezclas = esMezcla && info ? mezclasDisponibles(info, lineas, String(linea.productoId), linea.unidadesPorMezcla ?? 1, linea.id) : null;
              // sin sabores, el + suma las unidades del tamaño (1/2 docena = 6): se bloquea si ya no caben
              const topeMas = esMezcla ? maxMezclas !== null && linea.cantidad >= maxMezclas : tope !== null && tope < unidadesDeLinea({ cantidad: 1, unidadesTamano: linea.unidadesTamano });
              const exceso = excesos.find((e) => e.productoId === String(linea.productoId) && (!e.saborId || linea.sabores?.some((x) => x.saborId === e.saborId)));
              const pendiente = pendientesSabor.some((l) => l.id === linea.id);
              const mensajeStock = exceso
                ? exceso.saborId
                  ? mensajeSaborQuedan(exceso.quedan, exceso.saborNombre ?? 'este sabor')
                  : mensajeExceso(exceso, true)
                : pendiente
                  ? `Elige los sabores: faltan ${(linea.unidadesPorMezcla ?? 1) * linea.cantidad - (linea.sabores ?? []).reduce((a, x) => a + x.cantidad, 0)}`
                  : topeMas && info?.quedan != null
                    ? `Solo quedan ${info.quedan}`
                    : null;
              const iniciales = linea.nombre
                .split(' ')
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0]?.toUpperCase())
                .join('');

              const nombresPersonas = (linea.personas || []).filter(Boolean).join(', ');

              return (
                <div
                  key={linea.id}
                  style={{
                    backgroundColor: 'var(--cp-white)',
                    border: '1px solid var(--cp-line)',
                    borderRadius: '14px',
                    padding: '12px',
                    display: 'flex',
                    gap: '12px',
                    alignItems: 'flex-start',
                  }}
                >
                  {/* Foto o iniciales */}
                  <div
                    style={{
                      position: 'relative',
                      width: '60px',
                      height: '60px',
                      flex: 'none',
                      borderRadius: '10px',
                      overflow: 'hidden',
                      backgroundColor: 'var(--cp-sand)',
                    }}
                  >
                    {linea.fotoUrl ? (
                      <img
                        src={linea.fotoUrl}
                        alt=""
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontFamily: 'var(--fuente-titulos)',
                          fontWeight: 800,
                          fontSize: '20px',
                          color: 'var(--cp-soft)',
                        }}
                      >
                        {iniciales}
                      </div>
                    )}
                  </div>

                  {/* Detalles */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontFamily: 'var(--fuente-titulos)',
                        fontWeight: 700,
                        fontSize: '14px',
                        lineHeight: '18px',
                        color: 'var(--cp-navy)',
                      }}
                    >
                      {linea.nombre}
                    </div>

                    {linea.promoNombre && (
                      <div data-testid="linea-promo" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--cp-rust)', marginTop: '2px' }}>
                        🎁 Promo: {linea.promoNombre}
                      </div>
                    )}

                    {esPaqueteSinRegalo(linea) && (
                      <div data-testid="falta-regalo" role="status" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--cp-rust)', marginTop: '2px' }}>
                        Falta elegir tu regalo{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setPaqueteCambiando(linea.paqueteId);
                            setRegaloCambiando(String(linea.ofertaId));
                          }}
                          style={{ marginLeft: '6px', minHeight: '36px', padding: '0 10px', borderRadius: '9999px', border: '1.5px solid var(--cp-navy)', background: 'transparent', color: 'var(--cp-navy)', fontWeight: 800, fontSize: '12px', cursor: 'pointer' }}
                        >
                          Elegir regalo
                        </button>
                      </div>
                    )}

                    {linea.tamanoNombre && (
                      <div style={{ fontSize: '12px', color: 'var(--cp-soft)', marginTop: '2px' }}>
                        Tamaño: {linea.tamanoNombre}
                      </div>
                    )}

                    {linea.opciones && linea.opciones.length > 0 && (
                      <div style={{ fontSize: '11px', color: 'var(--cp-soft)', marginTop: '2px' }}>
                        {linea.opciones.map((o) => o.nombre).join(', ')}
                      </div>
                    )}

                    {nombresPersonas && (
                      <div style={{ fontSize: '11px', color: 'var(--cp-navy)', marginTop: '2px', fontWeight: 600 }}>
                        Para: {nombresPersonas}
                      </div>
                    )}

                    {esMezcla && (linea.sabores?.length ?? 0) > 0 && (
                      <div style={{ fontSize: '12px', color: 'var(--cp-navy)', marginTop: '2px', fontWeight: 700, overflowWrap: 'anywhere' }}>
                        {textoSabores(linea)}
                      </div>
                    )}

                    {linea.nota && (
                      <div style={{ fontSize: '11px', color: 'var(--cp-rust)', marginTop: '2px', fontStyle: 'italic' }}>
                        Nota: {linea.nota}
                      </div>
                    )}

                    {regaloDe(linea) && tarjetaRegalo(regaloDe(linea)!, true)}

                    <div
                      style={{
                        fontFamily: 'var(--fuente-titulos)',
                        fontWeight: 800,
                        fontSize: '14px',
                        color: 'var(--cp-rust)',
                        marginTop: '4px',
                      }}
                    >
                      S/ {linea.subtotal.toFixed(2)}
                    </div>

                    {mensajeStock && (
                      <div
                        role="status"
                        style={{
                          fontSize: '12px',
                          fontWeight: 700,
                          lineHeight: '16px',
                          marginTop: '4px',
                          color: exceso ? 'var(--cp-rust)' : 'var(--cp-soft)',
                        }}
                      >
                        {mensajeStock}
                      </div>
                    )}

                    {(pendiente || (exceso && exceso.saborId)) && (
                      <button
                        type="button"
                        onClick={() => abrirAjusteLinea(linea.id)}
                        style={{ marginTop: '6px', minHeight: '36px', padding: '0 10px', borderRadius: '9999px', border: '1.5px solid var(--cp-navy)', background: 'transparent', color: 'var(--cp-navy)', fontWeight: 800, fontSize: '12px', cursor: 'pointer' }}
                      >
                        Elegir sabores
                      </button>
                    )}
                  </div>

                  {/* Controles cantidad y eliminar */}
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-end',
                      gap: '6px',
                      flex: 'none',
                    }}
                  >
                    {/* Un paquete de promo es cerrado: no se le sube ni baja la cantidad (se quita o se pide otro paquete) */}
                    {linea.paqueteId ? (
                      <span data-testid="paquete-cerrado" style={{ fontSize: '12px', fontWeight: 800, color: 'var(--cp-navy)', background: 'var(--cp-sand)', borderRadius: '9999px', padding: '4px 10px' }}>
                        📦 Paquete de {linea.cantidad}
                      </span>
                    ) : (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        border: '1.5px solid var(--cp-navy)',
                        borderRadius: '10px',
                        overflow: 'hidden',
                      }}
                    >
                      <button
                        onClick={() => actualizarCantidad(linea.id, -1)}
                        aria-label={`Quitar uno a ${linea.nombre}`}
                        style={{
                          width: '32px',
                          height: '36px',
                          border: 0,
                          backgroundColor: 'transparent',
                          color: 'var(--cp-navy)',
                          fontSize: '18px',
                          fontWeight: 800,
                        }}
                      >
                        −
                      </button>
                      <span
                        style={{
                          minWidth: '24px',
                          textAlign: 'center',
                          fontWeight: 700,
                          fontSize: '13px',
                        }}
                      >
                        {linea.cantidad}
                      </span>
                      <button
                        onClick={() => actualizarCantidad(linea.id, 1)}
                        disabled={topeMas}
                        aria-label={`Agregar uno más a ${linea.nombre}`}
                        style={{
                          width: '32px',
                          height: '36px',
                          border: 0,
                          backgroundColor: 'transparent',
                          color: 'var(--cp-navy)',
                          fontSize: '18px',
                          fontWeight: 800,
                          opacity: topeMas ? 0.35 : 1,
                          cursor: topeMas ? 'not-allowed' : 'pointer',
                        }}
                      >
                        +
                      </button>
                    </div>
                    )}

                    <button
                      onClick={() => eliminarLinea(linea.id)}
                      style={{
                        border: 0,
                        backgroundColor: 'transparent',
                        color: 'var(--cp-soft)',
                        fontSize: '11px',
                        textDecoration: 'underline',
                        minHeight: '24px',
                        padding: 0,
                      }}
                    >
                      Quitar
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pie del carrito con resumen y botón de continuar */}
        {lineas.length > 0 && (
          <div
            style={{
              padding: '16px 20px',
              backgroundColor: 'var(--cp-white)',
              borderTop: '1px solid var(--cp-line)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            {/* Aviso inteligente de beneficio próximo */}
            <AvisoTeFaltaPoco
              lineas={lineas}
              subtotal={subtotal}
              ofertas={ofertas}
              categorias={categorias}
              datosLocal={datosLocal}
              onAgregarProducto={handleAgregarProducto}
            />

            {/* Campo de cupón */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label htmlFor="c-cup" style={{ fontSize: '13px', fontWeight: 700, color: 'var(--cp-navy)' }}>
                ¿Tienes un cupón? <span style={{ fontWeight: 500, color: 'var(--cp-soft)' }}>(opcional)</span>
              </label>
              {!cuponAplicado ? (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    id="c-cup"
                    type="text"
                    value={cuponCodigo}
                    onChange={(e) => {
                      setCuponCodigo(e.target.value);
                      setMensajeCupon(null);
                    }}
                    placeholder="Código"
                    autoCapitalize="characters"
                    style={{
                      flex: 1,
                      minHeight: '40px',
                      padding: '0 12px',
                      borderRadius: '10px',
                      border: '1.5px solid var(--cp-line)',
                      fontSize: '13px',
                      fontFamily: 'monospace',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                    }}
                  />
                  <button
                    type="button"
                    onClick={aplicarCupon}
                    disabled={cargandoCupon || !cuponCodigo.trim()}
                    style={{
                      minHeight: '40px',
                      padding: '0 14px',
                      border: '1.5px solid var(--cp-navy)',
                      borderRadius: '10px',
                      backgroundColor: 'transparent',
                      color: 'var(--cp-navy)',
                      fontWeight: 800,
                      fontSize: '13px',
                      cursor: cargandoCupon || !cuponCodigo.trim() ? 'not-allowed' : 'pointer',
                      opacity: cargandoCupon || !cuponCodigo.trim() ? 0.6 : 1,
                    }}
                  >
                    {cargandoCupon ? '...' : 'Aplicar'}
                  </button>
                </div>
              ) : (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    backgroundColor: 'rgba(47, 122, 69, 0.08)',
                    border: '1px solid #2F7A45',
                    borderRadius: '10px',
                    padding: '6px 12px',
                  }}
                >
                  <span style={{ fontWeight: 800, fontSize: '13px', color: 'var(--cp-navy)' }}>{cuponAplicado.codigo}</span>
                  <button
                    type="button"
                    onClick={removerCupon}
                    style={{
                      border: 0,
                      backgroundColor: 'transparent',
                      color: 'var(--cp-rust)',
                      fontWeight: 700,
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    Quitar
                  </button>
                </div>
              )}
              {mensajeCupon && (
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    color: cuponAplicado ? '#2F7A45' : 'var(--cp-rust)',
                  }}
                >
                  {mensajeCupon}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontFamily: 'var(--fuente-titulos)',
                  fontWeight: 800,
                  fontSize: cuponAplicado ? '14px' : '18px',
                  color: 'var(--cp-navy)',
                }}
              >
                <span>Subtotal</span>
                <span>S/ {subtotal.toFixed(2)}</span>
              </div>

              {cuponAplicado && (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '14px',
                    color: 'var(--cp-rust)',
                    fontWeight: 700,
                  }}
                >
                  <span>Descuento cupón</span>
                  <span>−S/ {cuponAplicado.descuentoCalculado.toFixed(2)}</span>
                </div>
              )}

              {cuponAplicado && (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontFamily: 'var(--fuente-titulos)',
                    fontWeight: 800,
                    fontSize: '18px',
                    color: 'var(--cp-navy)',
                    borderTop: '1px dashed var(--cp-line)',
                    paddingTop: '6px',
                    marginTop: '4px',
                  }}
                >
                  <span>Total estimado</span>
                  <span>S/ {Math.max(0, subtotal - cuponAplicado.descuentoCalculado).toFixed(2)}</span>
                </div>
              )}
            </div>

            {programando && <AvisoProgramar compacto programar={programar} />}

            {localBloqueado && (
              <div
                role="alert"
                style={{
                  backgroundColor: '#FDECEA',
                  color: 'var(--cp-rust)',
                  border: '1.5px solid var(--cp-rust)',
                  borderRadius: '10px',
                  padding: '8px 12px',
                  fontSize: '12px',
                  fontWeight: 700,
                  lineHeight: '16px',
                }}
              >
                {estadoLocal?.pausaAltaDemanda
                  ? 'Local en pausa por alta demanda: no se pueden enviar pedidos por el momento.'
                  : `El local está cerrado (${estadoLocal?.texto}): no se pueden enviar pedidos.`}
              </div>
            )}

            <button
              onClick={abrirCheckout}
              disabled={localBloqueado || stockBloqueado}
              style={{
                width: '100%',
                minHeight: '50px',
                borderRadius: '12px',
                border: 0,
                backgroundColor: localBloqueado || stockBloqueado ? 'var(--cp-line)' : 'var(--cp-orange)',
                color: localBloqueado || stockBloqueado ? 'var(--cp-soft)' : '#FFFFFF',
                fontFamily: 'var(--fuente-titulos)',
                fontWeight: 800,
                fontSize: '15px',
                cursor: localBloqueado || stockBloqueado ? 'not-allowed' : 'pointer',
              }}
            >
              {localBloqueado
                ? 'Carta cerrada para pedidos'
                : stockBloqueado
                  ? 'Ajusta las cantidades para continuar'
                  : `Continuar · S/ ${subtotal.toFixed(2)}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
