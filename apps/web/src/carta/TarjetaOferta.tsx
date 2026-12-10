import { textoCondicionMedios } from '@caprichos/compartido';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CategoriaCarta, ProductoCarta } from './tipos';
import { useCarrito } from './CarritoContext';
import { VentanaProductoCarta } from './VentanaProductoCarta';
import { TextoEd } from './edicion';
import { useEsMovil } from './useEsMovil';
import { etiquetaModalidades } from './modalidadOferta';
import { textoEnvioGratisHasta } from '../comun/envioGratis';
import { CATEGORIAS_BEBIDA, OfertaCarta, categoriasDeRegalo, productoDeCarta, tamanoDeRegalo, textoPaquete, textoRegaloTarjeta } from './regaloPromo';
import { textoRegalo } from '../admin/ofertas/regaloTextos';
import { FotoRegalo } from './FotoRegalo';
import { ElegirRegaloPromo } from './ElegirRegaloPromo';

interface TarjetaOfertaProps {
  oferta: OfertaCarta;
  productos: ProductoCarta[];
  categorias: CategoriaCarta[];
  onSeleccionarCategoria?: (categoriaId: string) => void;
  esMovilPreview?: boolean;
}

function fmt(n: number): string {
  const num = Math.round(n * 100) / 100;
  return 's/ ' + (Number.isInteger(num) ? String(num) : num.toFixed(2));
}

