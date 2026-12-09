import { useEffect, useMemo, useState } from 'react';
import { CampoFotoOferta } from './CampoFotoOferta';
import { ModalConPestanas } from '../../comun/ModalConPestanas';
import { AvisoErrorOferta, ConfirmarSalir, PieOferta, primeraConError, useCambiosSinGuardar, useCierreConConfirmacion } from './modalOfertaComun';
import { OfertaItem, TamanoProductoItem } from './ofertasApi';
import { unirLista } from './regaloTextos';
import { CanalesEstado, ERROR_SIN_CANALES, SelectorCanales, SelectorVisibleCarta, canalesDesdeEstado, canalesPorDefecto, errorModalidades, estadoDesdeOferta, modalidadesDesdeEstado } from './canalesPromo';

const DIAS = [
  ['lun', 'Lun'],
  ['mar', 'Mar'],
  ['mie', 'Mié'],
  ['jue', 'Jue'],
  ['vie', 'Vie'],
  ['sab', 'Sáb'],
  ['dom', 'Dom'],
];

/** Qué compra el cliente: un producto, una o más categorías, o solo un monto. */
type Alcance = 'PRODUCTO' | 'CATEGORIAS' | 'SOLO_MONTO';

interface ModalRegaloProps {
  abierto: boolean;
  ofertaAEditar?: OfertaItem | null;
  productosDisponibles?: Array<{ id: string; nombre: string; categoriaId?: string; tamanos?: TamanoProductoItem[]; sabores?: Array<{ id: string }> }>;
  categorias?: Array<{ id: string; nombre: string }>;
  onCerrar: () => void;
  onGuardar: (datos: any) => Promise<void>;
}

/**
 * Promoción «Regalo por compra»: el cliente compra N unidades de un producto o categoría (o un monto mínimo)
 * y se lleva de regalo uno de los productos elegidos. Puede incluir delivery gratis.
 */