export function TarjetaOferta({
  oferta,
  productos,
  categorias,
  onSeleccionarCategoria,
  esMovilPreview,
}: TarjetaOfertaProps) {
  const { abrirModalProducto, inventario, lineas, eliminarLinea, agregarLinea, abrirCajon } = useCarrito();
  const esMovilDetectado = useEsMovil();
  const movil = esMovilPreview !== undefined ? esMovilPreview : esMovilDetectado;
  const [pidiendoPromo, setPidiendoPromo] = useState(false);
  // Tras agregar el paquete, el paso «Elige tu regalo» (lista o ventana directa)
  const [eligiendoRegalo, setEligiendoRegalo] = useState(false);
  // Cada vez que se pide la promo es un paquete aparte (2 + su regalo); el id une sus líneas con su regalo
  const [paqueteId, setPaqueteId] = useState('');
  // Sin regalo elegido no hay paquete: si el cliente cierra el paso del regalo, el paquete recién agregado se quita
  const cancelarPaquete = () => {
    for (const l of lineas) if (l.paqueteId === paqueteId) eliminarLinea(l.id);
  };

  // Buscar el producto vinculado si tiene alcanceProductoId
  const productoVinculado = useMemo(() => {
    if (!oferta.alcanceProductoId) return null;
    return productos.find((p) => String(p.id) === String(oferta.alcanceProductoId)) || null;
  }, [oferta.alcanceProductoId, productos]);

  // Promo independiente: se pide como paquete (producto + presentación exigida + cantidad de la promo)
  const independiente = oferta.tipo === 'REGALO' && oferta.independiente === true;
  const lleva = Number(oferta.lleva) || 1;
  const tamanoPromo = productoVinculado && oferta.alcanceTamanoValorId
    ? productoVinculado.tamanos.find((t) => String(t.tamanoValorId) === String(oferta.alcanceTamanoValorId)) ?? null
    : null;
  const precioPaquete = productoVinculado ? (tamanoPromo ?? (oferta.alcanceTamanoValorId ? null : productoVinculado)) : null;
  const precioPaqueteTotal = precioPaquete ? Number(precioPaquete.precio) * lleva : null;
  // Por qué no se puede pedir ahora (null = se puede)
  const motivoNoPedir = !independiente
    ? null
    : oferta.activo === false
      ? 'No disponible por ahora'
      : !productoVinculado
      ? 'El producto de la promo no está en la carta'
      : oferta.alcanceTamanoValorId && !tamanoPromo
        ? `No hay ${oferta.alcanceTamanoNombre ?? 'ese tamaño'} en el menú`
        : productoVinculado.disponible === false || inventario[String(productoVinculado.id)]?.disponible === false
          ? 'Agotado por ahora'
          : oferta.vigenteAhora === false
            ? 'Hoy no aplica'
            : null;
  // La ventana del producto viene de la carta: su categoría decide si pide el nombre de cada bebida
  // (misma lista que esCategoriaBebida de RaizCarta; se repite aquí para no importar la carta completa).
  const categoriaProducto = categorias.find((c) => c.productos.some((p) => String(p.id) === String(productoVinculado?.id)))?.nombre;
  const esBebidaProducto = ['FRAPPES', 'ICED', 'FROZEN', 'CALIENTES'].includes((categoriaProducto ?? '').toUpperCase());

  // Letra inicial igual que la carta para cuando no hay foto
  const inicial = (oferta.nombre.trim()[0] || 'P').toUpperCase();

  // Cálculo del precio o beneficio para mostrar
  const { textoPrecio, textoBadge } = useMemo(() => {
    if (oferta.tipo === 'COMBO') {
      const precios = oferta.combosPrecio || oferta.combosPrecios || [];
      if (precios.length > 0) {
        const valores = precios.map((p) => Number(p.precio)).filter((v) => !isNaN(v) && v > 0);
        if (valores.length > 0) {
          const minP = Math.min(...valores);
          return {
            textoPrecio: (valores.length > 1 ? 'Desde ' : '') + fmt(minP),
            textoBadge: 'Combo',
          };
        }
      }
      return { textoPrecio: 'Combo especial', textoBadge: 'Combo' };
    }

    if (oferta.tipo === 'REGALO') {
      if (independiente && precioPaqueteTotal !== null) return { textoPrecio: fmt(precioPaqueteTotal), textoBadge: 'Promo' };
      return { textoPrecio: '🎁 Regalo', textoBadge: 'Regalo' };
    }

    if (oferta.tipo === 'ENVIO_GRATIS') {
      return { textoPrecio: textoEnvioGratisHasta(oferta.horaHasta), textoBadge: 'Envío gratis' };
    }

    if (oferta.tipo === 'LLEVA_PAGA') {
      const lleva = oferta.lleva || 2;
      const paga = oferta.paga || 1;
      const badge = `${lleva}x${paga}`;
      if (productoVinculado) {
        return {
          textoPrecio: fmt(productoVinculado.precio),
          textoBadge: badge,
        };
      }
      if (oferta.descuentoValor) {
        return {
          textoPrecio: fmt(Number(oferta.descuentoValor)),
          textoBadge: badge,
        };
      }
      return { textoPrecio: badge, textoBadge: 'Promoción' };
    }

    // DESCUENTO
    if (oferta.descuentoTipo === 'PORCENTAJE') {
      return {
        textoPrecio: `${oferta.descuentoValor || 0} % OFF`,
        textoBadge: 'Descuento',
      };
    }
    return {
      textoPrecio: oferta.descuentoValor ? `- ${fmt(Number(oferta.descuentoValor))}` : 'Descuento',
      textoBadge: 'Descuento',
    };
  }, [oferta, productoVinculado, independiente, precioPaqueteTotal]);

  // Vigencia
  const aplicaHoy = oferta.vigenteAhora !== false;
  // Combo sin con qué armarse (principal y reemplazos agotados): se ve agotado y no se puede agregar
  const agotado = oferta.tipo === 'COMBO' && oferta.disponible === false && oferta.sinStock !== true;
  // Desactivada (visible_carta = «Mostrar como No disponible»), o armable solo con productos sin saldo: no se puede pedir
  const noDisponible = oferta.activo === false || (oferta.tipo === 'COMBO' && oferta.sinStock === true);
  const sinPedir = agotado || noDisponible;
  // Restringida a un tipo de pedido: se dice cuál (el cliente elige comer aquí, recoger o delivery al pedir)
  const soloModalidad = etiquetaModalidades(oferta.modalidades);
  // Promo por medio de pago: «pagando con Yape»
  const condicionMedios = textoCondicionMedios(oferta.mediosPago);

  const cardDir = movil ? 'row' : 'column';
  const imgW = movil ? '100px' : '100%';
  const imgRatio = movil ? '1/1' : '4/3';
  const imgPad = movil ? '8px' : '0';
  const imgRad = movil ? '10px' : '0';
  const initFs = movil ? 22 : 44;
  const cardPad = movil ? '8px 10px 8px 2px' : '12px';
  const nameFs = movil ? 13 : 15;
  const priceFs = movil ? 15 : 18;

  // «2 + 1 del MISMO producto» (p. ej. 3 carrot cake): sin nada que elegir, la promo entra sola al carrito (2 que paga y 1 gratis).
  // Con sabores, opciones obligatorias, bebida, stock por conteo o un regalo distinto, se sigue con la ventana de siempre.
  const regaloUnico = oferta.regaloProductos?.length === 1 ? oferta.regaloProductos[0] : null;
  const tamanoRegaloFijo = productoVinculado ? tamanoDeRegalo(productoVinculado, oferta) : null;
  // Producto con conteo (p. ej. carrot cake): entra directo solo si alcanza para el paquete más lo que ya hay en el carrito
  const quedan = productoVinculado ? (inventario[String(productoVinculado.id)]?.quedan ?? productoVinculado.quedan ?? null) : null;
  const unidadesPaquete = lleva * (tamanoPromo?.unidades ?? 1) + (Number(oferta.regaloCantidad) || 1) * (tamanoRegaloFijo?.unidades ?? 1);
  const unidadesEnCarrito = productoVinculado ? lineas.filter((l) => String(l.productoId) === String(productoVinculado.id)).reduce((a, l) => a + l.cantidad * (l.unidadesTamano ?? 1), 0) : 0;
  const alcanzaElStock = quedan === null || quedan >= unidadesPaquete + unidadesEnCarrito;
  const directoAlCarrito =
    independiente &&
    !!productoVinculado &&
    regaloUnico !== null &&
    String(regaloUnico.id) === String(productoVinculado.id) &&
    oferta.regaloTamanoLibre !== true &&
    !esBebidaProducto &&
    productoVinculado.sabores.length === 0 &&
    productoVinculado.saboresConStock !== true &&
    productoVinculado.grupos.every((g) => !g.obligatorio && g.minimo < 1) &&
    (productoVinculado.tamanos.length === 0 || (tamanoPromo !== null && tamanoRegaloFijo !== null)) &&
    alcanzaElStock;

  const agregarPromoDirecta = () => {
    if (!productoVinculado) return;
    const id = `paq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const precio = tamanoPromo ? Number(tamanoPromo.precio) : Number(productoVinculado.precio);
    const cantidadRegalo = Number(oferta.regaloCantidad) || 1;
    agregarLinea({
      productoId: productoVinculado.id,
      nombre: productoVinculado.nombre,
      fotoUrl: productoVinculado.fotoUrl,
      tamanoId: tamanoPromo?.id,
      tamanoNombre: tamanoPromo?.nombre,
      unidadesTamano: tamanoPromo?.unidades ?? 1,
      precioBase: precio,
      cantidad: lleva,
      opciones: [],
      personas: Array.from({ length: lleva }, () => ''),
      unidades: Array.from({ length: lleva }, () => ({ persona: '', opciones: [] })),
      ofertaId: String(oferta.id),
      promoNombre: oferta.nombre,
      paqueteId: id,
      precioUnitario: precio,
      subtotal: Number((precio * lleva).toFixed(2)),
    });
    agregarLinea({
      productoId: productoVinculado.id,
      nombre: productoVinculado.nombre,
      fotoUrl: productoVinculado.fotoUrl,
      tamanoId: tamanoRegaloFijo?.id,
      tamanoNombre: tamanoRegaloFijo?.nombre,
      unidadesTamano: tamanoRegaloFijo?.unidades ?? 1,
      precioBase: 0,
      cantidad: cantidadRegalo,
      opciones: [],
      personas: Array.from({ length: cantidadRegalo }, () => ''),
      regaloDeOfertaId: String(oferta.id),
      regaloDePaqueteId: id,
      esRegalo: true,
      precioUnitario: 0,
      subtotal: 0,
    });
    abrirCajon();
  };

  const handleAccion = () => {
    if (independiente) {
      if (!motivoNoPedir) {
        if (directoAlCarrito) {
          agregarPromoDirecta();
          return;
        }
        setPaqueteId(`paq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
        setPidiendoPromo(true);
      }
      return;
    }
    if (productoVinculado) {
      abrirModalProducto(productoVinculado);
      return;
    }

    if (oferta.alcanceCategoriaId && onSeleccionarCategoria) {
      onSeleccionarCategoria(String(oferta.alcanceCategoriaId));
      return;
    }

    // Si es combo y tiene nombre que coincide con algún producto
    const prodPorNombre = productos.find(
      (p) => p.nombre.trim().toUpperCase() === oferta.nombre.trim().toUpperCase() ||
             (oferta.productoNombre && p.nombre.trim().toUpperCase() === oferta.productoNombre.trim().toUpperCase())
    );
    if (prodPorNombre) {
      abrirModalProducto(prodPorNombre);
      return;
    }

    // Desplazar a la carta
    const el = document.getElementById('carta-lista');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Regalo: fotos de los productos que se regalan (las primeras 3) y, si es de categoría, qué se elige
  const fotosRegalo = oferta.tipo === 'REGALO'
    ? (oferta.regaloProductos ?? []).map((r) => ({ id: String(r.id), nombre: r.nombre, foto: productoDeCarta(categorias, String(r.id))?.producto.fotoUrl ?? null }))
    : [];
  const catsRegalo = categoriasDeRegalo(oferta, categorias);
  const sonBebidas = catsRegalo.length > 0 && catsRegalo.every((n) => CATEGORIAS_BEBIDA.includes(n.toUpperCase()));
  const unirY = (xs: string[]): string => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);
  const eleccionCategoria = catsRegalo.length > 0 ? `1 ${sonBebidas ? 'bebida' : 'producto'} a elegir de ${unirY(catsRegalo)}` : null;

  const botonLabel = (() => {
    if (oferta.tipo === 'COMBO') {
      return 'Personalizar';
    }
    if (productoVinculado) {
      return 'Pedir';
    }
    return 'Ver oferta';
  })();

  return (
    <article
      data-testid={`oferta-${oferta.id}`}
      className="card cp-tarjeta cp-tarjeta-oferta"
      style={{
        backgroundColor: 'var(--cp-white)',
        border: '1px solid var(--cp-line)',
        borderRadius: '12px',
        boxShadow: '0 6px 18px color-mix(in srgb, var(--cp-navy) 12%, transparent)',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: cardDir,
        opacity: aplicaHoy && !sinPedir ? 1 : 0.75,
      }}
    >
      {/* Zona de imagen / letra inicial */}
      <button
        type="button"
        onClick={sinPedir ? undefined : handleAccion}
        aria-label={`Ver oferta ${oferta.nombre}`}
        style={{
          border: 0,
          padding: imgPad,
          boxSizing: 'border-box',
          background: 'transparent',
          display: 'block',
          width: imgW,
          flex: 'none',
          alignSelf: 'flex-start',
          cursor: 'pointer',
        }}
      >
        {oferta.imagenUrl ? (
          <span
            style={{
              position: 'relative',
              display: 'block',
              width: '100%',
              aspectRatio: imgRatio,
              overflow: 'hidden',
              background: 'var(--cp-gold)',
              borderRadius: imgRad,
            }}
          >
            <img
              src={oferta.imagenUrl}
              alt=""
              aria-hidden="true"
              loading="lazy"
              style={{
                position: 'absolute',
                left: '-8%',
                top: '-8%',
                width: '116%',
                height: '116%',
                objectFit: 'cover',
                filter: 'blur(16px)',
                opacity: 0.5,
              }}
            />
            <img
              src={oferta.imagenUrl}
              alt={oferta.nombre}
              loading="lazy"
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                objectPosition: 'center',
              }}
            />
            {!aplicaHoy && (
              <span
                style={{
                  position: 'absolute',
                  top: '10px',
                  left: '10px',
                  backgroundColor: 'var(--cp-navy)',
                  color: '#FFFFFF',
                  padding: '4px 10px',
                  borderRadius: '9999px',
                  fontSize: '11px',
                  fontFamily: 'var(--fuente-titulos)',
                  fontWeight: 800,
                  letterSpacing: '0.04em',
                }}
              >
                Hoy no aplica
              </span>
            )}
          </span>
        ) : (
          <span
            style={{
              width: '100%',
              aspectRatio: imgRatio,
              background: 'var(--cp-gold)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: 'Montserrat, sans-serif',
              fontWeight: 800,
              fontSize: `${initFs}px`,
              color: 'var(--cp-navy)',
              borderRadius: imgRad,
              position: 'relative',
            }}
          >
            {inicial}
            {!aplicaHoy && (
              <span
                style={{
                  position: 'absolute',
                  top: '10px',
                  left: '10px',
                  backgroundColor: 'var(--cp-navy)',
                  color: '#FFFFFF',
                  padding: '4px 10px',
                  borderRadius: '9999px',
                  fontSize: '11px',
                  fontFamily: 'var(--fuente-titulos)',
                  fontWeight: 800,
                  letterSpacing: '0.04em',
                }}
              >
                Hoy no aplica
              </span>
            )}
          </span>
        )}
      </button>

      {/* Cuerpo de la tarjeta */}
      <div
        style={{
          padding: cardPad,
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          flex: 1,
          minWidth: 0,
        }}
      >
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span
            style={{
              fontSize: '11px',
              fontWeight: 700,
              background: 'var(--cp-sand)',
              color: 'var(--cp-navy)',
              borderRadius: '9999px',
              padding: '2px 8px',
            }}
          >
            {textoBadge}
          </span>
          {condicionMedios && (
            <span
              data-testid="etiqueta-medios-pago"
              style={{ fontSize: '11px', fontWeight: 700, background: 'var(--cp-sand)', color: 'var(--cp-navy)', borderRadius: '9999px', padding: '2px 8px' }}
            >
              {condicionMedios}
            </span>
          )}
          {oferta.incluyeEnvioGratis && (oferta.tipo === 'REGALO' || oferta.tipo === 'COMBO') && (
            <span
              data-testid="etiqueta-delivery-gratis"
              style={{ fontSize: '11px', fontWeight: 700, background: 'color-mix(in srgb, #2E7D32 15%, var(--cp-cream))', color: '#2E7D32', borderRadius: '9999px', padding: '2px 8px' }}
            >
              + Delivery gratis
            </span>
          )}
          {soloModalidad && (
            <span
              data-testid="etiqueta-modalidad"
              style={{ fontSize: '11px', fontWeight: 700, background: 'var(--cp-sand)', color: 'var(--cp-navy)', borderRadius: '9999px', padding: '2px 8px' }}
            >
              {soloModalidad}
            </span>
          )}
          {noDisponible ? (
            <span
              data-testid="insignia-no-disponible"
              style={{
                fontSize: '11px',
                fontWeight: 700,
                background: 'var(--cp-sand)',
                color: 'var(--cp-soft)',
                borderRadius: '9999px',
                padding: '2px 8px',
              }}
            >
              No disponible
            </span>
          ) : agotado ? (
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                background: 'color-mix(in srgb, var(--cp-rust) 15%, var(--cp-cream))',
                color: 'var(--cp-rust)',
                borderRadius: '9999px',
                padding: '2px 8px',
              }}
            >
              Agotado
            </span>
          ) : !aplicaHoy ? (
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                background: 'color-mix(in srgb, var(--cp-rust) 15%, var(--cp-cream))',
                color: 'var(--cp-rust)',
                borderRadius: '9999px',
                padding: '2px 8px',
              }}
            >
              Hoy no aplica
            </span>
          ) : (
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                background: 'color-mix(in srgb, #2E7D32 15%, var(--cp-cream))',
                color: '#2E7D32',
                borderRadius: '9999px',
                padding: '2px 8px',
              }}
            >
              Disponible
            </span>
          )}
        </div>

        <div
          style={{
            fontFamily: 'Montserrat, sans-serif',
            fontWeight: 700,
            fontSize: `${nameFs}px`,
            lineHeight: '20px',
            color: 'var(--cp-navy)',
          }}
        >
          <TextoEd clave={`promo:${oferta.id}:nombre`} valor={oferta.nombre} ayuda="Nombre de la promoción" />
        </div>

        {oferta.tipo === 'REGALO' && independiente && directoAlCarrito && productoVinculado && (
          <div data-testid="paquete-promo" style={{ fontSize: '13px', lineHeight: '18px', color: 'var(--cp-navy)', fontWeight: 700 }}>
            {`Llevas ${lleva + (Number(oferta.regaloCantidad) || 1)} ${productoVinculado.nombre} y pagas solo ${lleva}${precioPaqueteTotal !== null ? ` (${fmt(precioPaqueteTotal)})` : ''} · ¡el ${lleva + 1}.º va GRATIS!`}
            {oferta.horaHasta ? ` · Hasta las ${oferta.horaHasta}` : ''}
          </div>
        )}
        {oferta.tipo === 'REGALO' && independiente && !directoAlCarrito && (
          <div data-testid="paquete-promo" style={{ fontSize: '12px', lineHeight: '17px', color: 'var(--cp-navy)', fontWeight: 600 }}>
            {`${textoPaquete(oferta)}${precioPaqueteTotal !== null ? ` · ${fmt(precioPaqueteTotal)}` : ''} → de regalo: ${textoRegalo(oferta, categorias)}`}
            {oferta.horaHasta ? ` · Hasta las ${oferta.horaHasta}` : ''}
          </div>
        )}
        {oferta.tipo === 'REGALO' && !independiente && (
          <div data-testid="texto-regalo" style={{ fontSize: '12px', lineHeight: '17px', color: 'var(--cp-navy)', fontWeight: 600 }}>
            {textoRegaloTarjeta(oferta, categorias)}
            {oferta.horaHasta ? ` · Hasta las ${oferta.horaHasta}` : ''}
          </div>
        )}
        {eleccionCategoria && (
          <div data-testid="elige-regalo" style={{ fontSize: '12px', lineHeight: '17px', color: 'var(--cp-navy)', fontWeight: 700 }}>
            {eleccionCategoria}
          </div>
        )}
        {fotosRegalo.length > 0 && (
          <div data-testid="de-regalo" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px', fontSize: '12px', color: 'var(--cp-navy)', fontWeight: 700 }}>
            <span>De regalo:</span>
            {fotosRegalo.slice(0, 3).map((r) => (
              <FotoRegalo key={r.id} url={r.foto} nombre={r.nombre} tamano={28} radio={6} />
            ))}
            {fotosRegalo.length > 3 && <span data-testid="mas-regalos">+{fotosRegalo.length - 3} más</span>}
          </div>
        )}

        {oferta.descripcion && (
          <div
            style={{
              fontSize: '12px',
              lineHeight: '17px',
              color: 'var(--cp-soft)',
              flex: 1,
              ...(movil
                ? {
                    display: '-webkit-box',
                    WebkitBoxOrient: 'vertical',
                    WebkitLineClamp: 2,
                    overflow: 'hidden',
                  }
                : {}),
            }}
          >
            <TextoEd clave={`promo:${oferta.id}:descripcion`} valor={oferta.descripcion} ayuda="Descripción de la promoción" />
          </div>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            marginTop: '4px',
          }}
        >
          <span
            style={{
              fontFamily: 'Montserrat, sans-serif',
              fontWeight: 800,
              fontSize: `${priceFs}px`,
              color: 'var(--cp-rust)',
            }}
          >
            {textoPrecio}
          </span>

          {independiente ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px', minWidth: 0 }}>
              <button
                type="button"
                data-testid="pedir-promo"
                onClick={handleAccion}
                disabled={motivoNoPedir !== null}
                aria-label={`Pedir esta promo ${oferta.nombre}`}
                style={{
                  minHeight: '44px',
                  padding: '0 16px',
                  borderRadius: '12px',
                  border: 0,
                  backgroundColor: motivoNoPedir ? 'var(--cp-line)' : 'var(--cp-orange)',
                  color: motivoNoPedir ? 'var(--cp-soft)' : 'var(--cp-navy)',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: motivoNoPedir ? 'not-allowed' : 'pointer',
                }}
              >
                {directoAlCarrito ? `Agregar ${lleva} + ${Number(oferta.regaloCantidad) || 1} gratis 🎁` : 'Pedir esta promo'}
              </button>
              {motivoNoPedir && (
                <span data-testid="motivo-no-pedir" style={{ fontSize: '11px', color: 'var(--cp-rust)', textAlign: 'right' }}>
                  {motivoNoPedir}
                </span>
              )}
            </div>
          ) : !sinPedir && (
          <button
            type="button"
            onClick={handleAccion}
            aria-label={`${botonLabel} ${oferta.nombre}`}
            style={{
              minHeight: '44px',
              padding: '0 16px',
              borderRadius: '12px',
              border: 0,
              backgroundColor: 'var(--cp-orange)',
              color: 'var(--cp-navy)',
              fontWeight: 800,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            {botonLabel}
          </button>
          )}
        </div>
      </div>
      {/* En un portal a <body>: la tarjeta se mueve con transform al pasar el mouse y eso encerraba la ventana fija dentro de ella */}
      {pidiendoPromo && productoVinculado && createPortal(
        <VentanaProductoCarta
          producto={productoVinculado}
          esBebida={esBebidaProducto}
          onCerrar={() => setPidiendoPromo(false)}
          promoIndependiente={{ ofertaId: String(oferta.id), nombre: oferta.nombre, lleva, tamanoValorId: oferta.alcanceTamanoValorId ?? null, paqueteId, conRegalo: true }}
          onAgregado={() => {
            setPidiendoPromo(false);
            setEligiendoRegalo(true);
          }}
        />,
        document.body,
      )}
      {eligiendoRegalo && independiente && (
        <ElegirRegaloPromo oferta={oferta} categorias={categorias} paqueteId={paqueteId} alCancelar={cancelarPaquete} onCerrar={() => setEligiendoRegalo(false)} />
      )}
    </article>
  );
}