export function ModalRegalo({ abierto, ofertaAEditar, productosDisponibles = [], categorias = [], onCerrar, onGuardar }: ModalRegaloProps) {
  const [pestana, setPestana] = useState('cuando');
  const [verErrores, setVerErrores] = useState(false);
  const [nombre, setNombre] = useState('');
  const [alcance, setAlcance] = useState<Alcance>('PRODUCTO');
  const [productoId, setProductoId] = useState('');
  // Presentación que hay que comprar (valor de tamaño); vacío = cualquiera
  const [tamanoValorId, setTamanoValorId] = useState('');
  // Promo independiente: solo se aplica si el cliente la pide desde la carta
  const [independiente, setIndependiente] = useState(false);
  // Presentación del regalo: la más pequeña (defecto), una fija o la que elija el cliente
  const [regaloTam, setRegaloTam] = useState<'MENOR' | 'FIJO' | 'LIBRE'>('MENOR');
  const [regaloTamValor, setRegaloTamValor] = useState('');
  const [categoriaIds, setCategoriaIds] = useState<string[]>([]);
  const [lleva, setLleva] = useState('');
  const [compraMinima, setCompraMinima] = useState('');
  const [incluyeEnvioGratis, setIncluyeEnvioGratis] = useState(false);
  const [regaloIds, setRegaloIds] = useState<string[]>([]);
  const [regaloCategoriaIds, setRegaloCategoriaIds] = useState<string[]>([]);
  // Qué puede regalar: productos sueltos, una o más categorías, o ambas (el cliente escoge uno)
  const [modoProductos, setModoProductos] = useState(true);
  const [modoCategorias, setModoCategorias] = useState(false);
  const [buscarRegalo, setBuscarRegalo] = useState('');
  const [regaloCantidad, setRegaloCantidad] = useState('1');
  const [dias, setDias] = useState<string[]>([]);
  const [horaDesde, setHoraDesde] = useState('');
  const [horaHasta, setHoraHasta] = useState('');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [canales, setCanales] = useState<CanalesEstado>(canalesPorDefecto('REGALO'));
  const [limiteUsos, setLimiteUsos] = useState('');
  const [orden, setOrden] = useState('0');
  const [visibleCarta, setVisibleCarta] = useState(true);
  const [mensajeError, setMensajeError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  const [fotoArchivoId, setFotoArchivoId] = useState<string | null>(null);

  useEffect(() => {
    if (!abierto) return;
    setMensajeError('');
    setPestana('cuando');
    setVerErrores(false);
    setBuscarRegalo('');
    if (ofertaAEditar) {
      const cats = ofertaAEditar.alcanceCategoriaIds?.length
        ? ofertaAEditar.alcanceCategoriaIds
        : ofertaAEditar.alcanceCategoriaId ? [ofertaAEditar.alcanceCategoriaId] : [];
      setNombre(ofertaAEditar.nombre || '');
      setFotoUrl(ofertaAEditar.imagenUrl || null);
      setFotoArchivoId(ofertaAEditar.imagenArchivoId || null);
      setAlcance(ofertaAEditar.alcanceProductoId ? 'PRODUCTO' : cats.length ? 'CATEGORIAS' : 'SOLO_MONTO');
      setProductoId(ofertaAEditar.alcanceProductoId ? String(ofertaAEditar.alcanceProductoId) : '');
      setTamanoValorId(ofertaAEditar.alcanceTamanoValorId ? String(ofertaAEditar.alcanceTamanoValorId) : '');
      setIndependiente(ofertaAEditar.independiente === true);
      setRegaloTam(ofertaAEditar.regaloTamanoLibre ? 'LIBRE' : ofertaAEditar.regaloTamanoValorId ? 'FIJO' : 'MENOR');
      setRegaloTamValor(ofertaAEditar.regaloTamanoValorId ? String(ofertaAEditar.regaloTamanoValorId) : '');
      setCategoriaIds(cats.map(String));
      setLleva(ofertaAEditar.lleva ? String(ofertaAEditar.lleva) : '');
      setCompraMinima(ofertaAEditar.compraMinima ? String(ofertaAEditar.compraMinima) : '');
      setIncluyeEnvioGratis(ofertaAEditar.incluyeEnvioGratis === true);
      const regIds = (ofertaAEditar.regaloProductoIds || []).map(String);
      const regCats = (ofertaAEditar.regaloCategoriaIds || []).map(String);
      setRegaloIds(regIds);
      setRegaloCategoriaIds(regCats);
      setModoProductos(regIds.length > 0 || regCats.length === 0);
      setModoCategorias(regCats.length > 0);
      setRegaloCantidad(String(ofertaAEditar.regaloCantidad || 1));
      setDias((ofertaAEditar.dias || []).map((d) => DIAS[(d - 1 + 7) % 7]?.[0] || 'lun'));
      setHoraDesde(ofertaAEditar.horaDesde || '');
      setHoraHasta(ofertaAEditar.horaHasta || '');
      setFechaDesde(ofertaAEditar.fechaDesde ? ofertaAEditar.fechaDesde.slice(0, 10) : '');
      setFechaHasta(ofertaAEditar.fechaHasta ? ofertaAEditar.fechaHasta.slice(0, 10) : '');
      setCanales(estadoDesdeOferta(ofertaAEditar));
      setLimiteUsos(ofertaAEditar.limiteUsos ? String(ofertaAEditar.limiteUsos) : '');
      setOrden(String(ofertaAEditar.orden ?? 0));
      setVisibleCarta(ofertaAEditar.visibleCarta !== false);
    } else {
      setNombre('');
      setFotoUrl(null);
      setFotoArchivoId(null);
      setAlcance('PRODUCTO');
      setProductoId('');
      setTamanoValorId('');
      setIndependiente(false);
      setRegaloTam('MENOR');
      setRegaloTamValor('');
      setCategoriaIds([]);
      setLleva('');
      setCompraMinima('');
      setIncluyeEnvioGratis(false);
      setRegaloIds([]);
      setRegaloCategoriaIds([]);
      setModoProductos(true);
      setModoCategorias(false);
      setRegaloCantidad('1');
      setDias([]);
      setHoraDesde('');
      setHoraHasta('');
      setFechaDesde('');
      setFechaHasta('');
      setCanales(canalesPorDefecto('REGALO'));
      setLimiteUsos('');
      setOrden('0');
      setVisibleCarta(true);
    }
  }, [abierto, ofertaAEditar]);

  // Nombres de los regalos: de la lista de productos o, al editar, de lo que trajo el servidor.
  const nombreDe = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const r of ofertaAEditar?.regaloProductos ?? []) mapa.set(String(r.id), r.nombre);
    for (const p of productosDisponibles) mapa.set(String(p.id), p.nombre);
    return (id: string) => mapa.get(id) ?? id;
  }, [ofertaAEditar, productosDisponibles]);

  const llevaNum = parseInt(lleva, 10);
  const minimaNum = parseFloat(compraMinima.replace(',', '.'));
  const hayLleva = lleva.trim() !== '';
  const hayMinima = compraMinima.trim() !== '';

  const errorCuando = (): string | null => {
    if (!nombre.trim()) return 'Escribe el nombre de la promoción, por ejemplo «Regalo por compra de donas».';
    if (independiente && alcance !== 'PRODUCTO') return 'La promo independiente exige elegir el producto que hay que comprar.';
    // Un regalo «por sabor» (cuchareables, donas) necesita que el cliente elija el sabor: solo la promo independiente se lo pregunta
    const regaloPorSabor = modoProductos ? regaloIds.map((id) => productosDisponibles.find((p) => p.id === id)).find((p) => (p?.sabores?.length ?? 0) > 0) : undefined;
    if (!independiente && regaloPorSabor) return `«${regaloPorSabor.nombre}» se elige por sabor: marca «Promo independiente» para que el cliente escoja su regalo desde la carta.`;
    if (tamanoValorId && alcance !== 'PRODUCTO') return 'La presentación solo se puede elegir con un producto.';
    if (alcance === 'SOLO_MONTO') {
      if (!hayMinima || isNaN(minimaNum) || minimaNum <= 0) return 'Pon el monto mínimo de compra en soles (mayor que 0).';
      return null;
    }
    if (alcance === 'PRODUCTO' && !productoId) return 'Elige el producto que hay que comprar.';
    if (alcance === 'CATEGORIAS' && categoriaIds.length === 0) return 'Elige al menos una categoría.';
    if (!hayLleva || isNaN(llevaNum) || llevaNum < 1) return 'Pon cuántas unidades hay que comprar (1 o más).';
    if (hayMinima && (isNaN(minimaNum) || minimaNum < 0)) return 'La compra mínima debe ser un monto mayor o igual a 0, o déjala vacía.';
    return null;
  };
  // Lo que cuenta como regalo: solo los modos encendidos
  const prodsElegidos = modoProductos ? regaloIds : [];
  const catsElegidas = modoCategorias ? regaloCategoriaIds : [];
  // Presentaciones que tienen los productos que se regalan (los elegidos y los de las categorías elegidas), sin repetir.
  // Así un frappé solo ofrece sus tamaños de vaso y no los de otros productos (kilos, docenas…).
  const presentacionesRegalo = useMemo(() => {
    const m = new Map<string, string>();
    const enRegalo = productosDisponibles.filter(
      (p) => (modoProductos && regaloIds.includes(p.id)) || (modoCategorias && !!p.categoriaId && regaloCategoriaIds.includes(p.categoriaId)),
    );
    for (const p of enRegalo) for (const t of p.tamanos ?? []) if (t.valorId) m.set(t.valorId, t.nombre);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [productosDisponibles, modoProductos, modoCategorias, regaloIds, regaloCategoriaIds]);
  const errorRegalo = (): string | null => {
    if (prodsElegidos.length === 0 && catsElegidas.length === 0) return 'Elige al menos un producto o una categoría de regalo.';
    if (regaloTam === 'FIJO' && !regaloTamValor) return 'Elige la presentación que se regala.';
    if (regaloTam === 'FIJO' && !presentacionesRegalo.some(([id]) => id === regaloTamValor)) return 'La presentación elegida no es de los productos del regalo: elígela de nuevo.';
    const cant = parseInt(regaloCantidad, 10);
    if (isNaN(cant) || cant < 1) return 'La cantidad de regalo debe ser 1 o más.';
    return null;
  };
  const errorVigencia = (): string | null => {
    if (horaDesde && horaHasta && horaDesde >= horaHasta) return 'La hora de fin debe ser después de la hora de inicio.';
    if (fechaDesde && fechaHasta && fechaDesde > fechaHasta) return 'La fecha de inicio no puede ser después de la final.';
    if (limiteUsos.trim() && (isNaN(parseInt(limiteUsos, 10)) || parseInt(limiteUsos, 10) < 1)) return 'El límite de pedidos debe ser 1 o más, o déjalo vacío.';
    if (!canales.carta && !canales.caja && !canales.mozo && !canales.bot) return ERROR_SIN_CANALES;
    { const errMod = errorModalidades('REGALO', canales); if (errMod) return errMod; }
    return null;
  };
  const erroresPestanas = [
    { id: 'cuando', error: errorCuando() },
    { id: 'regalo', error: errorRegalo() },
    { id: 'vigencia', error: errorVigencia() },
  ];
  const marca = (id: string) => {
    const hay = verErrores && !!erroresPestanas.find((e) => e.id === id)?.error;
    return hay ? { insignia: '!', insigniaError: true } : {};
  };
  const firma = JSON.stringify([nombre, alcance, productoId, tamanoValorId, independiente, categoriaIds, lleva, compraMinima, incluyeEnvioGratis, regaloIds, regaloCategoriaIds, modoProductos, modoCategorias, regaloCantidad, dias, horaDesde, horaHasta, fechaDesde, fechaHasta, canales, limiteUsos, orden, visibleCarta, fotoArchivoId]);
  const sucio = useCambiosSinGuardar(abierto, firma);
  const { cerrar, confirmando, setConfirmando } = useCierreConConfirmacion(sucio, onCerrar);

  if (!abierto) return null;

  const alternarDia = (codigo: string) => {
    setDias((prev) => (prev.includes(codigo) ? prev.filter((d) => d !== codigo) : [...prev, codigo]));
  };
  const alternarRegalo = (id: string) => {
    setRegaloIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const alternarCategoria = (id: string) => {
    setCategoriaIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const alternarCategoriaRegalo = (id: string) => {
    setRegaloCategoriaIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // Guardar: si hay un error, salta a la primera pestaña con error y lo muestra.
  const guardar = async () => {
    setVerErrores(true);
    const e = primeraConError(erroresPestanas);
    if (e) {
      setPestana(e.id);
      setMensajeError(e.error as string);
      return;
    }
    const diasNum = dias.map((code) => DIAS.findIndex((x) => x[0] === code) + 1);

    setGuardando(true);
    setMensajeError('');
    try {
      await onGuardar({
        nombre: nombre.trim(),
        tipo: 'REGALO',
        alcanceProductoId: alcance === 'PRODUCTO' ? productoId : null,
        alcanceTamanoValorId: alcance === 'PRODUCTO' && tamanoValorId ? tamanoValorId : null,
        independiente,
        regaloTamanoLibre: regaloTam === 'LIBRE',
        regaloTamanoValorId: regaloTam === 'FIJO' ? regaloTamValor : null,
        alcanceCategoriaIds: alcance === 'CATEGORIAS' ? categoriaIds : [],
        lleva: alcance === 'SOLO_MONTO' ? null : llevaNum,
        compraMinima: hayMinima ? minimaNum : null,
        regaloProductoIds: prodsElegidos,
        regaloCategoriaIds: catsElegidas,
        regaloCantidad: parseInt(regaloCantidad, 10),
        incluyeEnvioGratis,
        dias: diasNum,
        diasSemana: diasNum,
        horaDesde: horaDesde || null,
        horaInicio: horaDesde || null,
        horaHasta: horaHasta || null,
        horaFin: horaHasta || null,
        fechaDesde: fechaDesde || null,
        fechaInicio: fechaDesde || null,
        fechaHasta: fechaHasta || null,
        fechaFin: fechaHasta || null,
        canales: canalesDesdeEstado(canales),
        modalidades: modalidadesDesdeEstado(canales.modalidades),
        limiteUsos: limiteUsos.trim() ? parseInt(limiteUsos, 10) : null,
        orden: parseInt(orden, 10) || 0,
        // La visibilidad en la carta solo se cambia al editar (el alta la deja visible)
        ...(ofertaAEditar ? { visibleCarta } : {}),
        imagenArchivoId: fotoArchivoId,
      });
      onCerrar();
    } catch (err: any) {
      setMensajeError(err.response?.data?.mensaje || err.message || 'No se pudo guardar la promoción.');
    } finally {
      setGuardando(false);
    }
  };

  const titulo = ofertaAEditar ? 'Editar regalo por compra' : 'Nuevo regalo por compra';
  const campo = { display: 'flex', flexDirection: 'column' as const, gap: '4px', fontSize: '13px', fontWeight: 700 };
  const input = { minHeight: '44px', padding: '0 10px', borderRadius: '10px', border: '1.5px solid var(--cp-line)', fontSize: '14px' };
  const filtrados = productosDisponibles.filter((p) => p.nombre.toLowerCase().includes(buscarRegalo.trim().toLowerCase()));
  const nombreCategoria = (id: string) => categorias.find((c) => String(c.id) === id)?.nombre ?? id;
  // Presentaciones del producto elegido (solo las que tienen valor de tamaño, que es lo que se guarda)
  const productoElegido = productosDisponibles.find((p) => String(p.id) === productoId);
  const tamanosProducto = alcance === 'PRODUCTO' ? (productoElegido?.tamanos ?? []).filter((t) => t.valorId) : [];
  const tamanoElegido = tamanosProducto.find((t) => t.valorId === tamanoValorId);
  const textoPresentacion = (t: TamanoProductoItem) => {
    const precio = t.precio != null && !isNaN(Number(t.precio)) ? ` · S/ ${Number(t.precio).toFixed(2)}` : '';
    return `${t.nombre} · ${t.unidades ?? 1} × ${productoElegido?.nombre ?? 'producto'}${precio}`;
  };
  const elegidosTxt = unirLista([...prodsElegidos.map(nombreDe), ...catsElegidas.map((id) => `categoría ${nombreCategoria(id)}`)]);

  return (
    <>
      <ModalConPestanas
        titulo={titulo}
        subtitulo="El cliente compra lo que pidas y se lleva de regalo uno de los productos o de una categoría que elijas."
        alCerrar={cerrar}
        bloquearCierre={guardando || confirmando}
        pestanaActiva={pestana}
        alCambiarPestana={setPestana}
        ancho={600}
        bajoPestanas={<AvisoErrorOferta mensaje={mensajeError} />}
        pie={<PieOferta sucio={sucio} alCancelar={cerrar} alGuardar={guardar} guardando={guardando} textoGuardar="Guardar" />}
        pestanas={[
          { id: 'cuando', etiqueta: '¿Cuándo aplica?', ...marca('cuando'), contenido: (
            <>
            <label style={campo}>
              Nombre de la promoción
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} style={input} maxLength={120} placeholder="Regalo por compra de donas" />
            </label>
            <CampoFotoOferta url={fotoUrl} alCambiar={(u, id) => { setFotoUrl(u); setFotoArchivoId(id); }} letra="🎁" />

            <div style={campo}>
              ¿Qué compra el cliente?
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {([
                  ['PRODUCTO', 'Un producto'],
                  ['CATEGORIAS', 'Categorías'],
                  ['SOLO_MONTO', 'Solo un monto'],
                ] as const).map(([valor, texto]) => (
                  <button
                    key={valor}
                    type="button"
                    aria-pressed={alcance === valor}
                    onClick={() => {
                      setAlcance(valor);
                      if (valor !== 'PRODUCTO') setTamanoValorId('');
                    }}
                    style={{
                      minHeight: '44px',
                      borderRadius: '9999px',
                      border: '1.5px solid var(--cp-navy)',
                      backgroundColor: alcance === valor ? 'var(--cp-navy)' : 'transparent',
                      color: alcance === valor ? 'var(--cp-cream)' : 'var(--cp-navy)',
                      padding: '0 14px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {texto}
                  </button>
                ))}
              </div>
            </div>

            {alcance === 'PRODUCTO' && (
              <label style={campo}>
                Producto que hay que comprar
                <select value={productoId} onChange={(e) => { setProductoId(e.target.value); setTamanoValorId(''); }} style={input}>
                  <option value="">Elige un producto</option>
                  {productosDisponibles.map((p) => (
                    <option key={p.id} value={p.id}>{p.nombre}</option>
                  ))}
                </select>
              </label>
            )}

            {tamanosProducto.length > 0 && (
              <label style={campo}>
                Presentación que hay que comprar
                <select value={tamanoValorId} onChange={(e) => setTamanoValorId(e.target.value)} style={input}>
                  <option value="">Cualquier presentación</option>
                  {tamanosProducto.map((t) => (
                    <option key={t.valorId} value={t.valorId}>{textoPresentacion(t)}</option>
                  ))}
                </select>
              </label>
            )}

            {alcance === 'CATEGORIAS' && (
              <div style={campo}>
                Categorías que cuentan para la compra
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', fontWeight: 600 }}>
                  {categorias.map((c) => (
                    <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '6px', minHeight: '36px', padding: '0 10px', borderRadius: '9999px', border: '1.5px solid var(--cp-line)' }}>
                      <input type="checkbox" checked={categoriaIds.includes(c.id)} onChange={() => alternarCategoria(c.id)} />
                      {c.nombre}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {alcance !== 'SOLO_MONTO' && (
              <label style={campo}>
                {tamanoElegido ? 'Cuántas presentaciones (ej. 1 media docena)' : 'Cuántas unidades (mínimo 1)'}
                <input inputMode="numeric" value={lleva} onChange={(e) => setLleva(e.target.value)} style={input} placeholder="Ej. 6" />
              </label>
            )}
            {tamanosProducto.length > 0 && (
              <div style={{ fontSize: '12px', color: 'var(--cp-soft)' }}>
                Ojo: 6 donas sueltas y 1 media docena no son lo mismo: elige la presentación exacta.
              </div>
            )}

            <label style={campo}>
              {alcance === 'SOLO_MONTO' ? 'Compra mínima S/' : 'o compra mínima S/ (opcional)'}
              <input inputMode="decimal" value={compraMinima} onChange={(e) => setCompraMinima(e.target.value)} style={input} placeholder={alcance === 'SOLO_MONTO' ? 'Ej. 60' : 'Sin mínimo en soles'} />
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 700, minHeight: '44px' }}>
              <input type="checkbox" checked={incluyeEnvioGratis} onChange={(e) => setIncluyeEnvioGratis(e.target.checked)} />
              Incluye delivery gratis
            </label>
            <div style={{ fontSize: '12px', color: 'var(--cp-soft)' }}>
              Si el pedido cumple la promo y es delivery, el envío sale gratis. Con unidades y compra mínima, cumple cualquiera de las dos.
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 700, minHeight: '44px' }}>
              <input type="checkbox" checked={independiente} onChange={(e) => setIndependiente(e.target.checked)} />
              Promo independiente (el cliente debe pedirla desde la carta)
            </label>
            <div style={{ fontSize: '12px', color: 'var(--cp-soft)' }}>
              Si está activa, el regalo y el delivery gratis solo se dan cuando el cliente toca esta promo en la carta; no se aplican solos porque el carrito tenga lo mismo. Exige elegir un producto.
            </div>
            </>
          ) },
          { id: 'regalo', etiqueta: '¿Qué regalan?', ...marca('regalo'), contenido: (
            <>
            <div style={campo}>
              ¿Qué puede elegir el cliente?
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {([
                  [modoProductos, () => setModoProductos((v) => !v), 'Productos específicos'],
                  [modoCategorias, () => setModoCategorias((v) => !v), 'Una categoría (el cliente elige uno de sus productos)'],
                ] as const).map(([on, alternar, texto]) => (
                  <button
                    key={texto}
                    type="button"
                    aria-pressed={on}
                    onClick={alternar}
                    style={{
                      minHeight: '44px',
                      borderRadius: '9999px',
                      border: '1.5px solid var(--cp-navy)',
                      backgroundColor: on ? 'var(--cp-navy)' : 'transparent',
                      color: on ? 'var(--cp-cream)' : 'var(--cp-navy)',
                      padding: '0 14px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {texto}
                  </button>
                ))}
              </div>
            </div>

            {modoProductos && (
              <>
              <div style={campo}>
                Buscar producto de regalo
                <input value={buscarRegalo} onChange={(e) => setBuscarRegalo(e.target.value)} style={input} placeholder="Escribe para filtrar" />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', maxHeight: '220px', overflowY: 'auto', border: '1px solid var(--cp-line)', borderRadius: '10px', padding: '6px' }}>
                {filtrados.map((p) => (
                  <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', minHeight: '40px', fontSize: '14px', fontWeight: 600 }}>
                    <input type="checkbox" checked={regaloIds.includes(p.id)} onChange={() => alternarRegalo(p.id)} />
                    {p.nombre}
                  </label>
                ))}
                {filtrados.length === 0 && <span style={{ fontSize: '13px', color: 'var(--cp-soft)' }}>Ningún producto coincide.</span>}
              </div>
              </>
            )}

            {modoCategorias && (
              <div style={campo}>
                Categorías de regalo
                {categorias.length === 0 && <span style={{ fontSize: '13px', color: 'var(--cp-soft)', fontWeight: 600 }}>No hay categorías cargadas.</span>}
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', fontWeight: 600 }}>
                  {categorias.map((c) => (
                    <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '6px', minHeight: '36px', padding: '0 10px', borderRadius: '9999px', border: '1.5px solid var(--cp-line)' }}>
                      <input type="checkbox" checked={regaloCategoriaIds.includes(c.id)} onChange={() => alternarCategoriaRegalo(c.id)} />
                      {c.nombre}
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div style={{ fontSize: '13px' }}>
              {elegidosTxt ? <><b>Regalos elegidos:</b> {elegidosTxt}</> : 'Todavía no hay regalos elegidos.'}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--cp-soft)' }}>
              Si eliges varios productos o una categoría, el cliente escoge uno.
            </div>
            <div style={campo} role="radiogroup" aria-label="Tamaño del regalo">
              ¿Qué tamaño se regala?
              {([
                ['MENOR', 'El más pequeño de cada producto (ej. Regular 12 oz)'],
                ['FIJO', 'Una presentación fija (ej. Grande). Si un producto no la tiene, se da la más pequeña'],
                ['LIBRE', 'El cliente elige el tamaño que quiera, sin costo'],
              ] as const).map(([valor, texto]) => (
                <label key={valor} style={{ display: 'flex', alignItems: 'center', gap: '8px', minHeight: '40px', fontSize: '14px', fontWeight: 600 }}>
                  <input type="radio" name="regalo-tamano" checked={regaloTam === valor} onChange={() => setRegaloTam(valor)} />
                  {texto}
                </label>
              ))}
              {regaloTam === 'FIJO' && (
                <select aria-label="Presentación del regalo" value={regaloTamValor} onChange={(e) => setRegaloTamValor(e.target.value)} style={input}>
                  <option value="">Elige la presentación</option>
                  {presentacionesRegalo.map(([id, nombreT]) => <option key={id} value={id}>{nombreT}</option>)}
                </select>
              )}
              {regaloTam === 'FIJO' && presentacionesRegalo.length === 0 && (
                <span style={{ fontSize: '12px', color: 'var(--cp-soft)', fontWeight: 600 }}>Elige primero los productos o categorías del regalo: aquí salen solo sus presentaciones.</span>
              )}
            </div>
            <label style={{ ...campo, maxWidth: '200px' }}>
              Unidades que se regalan
              <input inputMode="numeric" value={regaloCantidad} onChange={(e) => setRegaloCantidad(e.target.value)} style={input} />
            </label>
            </>
          ) },
          { id: 'vigencia', etiqueta: 'Vigencia y dónde', ...marca('vigencia'), contenido: (
            <>
        <div style={campo}>
          Días (si no eliges ninguno, todos los días)
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {DIAS.map(([codigo, etiqueta]) => {
              const on = dias.includes(codigo);
              return (
                <button
                  key={codigo}
                  type="button"
                  aria-pressed={on}
                  onClick={() => alternarDia(codigo)}
                  style={{
                    minHeight: '44px',
                    minWidth: '52px',
                    borderRadius: '9999px',
                    border: '1.5px solid var(--cp-navy)',
                    backgroundColor: on ? 'var(--cp-navy)' : 'transparent',
                    color: on ? 'var(--cp-cream)' : 'var(--cp-navy)',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {etiqueta}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <label style={{ ...campo, flex: '1 1 160px' }}>
            Desde las (vacío = todo el día)
            <input type="time" value={horaDesde} onChange={(e) => setHoraDesde(e.target.value)} style={input} />
          </label>
          <label style={{ ...campo, flex: '1 1 160px' }}>
            Hasta las (no incluye esa hora)
            <input type="time" value={horaHasta} onChange={(e) => setHoraHasta(e.target.value)} style={input} />
          </label>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <label style={{ ...campo, flex: '1 1 160px' }}>
            Desde el día (vacío = sin fecha)
            <input type="date" value={fechaDesde} onChange={(e) => setFechaDesde(e.target.value)} style={input} />
          </label>
          <label style={{ ...campo, flex: '1 1 160px' }}>
            Hasta el día (incluido)
            <input type="date" value={fechaHasta} onChange={(e) => setFechaHasta(e.target.value)} style={input} />
          </label>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <label style={{ ...campo, flex: '1 1 140px' }}>
            Límite de pedidos (opcional)
            <input inputMode="numeric" value={limiteUsos} onChange={(e) => setLimiteUsos(e.target.value)} style={input} placeholder="Sin límite" />
          </label>
          <label style={{ ...campo, flex: '0 1 100px' }}>
            Orden
            <input inputMode="numeric" value={orden} onChange={(e) => setOrden(e.target.value)} style={input} />
          </label>
        </div>

        <SelectorCanales id="regalo-canal" tipo="REGALO" valor={canales} onChange={setCanales} />
        {ofertaAEditar && <SelectorVisibleCarta id="regalo-visible-carta" visibleCarta={visibleCarta} onChange={setVisibleCarta} />}
            </>
          ) },
        ]}
      />
      <ConfirmarSalir abierto={confirmando} alSalir={() => { setConfirmando(false); onCerrar(); }} alQuedarse={() => setConfirmando(false)} />
    </>
  );
}
