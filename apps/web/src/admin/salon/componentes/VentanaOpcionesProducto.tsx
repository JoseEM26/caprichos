import { useState, useMemo, useEffect, useRef } from 'react';
import '../salon.css';
import { CarruselProducto, fotosDelCarrusel } from '../../../comun/CarruselProducto';
import {
  ProductoCarta,
  TamanoCarta as TamanoProducto,
  OpcionCarta as OpcionProducto,
  GrupoOpcionesCarta as GrupoOpciones,
} from '../../../carta/tipos';
import type { OfertaItem } from '../../ofertas/ofertasApi';
import { alternarEleccion } from '../../../carta/eleccionGrupo';
import { SelectorSaboresMezcla } from '../../../comun/SelectorSaboresMezcla';
import { Miniatura } from '../../../comun/Miniatura';
import { fotoBotonTamano, fotoOpcion, saboresConFoto, todasFotosFilas } from '../../../comun/fotosOpcionales';
import { Reparto, aArreglo, faltanUnidades, recortarAlTope, repartoValido } from '../../../comun/saboresMezcla';
import {
  AvisoAlternativasCombo,
  bebidasElegidas,
  bebidasFijasCombo,
  envasesCombo,
  comboConBebidas,
  eleccionesCombo,
  ParteOpcionalTarjeta,
  partesOpcionales,
  llevadasOpcional,
  recargoOpcionales,
  esGrupoBebidaDuplicado,
  faltaElegirPaquete,
  filtrarPaquetes,
  gruposPaquetes,
  SelectorPaqueteCombo,
  faltaElegirJuguetes,
  lugaresElegidos,
  faltaElegirReemplazo,
  notaReemplazos,
  partesConAlternativas,
  partesEleccion,
  ofertaConTamano,
  precioComboDeTamano,
  ResumenPartesFijas,
  repartoAlternativa,
  unirElecciones,
  usosDeSabor,
} from '../../../carta/ReemplazoCombo';
import { PasosBebidaCombo, etiquetaBebida } from '../../../carta/PasosBebidaCombo';
import { SelectorEleccionCombo, resumenReparto } from '../../../carta/SelectorEleccionCombo';
import { useUmbralesStock } from '../../../carta/umbralesStock';
import { AsistenteCombo } from '../../../comun/combo/AsistenteCombo';
import { CamposVasos } from '../../../comun/combo/CamposVasos';
import { TextoResumenCombo, type DatosResumenCombo } from '../../../comun/combo/TextoResumenCombo';
import { agruparSecciones, claveSeccion, decisionesDe, pasosCombo, UMBRAL_ASISTENTE, type EntradaPasos } from '../../../comun/combo/pasosCombo';
import { Confirmar } from '../../../comun/Confirmar';
import { useDialogoAccesible } from '../../../comun/useDialogoAccesible';
import { etiquetaUltimos, infoStockDe, topeAgregable, topeTamano } from '../../../carta/stock';
import { maximoMezclas, totalElegido } from '../../../comun/saboresMezcla';

export interface ConfiguracionUnidad {
  opciones: OpcionProducto[];
  nombreVaso: string;
}

export interface ProductoConfigurado {
  producto: ProductoCarta;
  tamano: TamanoProducto | null;
  cantidad: number;
  nota: string;
  /** Combo con parte fija: el combo y lo elegido en cada parte (principal o reemplazo) */
  ofertaId?: string;
  comboElecciones?: { parteId: string; productoId: string }[];
  opcionesGlobales: OpcionProducto[];
  unidades: ConfiguracionUnidad[];
  /** Combo con bebidas: un nombre de envase por bebida (unidad 1: bebida 1, bebida 2...; vacío si no se escribe) */
  nombresBebidas?: string[];
  /** Categoría del producto: de ella depende si se pide el nombre por vaso (solo bebidas). */
  categoriaNombre?: string;
  /** Mezcla de sabores: unidades por media docena o docena y cuántas de cada sabor */
  unidadesPorMezcla?: number;
  sabores?: { saborId: string; cantidad: number; nombre?: string }[];
  precioUnitario: number;
  precioTotal: number;
}

export interface VentanaOpcionesProductoProps {
  producto: ProductoCarta | null;
  alCerrar: () => void;
  alAgregar: (config: ProductoConfigurado) => void;
  /** Combo vinculado al producto: avisa si una parte fija se agotó y ofrece reemplazos */
  oferta?: OfertaItem | null;
  /** Unidades de este producto que ya van en el pedido (todas sus líneas): descuentan del saldo */
  enCarrito?: number;
  /** Categoría del producto: de ella depende si se pide el nombre por vaso (solo bebidas). */
  categoriaNombre?: string;
  /** Nombre del cliente del pedido: da el atajo «Usar el nombre del cliente» para los vasos sin nombre. */
  nombreCliente?: string;
}

const recortar = (t: string, n: number): string => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

export function VentanaOpcionesProducto({
  producto,
  alCerrar,
  alAgregar,
  oferta = null,
  enCarrito = 0,
  categoriaNombre,
  nombreCliente = '',
}: VentanaOpcionesProductoProps) {
  if (!producto) return null;

  // Variantes / Tamaños
  const tamanos = producto.tamanos || [];
  const [tamanoSeleccionado, setTamanoSeleccionado] = useState<TamanoProducto | null>(
    tamanos.length > 0 ? tamanos[0] : null,
  );

  // Cantidad total
  const [cantidad, setCantidad] = useState(1);

  // Modo DT-62 (personalización por unidad)
  const [personalizarPorUnidad, setPersonalizarPorUnidad] = useState(false);
  const [unidadActualIdx, setUnidadActualIdx] = useState(0);

  // Opciones seleccionadas por unidad (o globales si !personalizarPorUnidad)
  const [opcionesPorUnidad, setOpcionesPorUnidad] = useState<Record<number, OpcionProducto[]>>({
    0: [],
  });

  // Nombres de stickers para bebidas
  const [nombresPorUnidad, setNombresPorUnidad] = useState<Record<number, string>>({
    0: '',
  });
  const [avisoNombres, setAvisoNombres] = useState(false);

  // Combo: reemplazos de partes fijas agotadas
  // Complemento con paquetes: se elige UNO y el armado usa solo las piezas de ese paquete
  const [paquetes, setPaquetes] = useState<Record<string, string>>({});
  const ofertaCombo = useMemo(() => ofertaConTamano(filtrarPaquetes(oferta, paquetes), tamanoSeleccionado?.tamanoValorId), [oferta, paquetes, tamanoSeleccionado?.tamanoValorId]);
  const partesRe = useMemo(() => partesConAlternativas(ofertaCombo), [ofertaCombo]);
  // Sin alternativa elegida al inicio: el cliente la escoge (no se asigna sola)
  const [reemplazos, setReemplazos] = useState<Record<string, string>>({});
  // Partes opcionales (papas): cuántas lleva el cliente; sin tocar, lo marcado por defecto
  const [opcionales, setOpcionales] = useState<Record<string, number>>({});
  const comboAgotado = oferta?.disponible === false;
  // Partes A_ELECCION con lista (juguetes): cuántas de cada opción; el total depende de la cantidad del combo
  const partesJug = useMemo(() => partesEleccion(ofertaCombo, reemplazos), [ofertaCombo, reemplazos]);
  const [juguetes, setJuguetes] = useState<Record<string, Reparto>>({});
  // Partes de bebidas: la bebida elegida en cada paso «Bebida N» (clave del producto; '' = sin elegir)
  const [bebidas, setBebidas] = useState<Record<string, string[]>>({});

  // Nota de cocina
  const [notaCocina, setNotaCocina] = useState('');

  // Mezcla de sabores (donas y galletas): el reparto se recorta al total y al stock de cada sabor
  const [valorSabores, setValorSabores] = useState<Reparto>({});
  const saborMode = producto.saboresConStock === true;
  // Con stock por sabor, los grupos obligatorios heredados («Sabor» de empanadas) no se muestran ni se exigen
  const gruposVisibles = useMemo(
    () => {
      // Un combo con bebidas por categoría las pide en pasos «Bebida 1..N»: los grupos del anfitrión que repiten ese rol se ocultan
      const grupos = comboConBebidas(oferta) ? (producto.grupos || []).filter((g) => !esGrupoBebidaDuplicado(g.nombre)) : producto.grupos || [];
      return saborMode ? grupos.filter((g) => !(g.obligatorio || (g.minimo && g.minimo > 0))) : grupos;
    },
    [producto, saborMode, oferta],
  );
  const unidadesMezcla = tamanoSeleccionado?.unidades ?? 1;
  // Unidades sueltas (sin tamano o tamano de 1): se reparte lo que se quiera entre los sabores y la cantidad es la suma
  const libre = saborMode && unidadesMezcla === 1;
  const total = libre ? Infinity : unidadesMezcla * cantidad;
  const saboresDisp = (producto.sabores ?? []).map((s) => ({ id: s.id, nombre: s.nombre, disponible: s.disponible, quedan: s.quedan ?? null }));
  const valorSaboresOk = saborMode ? recortarAlTope(valorSabores, saboresDisp, total) : {};
  useEffect(() => {
    if (saborMode && JSON.stringify(valorSaboresOk) !== JSON.stringify(valorSabores)) setValorSabores(valorSaboresOk);
  });
  const llevas = totalElegido(valorSaboresOk);
  useEffect(() => {
    if (libre && cantidad !== Math.max(1, llevas)) setCantidad(Math.max(1, llevas));
  });
  const saboresListos = !saborMode || (libre ? llevas > 0 : repartoValido(valorSaboresOk, total, saboresDisp));
  // Stock sin sabores: cada tamaño consume sus unidades (1/2 docena = 6); el tope son las que quedan menos el pedido
  const infoStock = infoStockDe(producto);
  const umbrales = useUmbralesStock(true);
  const libres = topeAgregable(infoStock, enCarrito);
  // Con sabores, el tope son las mezclas que caben en lo que queda de cada sabor (ya descontado lo de otras líneas)
  const tamanoSinStock = (unidades: number) => (saborMode ? maximoMezclas(saboresDisp, unidades) === 0 : libres !== null && unidades > libres);
  const tope = saborMode ? maximoMezclas(saboresDisp, unidadesMezcla) : topeTamano(infoStock, enCarrito, unidadesMezcla);
  const enTopeStock = tope !== null && cantidad >= tope;
  // Aviso visible: sin él, el botón solo quedaba apagado sin decir por qué
  const sinStock = tope === 0;
  const avisoStock = sinStock
    ? `No hay stock de ${producto.nombre} en la producción de hoy.`
    : enTopeStock && tope !== null
      ? `Solo quedan ${tope} con el stock de hoy: no se puede agregar más.`
      : null;
  const franjaUltimos = infoStock.quedan !== 0 ? etiquetaUltimos(infoStock, producto.nombre, umbrales) : null;
  useEffect(() => {
    if (tope !== null && cantidad > Math.max(1, tope)) setCantidad(Math.max(1, tope));
  }, [tope, cantidad]);

  // Búsqueda en grupos
  const [busquedaGrupo, setBusquedaGrupo] = useState<Record<string, string>>({});
  // Asistente por pasos del armado (combos con 3 o más decisiones, igual que la carta)
  const [indicePaso, setIndicePaso] = useState(0);
  // Bebida dentro de un paso de bebidas con varias («Bebida 2 de 4»)
  const [subPaso, setSubPaso] = useState(0);
  const irPaso = (i: number) => {
    setIndicePaso(i);
    setSubPaso(0);
  };
  const [confirmarSalida, setConfirmarSalida] = useState(false);
  const dialogoRef = useRef<HTMLDivElement>(null);

  // Bebidas del combo (grupos «Bebida 1 · Bebida»): cada una lleva su nombre de envase, opcional
  const gruposBebida = useMemo(
    () => gruposVisibles.filter((g) => g.nombre.includes(' · ') && /^bebida/i.test(g.nombre.split(' · ')[1].trim())),
    [gruposVisibles],
  );
  // Lo elegido en todas las partes (contadores y pasos de bebidas)
  const elegido = unirElecciones(partesJug, juguetes, bebidas, cantidad);
  // Sin esos grupos, cada paso de la parte de bebidas es una bebida con su envase
  // Las bebidas fijas del combo (siempre incluidas) también llevan nombre de vaso: el servidor lo exige
  const nFijas = bebidasFijasCombo(ofertaCombo).reduce((a, b) => a + b.cantidad, 0);
  const nB = (gruposBebida.length || partesJug.filter((p) => p.bebidas).reduce((a, p) => a + p.cantidad, 0)) + nFijas;
  const envases = nFijas > 0 ? envasesCombo(ofertaCombo, partesJug, elegido) : bebidasElegidas(partesJug, elegido);
  const [nombresCombo, setNombresCombo] = useState<Record<number, string>>({});

  // Es bebida por su CATEGORÍA (igual que la carta): Frappes, Iced, Frozen, Calientes o «bebida».
  // Antes también miraba el nombre del producto y «Torta de chocolate» pedía un nombre como si fuera un vaso.
  const esBebida = useMemo(() => {
    if (nB > 0) return false;
    const cat = String(categoriaNombre ?? (producto as any).categoria?.nombre ?? (producto as any).categoriaNombre ?? '').toLowerCase();
    return ['frappe', 'iced', 'frozen', 'caliente', 'bebida'].some((k) => cat.includes(k));
  }, [producto, nB, categoriaNombre]);

  // Los extras de las partes opcionales suman al precio del combo (el servidor los recalcula)
  const precioBase = (tamanoSeleccionado ? tamanoSeleccionado.precio : producto.precio || 0) + recargoOpcionales(ofertaCombo, opcionales);

  // Obtener opciones de la unidad actual
  const opcionesActuales = opcionesPorUnidad[personalizarPorUnidad ? unidadActualIdx : 0] || [];

  // Alternar opción
  // Fila tocada por último (tamaño, sabor u opción): el carrusel salta a su foto
  const [foco, setFoco] = useState<{ url: string; n: number } | null>(null);
  const enfocar = (url?: string | null) => { const u = url || producto.fotoUrl; if (u) setFoco((f) => ({ url: u, n: (f?.n ?? 0) + 1 })); };
  const alternarOpcion = (grupo: GrupoOpciones, opcion: OpcionProducto) => {
    const idx = personalizarPorUnidad ? unidadActualIdx : 0;
    const lista = opcionesPorUnidad[idx] || [];

    // Elegidas de este grupo; la regla de elección vive en alternarEleccion (igual que la carta)
    const deEsteGrupo = (o: OpcionProducto) => grupo.opciones.some((go: OpcionProducto) => go.id === o.id);
    const reglas = (grupo as any).tipo === 'RADIO' ? { minimo: grupo.minimo, maximo: 1 } : grupo;
    const nuevas = alternarEleccion(reglas, lista.filter(deEsteGrupo).map((o) => o.id), opcion.id);
    const nuevaLista: OpcionProducto[] = [
      ...lista.filter((o) => !deEsteGrupo(o)),
      ...grupo.opciones.filter((go: OpcionProducto) => nuevas.includes(go.id)),
    ];

    setOpcionesPorUnidad((prev) => ({
      ...prev,
      [idx]: nuevaLista,
    }));
  };

  // Calcular precio de una unidad
  const calcularPrecioUnidad = (idx: number) => {
    const opts = opcionesPorUnidad[idx] || [];
    const extra = opts.reduce((acc, o) => acc + (Number(o.precioExtra || 0)), 0);
    return precioBase + extra;
  };

  // Precio total
  const precioTotal = useMemo(() => {
    if (!personalizarPorUnidad) {
      const opts = opcionesPorUnidad[0] || [];
      const extra = opts.reduce((acc, o) => acc + (Number(o.precioExtra || 0)), 0);
      return (precioBase + extra) * cantidad;
    }
    let total = 0;
    for (let i = 0; i < cantidad; i++) {
      total += calcularPrecioUnidad(i);
    }
    return total;
  }, [precioBase, cantidad, personalizarPorUnidad, opcionesPorUnidad]);

  // Validar selecciones obligatorias
  const gruposFaltantes = useMemo(() => {
    const faltantes: string[] = [];
    for (const g of gruposVisibles) {
      if (g.obligatorio || (g.minimo && g.minimo > 0)) {
        const minReq = g.minimo || 1;
        const seleccionadas = opcionesActuales.filter((o) =>
          g.opciones.some((go) => go.id === o.id),
        );
        if (seleccionadas.length < minReq) {
          faltantes.push(g.nombre);
        }
      }
    }
    return faltantes;
  }, [gruposVisibles, opcionesActuales]);

  // Qué falta, en palabras: alimenta el botón («Falta elegir: Bebida 2»)
  const faltaTexto = [
    ...partesJug.flatMap((p) => {
      const tot = p.cantidad * cantidad;
      if (p.bebidas) return Array.from({ length: tot }, (_, i) => i).filter((i) => !(bebidas[p.parteId] ?? [])[i]).map((i) => `Bebida ${i + 1}`);
      return lugaresElegidos(p, elegido[p.parteId] ?? {}) !== tot ? [`Elige ${tot} opción(es)`] : [];
    }),
    ...gruposFaltantes,
  ].join(' · ');

  const puedeAgregar =
    gruposFaltantes.length === 0 &&
    !comboAgotado &&
    (tope === null || (tope > 0 && cantidad <= tope)) &&
    !faltaElegirPaquete(oferta, paquetes) &&
    !faltaElegirReemplazo(partesRe, reemplazos) &&
    !faltaElegirJuguetes(partesJug, elegido, cantidad) &&
    saboresListos;

  // El nombre de cada vaso es obligatorio (bebida suelta o bebidas de un combo): va en la etiqueta
  const totalVasos = nB > 0 ? cantidad * nB : esBebida ? cantidad : 0;
  const nombreDelVaso = (k: number): string => (nB > 0 ? nombresCombo[k] : nombresPorUnidad[k]) ?? '';
  const nombresFaltantes = Array.from({ length: totalVasos }, (_, k) => k).filter((k) => !nombreDelVaso(k).trim());
  const textoFaltaNombre = (k: number): string => (nB > 0 || cantidad > 1 ? `Escribe el nombre del vaso de la Bebida ${(nB > 0 ? k % nB : k) + 1}` : 'Escribe el nombre del vaso de la bebida');
  const usarNombreCliente = () => {
    const nombre = nombreCliente.trim().slice(0, 30);
    const rellenar = (prev: Record<number, string>) => {
      const sig = { ...prev };
      for (let k = 0; k < totalVasos; k++) if (!(sig[k] ?? '').trim()) sig[k] = nombre;
      return sig;
    };
    if (nB > 0) setNombresCombo(rellenar);
    else setNombresPorUnidad(rellenar);
  };
  const botonNombreCliente = nombreCliente.trim() ? (
    <button
      type="button"
      onClick={usarNombreCliente}
      style={{ alignSelf: 'flex-start', minHeight: '36px', borderRadius: '10px', border: '1.5px solid var(--cp-line)', background: 'var(--cp-white)', color: 'var(--cp-navy)', padding: '0 10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
    >
      Usar el nombre del cliente
    </button>
  ) : null;

  const handleAgregar = () => {
    if (!puedeAgregar) return;

    if (nombresFaltantes.length > 0) {
      setAvisoNombres(true);
      const campo = document.getElementById(`nombre-bebida-${nombresFaltantes[0]}`);
      campo?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      campo?.focus();
      return;
    }

    const unidades: ConfiguracionUnidad[] = [];
    if (personalizarPorUnidad) {
      for (let i = 0; i < cantidad; i++) {
        unidades.push({
          opciones: opcionesPorUnidad[i] || [],
          nombreVaso: nombresPorUnidad[i] || '',
        });
      }
    } else {
      for (let i = 0; i < cantidad; i++) {
        unidades.push({
          opciones: opcionesPorUnidad[0] || [],
          nombreVaso: nombresPorUnidad[i] || nombresPorUnidad[0] || '',
        });
      }
    }

    const elecciones = eleccionesCombo(ofertaCombo, reemplazos, elegido, opcionales);
    alAgregar({
      producto,
      ...(saborMode
        ? {
            unidadesPorMezcla: unidadesMezcla,
            sabores: aArreglo(valorSaboresOk).map((s) => ({ ...s, nombre: saboresDisp.find((x) => x.id === s.saborId)?.nombre })),
          }
        : {}),
      ...(oferta && elecciones.length > 0 ? { ofertaId: String(oferta.id), comboElecciones: elecciones } : {}),
      tamano: tamanoSeleccionado,
      cantidad,
      nota: [notaReemplazos(partesRe, reemplazos), notaCocina.trim()].filter(Boolean).join(' · '),
      opcionesGlobales: opcionesPorUnidad[0] || [],
      unidades,
      ...(nB > 0 ? { nombresBebidas: Array.from({ length: cantidad * nB }, (_, i) => (nombresCombo[i] ?? '').trim()) } : {}),
      precioUnitario: precioTotal / cantidad,
      precioTotal,
    });
    alCerrar();
  };

  // Pasos del armado: regla compartida con la carta (comun/combo/pasosCombo)
  const seccionesMozo = agruparSecciones(gruposVisibles, (g) => {
    const minimo = g.obligatorio || (g.minimo && g.minimo > 0) ? g.minimo || 1 : 0;
    return minimo === 0 || opcionesActuales.filter((o) => g.opciones.some((go) => go.id === o.id)).length >= minimo;
  });
  const entradaPasos: EntradaPasos = {
    tamano: { hay: tamanos.length > 0, elegido: tamanoSeleccionado !== null },
    grupoPaquete: gruposPaquetes(oferta).map((g) => g.grupo).join(' / '),
    paqueteElegido: !faltaElegirPaquete(oferta, paquetes),
    alternativas: partesRe.map((p) => ({ parteId: p.parteId, faltante: p.faltanteNombre, elegida: !!reemplazos[p.parteId] })),
    bebidas: partesJug.filter((p) => p.bebidas).map((p) => ({ parteId: p.parteId, slots: Array.from({ length: p.cantidad * cantidad }, (_, i) => ({ indice: i, hecho: !!(bebidas[p.parteId] ?? [])[i] })) })),
    piezas: partesJug.filter((p) => !p.bebidas).map((p) => ({ parteId: p.parteId, faltan: p.cantidad * cantidad - lugaresElegidos(p, elegido[p.parteId] ?? {}) })),
    secciones: seccionesMozo,
    nombres: {
      total: nB > 0 ? cantidad * nB : 0,
      faltan: nombresFaltantes.length,
      primera: nombresFaltantes.length > 0 ? textoFaltaNombre(nombresFaltantes[0]) : '',
    },
    opcionales: partesOpcionales(ofertaCombo).length > 0,
  };
  const pasosAsistente = oferta && !comboAgotado && !saborMode ? pasosCombo(entradaPasos) : [];
  const asistente = pasosAsistente.length > 0 && decisionesDe(pasosAsistente) >= UMBRAL_ASISTENTE;
  const pasoObj = asistente ? pasosAsistente[Math.min(indicePaso, pasosAsistente.length)] : undefined;
  const pasoActual = pasoObj?.id;
  const subIdx = Math.min(subPaso, (pasoObj?.slots?.length ?? 1) - 1);
  const slotActual = pasoObj?.slots?.[subIdx];
  // En modo asistente, cada bloque se muestra solo en su paso (o en el paso que lo hospeda: extras, nombres, nota)
  const vis = (id: string): boolean => !asistente || pasoActual === id || !!pasoObj?.incluye?.includes(id);
  const hayElecciones =
    Object.values(opcionesPorUnidad).some((a) => (a ?? []).length > 0) ||
    Object.values(nombresCombo).some((n) => (n ?? '').trim() !== '') ||
    notaCocina.trim() !== '' ||
    Object.values(bebidas).some((a) => a.some(Boolean));
  // Esc y la X piden confirmación si ya hay elecciones; sin elecciones cierran directo
  const pedirCierre = () => {
    if (!hayElecciones) alCerrar();
    else setConfirmarSalida(true);
  };
  const alTeclear = useDialogoAccesible(dialogoRef, pedirCierre);

  const controlCantidad = (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={() => {
                if (cantidad > 1) {
                  setCantidad((c) => c - 1);
                  if (unidadActualIdx >= cantidad - 1) {
                    setUnidadActualIdx(Math.max(0, cantidad - 2));
                  }
                }
              }}
              aria-label="Menos cantidad"
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '22px',
                border: '1.5px solid var(--cp-navy)',
                background: 'transparent',
                fontWeight: 800,
                fontSize: '20px',
                cursor: 'pointer',
              }}
            >
              −
            </button>
            <b style={{ minWidth: '24px', textAlign: 'center', fontSize: '16px' }}>
              {cantidad}
            </b>
            <button
              type="button"
              onClick={() => setCantidad((c) => (enTopeStock ? c : c + 1))}
              disabled={enTopeStock}
              aria-label="Más cantidad"
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '22px',
                border: '1.5px solid var(--cp-navy)',
                background: 'transparent',
                fontWeight: 800,
                fontSize: '20px',
                opacity: enTopeStock ? 0.35 : 1,
                cursor: enTopeStock ? 'not-allowed' : 'pointer',
              }}
            >
              +
            </button>
          </div>
  );

  // Lo elegido en texto para el resumen final (tarjeta de pedido)
  const datosResumen: DatosResumenCombo = {
    nombre: producto.nombre,
    tamano: tamanoSeleccionado?.nombre,
    bebidas: partesJug.filter((p) => p.bebidas).flatMap((p) => (bebidas[p.parteId] ?? []).slice(0, p.cantidad * cantidad).filter(Boolean).map((c) => etiquetaBebida(p, c))),
    secciones: Array.from(new Set(gruposVisibles.map((g) => claveSeccion(g.nombre)))).map((k) => ({
      titulo: k,
      elegidos: gruposVisibles.filter((g) => claveSeccion(g.nombre) === k).flatMap((g) => g.opciones.filter((o) => opcionesActuales.some((a) => a.id === o.id)).map((o) => o.nombre)),
    })),
    otros: partesJug.filter((p) => !p.bebidas).map((p) => resumenReparto(p, elegido[p.parteId] ?? {}, undefined, ' + ')).filter(Boolean),
    extras: partesOpcionales(ofertaCombo).flatMap((o) => {
      const extras = Math.max(0, llevadasOpcional(o, opcionales) - o.incluidas);
      return extras > 0 ? [`${extras} ${o.nombre} extra (S/ ${(extras * o.precioExtra).toFixed(2)})`] : [];
    }),
    vasos: nB > 0 ? Array.from({ length: cantidad * nB }, (_, i) => (nombresCombo[i] ?? '').trim()).filter(Boolean) : [],
    nota: notaCocina,
  };

  return (
    <div
      ref={dialogoRef}
      onKeyDown={alTeclear}
      role="dialog"
      aria-modal="true"
      aria-label="Opciones del producto"
      className="salon-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 75,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Fondo oscuro */}
      <div
        onClick={pedirCierre}
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 65,
          background: 'rgba(11, 44, 62, 0.6)',
        }}
      />

      {/* Modal */}
      <div
        className="salon-panel"
        style={{
          position: 'relative',
          zIndex: 70,
          width: 'min(760px, calc(100% - 24px))',
          maxHeight: asistente ? 'min(90dvh, calc(100% - 24px))' : 'calc(100% - 24px)',
          overflowY: asistente ? 'hidden' : 'auto',
          background: 'var(--cp-cream)',
          borderRadius: '20px',
          boxShadow: '0 20px 50px rgba(11, 44, 62, 0.45)',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        {/* Cabecera */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '8px',
          }}
        >
          <div>
            <div
              style={{
                fontFamily: 'Montserrat, sans-serif',
                fontWeight: 800,
                fontSize: '20px',
                lineHeight: '26px',
                color: 'var(--cp-navy)',
              }}
            >
              {producto.nombre}
            </div>
            {(precioComboDeTamano(oferta, tamanoSeleccionado?.tamanoValorId)?.descripcion || producto.descripcion) && (
              <div
                style={{
                  fontSize: '13px',
                  lineHeight: '18px',
                  color: 'var(--cp-soft)',
                }}
              >
                {precioComboDeTamano(oferta, tamanoSeleccionado?.tamanoValorId)?.descripcion || producto.descripcion}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={pedirCierre}
            aria-label="Cerrar"
            style={{
              flex: 'none',
              width: '44px',
              height: '44px',
              borderRadius: '22px',
              border: '1.5px solid var(--cp-navy)',
              background: 'transparent',
              color: 'var(--cp-navy)',
              fontSize: '20px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            ×
          </button>
        </div>

        {(() => {
          const fotos = fotosDelCarrusel(producto.fotoUrl, producto.imagenes, ...todasFotosFilas(producto), ...(oferta?.combosPrecio ?? []).map((c) => c.fotoUrl));
          return fotos.length > 1 ? <CarruselProducto fotos={fotos} nombre={producto.nombre} foco={foco?.url} focoN={foco?.n} alto={180} /> : null;
        })()}

        <AsistenteCombo
          activo={asistente}
          pasos={pasosAsistente}
          indice={Math.min(indicePaso, pasosAsistente.length)}
          alCambiarIndice={irPaso}
          subIndice={subIdx}
          alCambiarSub={setSubPaso}
          resumenTexto={<TextoResumenCombo d={datosResumen} />}
          cantidad={!libre ? controlCantidad : undefined}
          titulo={producto.nombre}
          precio={precioTotal}
          resumen={[tamanoSeleccionado?.nombre ?? '', ...partesJug.map((p) => (p.bebidas ? '' : resumenReparto(p, elegido[p.parteId] ?? {}, undefined, ' + '))), ...partesJug.filter((p) => p.bebidas).map((p) => (bebidas[p.parteId] ?? []).slice(0, p.cantidad * cantidad).filter(Boolean).map((c) => etiquetaBebida(p, c)).join(' + '))].filter(Boolean).join(' · ')}
          puedeAgregar={puedeAgregar && nombresFaltantes.length === 0}
          textoAgregar={nombresFaltantes.length > 0 ? textoFaltaNombre(nombresFaltantes[0]) : faltaTexto ? `Falta elegir: ${faltaTexto}` : 'Revisa las opciones'}
          alAgregar={handleAgregar}
          avisosPie={
            <>
              {avisoStock && (
                <div role="alert" data-testid="aviso-stock" style={{ background: sinStock ? 'var(--cp-rust)' : '#FFF3C4', color: sinStock ? '#FFFFFF' : 'var(--cp-navy)', fontWeight: 800, fontSize: '13px', borderRadius: '12px', padding: '8px 12px' }}>
                  {avisoStock}
                </div>
              )}
              {saborMode && !saboresListos && (
                <div role="status" style={{ fontSize: '13px', fontWeight: 700, color: 'var(--cp-rust)' }}>
                  {libre ? 'Elige al menos un sabor' : `Elige los sabores: faltan ${faltanUnidades(valorSaboresOk, total)}`}
                </div>
              )}
            </>
          }
        >
        {avisoStock && !asistente && (
          <div role="alert" data-testid="aviso-stock" style={{ background: sinStock ? 'var(--cp-rust)' : '#FFF3C4', color: sinStock ? '#FFFFFF' : 'var(--cp-navy)', fontWeight: 800, fontSize: '14px', borderRadius: '12px', padding: '10px 14px' }}>
            {avisoStock}
          </div>
        )}

        {/* Variantes / Tamaños */}
        {franjaUltimos && (
          <div data-testid="ultimos-ventana" style={{ alignSelf: 'flex-start', background: 'var(--cp-rust)', color: '#FFFFFF', fontWeight: 800, fontSize: '13px', borderRadius: '9999px', padding: '4px 14px' }}>
            {franjaUltimos}
          </div>
        )}

        {tamanos.length > 0 && vis('tamano') && (
          <div>
            <div style={{ fontWeight: 800, marginBottom: '6px', color: 'var(--cp-navy)' }}>
              Tamaño o presentación
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {tamanos.map((v) => {
                const activo = tamanoSeleccionado?.id === v.id;
                const noCabe = tamanoSinStock(v.unidades ?? 1);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => { setTamanoSeleccionado(v); enfocar(precioComboDeTamano(oferta, v.tamanoValorId)?.fotoUrl || v.fotoUrl); }}
                    disabled={noCabe}
                    style={{
                      minHeight: '44px',
                      padding: noCabe ? '4px 14px' : '0 14px',
                      borderRadius: '12px',
                      border: '1.5px solid var(--cp-navy)',
                      background: activo && !noCabe ? 'var(--cp-navy)' : 'transparent',
                      color: activo && !noCabe ? 'var(--cp-cream)' : 'var(--cp-navy)',
                      fontWeight: 700,
                      fontSize: '13px',
                      opacity: noCabe ? 0.5 : 1,
                      cursor: noCabe ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <Miniatura url={fotoBotonTamano(producto, v)} tamano={28} />
                    {v.nombre} · S/ {Number(v.precio || 0).toFixed(2)}
                    {noCabe && (
                      <span style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--cp-rust)' }}>
                        {libres && libres > 0 ? `Solo quedan ${libres}` : 'No hay stock suficiente'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {saborMode && (
          <SelectorSaboresMezcla sabores={saboresConFoto(saboresDisp, producto)} total={total} libre={libre} valor={valorSaboresOk} onCambio={(nuevo) => {
            const subio = Object.keys(nuevo).find((id) => (nuevo[id] ?? 0) > (valorSabores[id] ?? 0));
            if (subio) enfocar((producto.sabores ?? []).find((x) => x.id === subio)?.fotoUrl);
            setValorSabores(nuevo);
          }} />
        )}

        {/* Grupos de opciones */}
        {gruposVisibles.map((g) => {
          if (asistente && !vis(`sec-${claveSeccion(g.nombre)}`)) return null;
          const qBuscada = (busquedaGrupo[g.id] || '').toLowerCase().trim();
          const opcionesVisibles = qBuscada
            ? g.opciones.filter((o) => o.nombre.toLowerCase().includes(qBuscada))
            : g.opciones;

          const esUnica = (g as any).tipo === 'RADIO' || g.maximo === 1;
          const reqTexto = g.obligatorio
            ? 'Obligatorio · elige 1'
            : g.maximo
            ? `Opcional · hasta ${g.maximo}`
            : 'Opcional';

          const seleccionadasGrupo = opcionesActuales.filter((op) =>
            g.opciones.some((go) => go.id === op.id),
          );

          return (
            <div key={g.id}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                  marginBottom: '6px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 800, fontSize: '14px', color: 'var(--cp-navy)' }}>
                    {g.nombre}
                  </span>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '2px 8px',
                      borderRadius: '9999px',
                      fontSize: '11px',
                      fontWeight: 800,
                      letterSpacing: '0.03em',
                      background: g.obligatorio ? '#FDE8E4' : '#EFE6D5',
                      color: g.obligatorio ? 'var(--cp-rust)' : 'var(--cp-soft)',
                    }}
                  >
                    {g.obligatorio ? 'OBLIGATORIO' : 'OPCIONAL'}
                  </span>
                </div>
                <span style={{ fontSize: '12px', color: 'var(--cp-soft)', fontWeight: 600 }}>
                  {reqTexto}
                </span>
              </div>

              {seleccionadasGrupo.length > 0 && (
                <div
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    color: 'var(--cp-teal)',
                    marginBottom: '6px',
                  }}
                >
                  Elegido: {seleccionadasGrupo.map((s) => s.nombre).join(', ')}
                </div>
              )}

              {g.opciones.length > 8 && (
                <input
                  type="search"
                  value={busquedaGrupo[g.id] || ''}
                  onChange={(e) =>
                    setBusquedaGrupo((prev) => ({ ...prev, [g.id]: e.target.value }))
                  }
                  placeholder={`Buscar en ${g.nombre.toLowerCase()}`}
                  aria-label={`Buscar en ${g.nombre}`}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    minHeight: '44px',
                    borderRadius: '9999px',
                    border: '1.5px solid var(--cp-line)',
                    background: 'var(--cp-white)',
                    padding: '0 14px',
                    fontSize: '13px',
                    marginBottom: '6px',
                  }}
                />
              )}

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                  gap: '6px',
                }}
              >
                {opcionesVisibles.map((o) => {
                  const elegida = opcionesActuales.some((op) => op.id === o.id);
                  const extraNum = Number(o.precioExtra || 0);

                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => { alternarOpcion(g, o); enfocar(o.fotoUrl); }}
                      aria-pressed={elegida}
                      style={{
                        minHeight: '44px',
                        padding: '6px 12px',
                        borderRadius: '12px',
                        border: elegida
                          ? '2px solid var(--cp-orange)'
                          : '1.5px solid var(--cp-line)',
                        background: elegida ? '#FFF1E8' : 'var(--cp-white)',
                        color: 'var(--cp-navy)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        textAlign: 'left',
                        fontSize: '13px',
                        fontWeight: elegida ? 700 : 600,
                        lineHeight: '16px',
                        cursor: 'pointer',
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          flex: 'none',
                          width: '18px',
                          height: '18px',
                          borderRadius: esUnica ? '50%' : '5px',
                          border: elegida
                            ? esUnica
                              ? '5px solid var(--cp-orange)'
                              : '2px solid var(--cp-orange)'
                            : '2px solid var(--cp-navy)',
                          background:
                            elegida && !esUnica ? 'var(--cp-orange)' : 'var(--cp-white)',
                          color: 'var(--cp-navy)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '11px',
                          fontWeight: 900,
                          boxSizing: 'border-box',
                        }}
                      >
                        {!esUnica && elegida ? '✓' : ''}
                      </span>
                      <Miniatura url={fotoOpcion(producto, g, o)} tamano={32} />
                      <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                        {o.nombre}
                      </span>
                      {extraNum > 0 && (
                        <span
                          style={{
                            fontWeight: 700,
                            color: 'var(--cp-rust)',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          + S/ {extraNum.toFixed(2)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {nB > 0 && vis('nombres') && (
          <div data-testid="nombre-envase">
            <CamposVasos
              titulo="Nombres para el vaso"
              ayuda="Obligatorio · máx. 14 letras se ven completas en el vaso"
              placeholder="Ej.: Lucía o Mesa 4"
              filas={Array.from({ length: cantidad * nB }, (_, i) => {
                const g = gruposBebida[i % nB];
                const elegidas = opcionesPorUnidad[personalizarPorUnidad ? Math.floor(i / nB) : 0] || [];
                const bebida = g
                  ? (g.opciones.find((o) => elegidas.some((e) => e.id === o.id))?.nombre ?? g.nombre.split(' · ')[1])
                  : (envases[i] || `Bebida ${i + 1}`);
                return {
                  etiqueta: `Bebida ${(i % nB) + 1}`,
                  bebida,
                  valor: nombresCombo[i] ?? '',
                  invalido: avisoNombres && !(nombresCombo[i] ?? '').trim(),
                  onChange: (v: string) => setNombresCombo((prev) => ({ ...prev, [i]: v })),
                };
              })}
              aviso={avisoNombres && nombresFaltantes.length > 0 ? textoFaltaNombre(nombresFaltantes[0]) : null}
              accion={botonNombreCliente}
            />
          </div>
        )}

        {/* ¿Para quién es?: una etiqueta simulada por cada bebida, como en la carta (el nombre es obligatorio) */}
        {esBebida && !asistente && (
          <div
            style={{
              border: '1.5px solid var(--cp-line)',
              borderRadius: '12px',
              padding: '10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              background: 'var(--cp-white)',
            }}
          >
            <div style={{ fontWeight: 800, color: 'var(--cp-navy)' }}>¿Para quién es?</div>
            {Array.from({ length: cantidad }, (_, k) => (
              <div key={k} style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <label
                  style={{ flex: '1 1 150px', minWidth: 0, fontSize: '12px', fontWeight: 700, display: 'block', color: 'var(--cp-soft)' }}
                >
                  {`Ingresa el nombre de la persona que tomará esta bebida${cantidad > 1 ? ` (${k + 1} de ${cantidad})` : ''} *`}
                  <input
                    type="text"
                    id={`nombre-bebida-${k}`}
                    required
                    value={nombresPorUnidad[k] || ''}
                    onChange={(e) =>
                      setNombresPorUnidad((prev) => ({ ...prev, [k]: e.target.value }))
                    }
                    placeholder="Ej.: Lucía o Mesa 4"
                    maxLength={30}
                    aria-invalid={avisoNombres && !(nombresPorUnidad[k] ?? '').trim()}
                    style={{
                      display: 'block',
                      width: '100%',
                      boxSizing: 'border-box',
                      minHeight: '42px',
                      marginTop: '4px',
                      borderRadius: '10px',
                      border: `1.5px solid ${avisoNombres && !(nombresPorUnidad[k] ?? '').trim() ? 'var(--cp-rust)' : 'var(--cp-line)'}`,
                      background: 'var(--cp-cream)',
                      color: 'var(--cp-navy)',
                      padding: '0 10px',
                      fontSize: '14px',
                    }}
                  />
                </label>
                <div
                  aria-label={`Así se verá la etiqueta del vaso ${k + 1}`}
                  style={{
                    flex: 'none',
                    width: '158px',
                    fontFamily: "'Courier New', monospace",
                    fontSize: '10px',
                    lineHeight: '13px',
                    color: '#111',
                    background: '#fff',
                    border: '1px solid var(--cp-line)',
                    borderRadius: '8px',
                    boxShadow: '0 2px 8px rgba(11,44,62,0.14)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      background: 'var(--cp-navy)',
                      color: 'var(--cp-cream)',
                      padding: '2px 8px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontWeight: 700,
                    }}
                  >
                    <span>{`BEBIDA ${k + 1}`}</span>
                    <span>ETIQUETA</span>
                  </div>
                  <div style={{ padding: '5px 8px' }}>
                    <div
                      style={{
                        fontFamily: 'Montserrat, sans-serif',
                        fontWeight: 800,
                        fontSize: '17px',
                        lineHeight: '20px',
                        textTransform: 'uppercase',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {recortar((nombresPorUnidad[k] || '').trim() || 'TU NOMBRE', 14)}
                    </div>
                    <div
                      style={{
                        fontFamily: 'Montserrat, sans-serif',
                        fontWeight: 700,
                        fontSize: '11px',
                        lineHeight: '14px',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {recortar(producto.nombre, 18)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {avisoNombres && nombresFaltantes.length > 0 ? (
              <div
                role="alert"
                style={{
                  fontSize: '12px',
                  lineHeight: '16px',
                  fontWeight: 700,
                  color: 'var(--cp-rust)',
                  background: 'var(--cp-sand)',
                  borderRadius: '8px',
                  padding: '8px 10px',
                }}
              >
                {textoFaltaNombre(nombresFaltantes[0])}
              </div>
            ) : (
              <div style={{ fontSize: '11px', lineHeight: '14px', color: 'var(--cp-soft)' }}>
                Obligatorio: el nombre va en la etiqueta del vaso.
              </div>
            )}
            {botonNombreCliente}
          </div>
        )}

        {comboAgotado && (
          <div role="status" style={{ fontWeight: 800, color: 'var(--cp-rust)' }}>
            Agotado{oferta?.motivoAgotado ? ` · ${oferta.motivoAgotado}` : ''}
          </div>
        )}
        {!comboAgotado && vis('tamano') && <ResumenPartesFijas oferta={ofertaCombo} />}
        {!comboAgotado && vis('opc') &&
          partesOpcionales(ofertaCombo).map((o) => (
            <ParteOpcionalTarjeta key={o.parteId} parte={o} valor={llevadasOpcional(o, opcionales)} onCambio={(n) => setOpcionales((prev) => ({ ...prev, [o.parteId]: n }))} />
          ))}
        {!comboAgotado && vis('comp') && (
          <SelectorPaqueteCombo
            tarjetas={asistente}
            grupos={gruposPaquetes(oferta)}
            elegidos={paquetes}
            onElegir={(grupo, paquete) => {
              setPaquetes((prev) => ({ ...prev, [grupo]: paquete }));
              setJuguetes({});
              setReemplazos({});
            }}
          />
        )}
        <AvisoAlternativasCombo
          partes={comboAgotado ? [] : partesRe.filter((p) => vis(`alt-${p.parteId}`))}
          elegidos={reemplazos}
          onElegir={(parteId, alt) => {
            setReemplazos((prev) => ({ ...prev, [parteId]: alt.id }));
            setJuguetes((prev) => ({ ...prev, [parteId]: repartoAlternativa(alt) }));
          }}
        />
        {!comboAgotado &&
          partesJug.map((parte) =>
            parte.bebidas ? (
              asistente ? (
                // En el asistente se muestra solo la bebida del sub-paso actual
                slotActual && slotActual.parteId === parte.parteId ? (
                  <PasosBebidaCombo
                    key={slotActual.id}
                    parte={parte}
                    unidades={cantidad}
                    soloIndice={slotActual.indice}
                    valor={bebidas[parte.parteId] ?? []}
                    onCambio={(v) => setBebidas((prev) => ({ ...prev, [parte.parteId]: v }))}
                    usos={usosDeSabor([], elegido)}
                  />
                ) : null
              ) : (
                <PasosBebidaCombo
                  key={parte.parteId}
                  parte={parte}
                  unidades={cantidad}
                  valor={bebidas[parte.parteId] ?? []}
                  onCambio={(v) => setBebidas((prev) => ({ ...prev, [parte.parteId]: v }))}
                  usos={usosDeSabor([], elegido)}
                />
              )
            ) : vis('comp') ? (
            <SelectorEleccionCombo
              key={parte.parteId}
              parte={parte}
              unidades={cantidad}
              valor={juguetes[parte.parteId] ?? {}}
              onCambio={(v) => setJuguetes((prev) => ({ ...prev, [parte.parteId]: v }))}
              usos={usosDeSabor([], elegido)}
            />
            ) : null,
          )}

        {/* Nota para cocina */}
        <div style={vis('nota') ? undefined : { display: 'none' }}>
          <label
            htmlFor="cfg-note"
            style={{ fontWeight: 800, display: 'block', marginBottom: '6px', color: 'var(--cp-navy)' }}
          >
            Nota para cocina
          </label>
          <input
            id="cfg-note"
            type="text"
            value={notaCocina}
            onChange={(e) => setNotaCocina(e.target.value)}
            placeholder="Ejemplo: sin hielo"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              minHeight: '44px',
              borderRadius: '12px',
              border: '1.5px solid var(--cp-line)',
              background: 'var(--cp-white)',
              padding: '0 12px',
              fontSize: '13px',
            }}
          />
        </div>

        {/* Advertencia si faltan opciones obligatorias */}
        {!asistente && gruposFaltantes.length > 0 && (
          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--cp-rust)' }}>
            Falta elegir: {gruposFaltantes.join(', ')}.
          </div>
        )}
        {saborMode && !saboresListos && (
          <div role="status" style={{ fontSize: '13px', fontWeight: 700, color: 'var(--cp-rust)' }}>
            {libre ? 'Elige al menos un sabor' : `Elige los sabores: faltan ${faltanUnidades(valorSaboresOk, total)}`}
          </div>
        )}

        {/* DT-62: Personalización por unidad */}
        {vis('nota') && cantidad > 1 && (producto.grupos || []).length > 0 && !saborMode && (
          <button
            type="button"
            onClick={() => {
              setPersonalizarPorUnidad(!personalizarPorUnidad);
              setUnidadActualIdx(0);
            }}
            style={{
              minHeight: '44px',
              border: '1.5px dashed var(--cp-navy)',
              borderRadius: '12px',
              background: 'transparent',
              color: 'var(--cp-navy)',
              fontWeight: 800,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            {personalizarPorUnidad
              ? '✓ Opciones distintas por unidad activadas'
              : 'Elegir opciones distintas para cada unidad'}
          </button>
        )}

        {vis('nota') && personalizarPorUnidad && cantidad > 1 && (
          <div
            role="status"
            style={{
              background: '#FFF6E3',
              border: '1.5px solid var(--cp-gold)',
              borderRadius: '10px',
              padding: '8px 10px',
              fontSize: '13px',
              fontWeight: 700,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <span>
              Unidad {unidadActualIdx + 1} de {cantidad}: elige sus opciones (mismo tamaño).
            </span>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
              {Array.from({ length: cantidad }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setUnidadActualIdx(idx)}
                  style={{
                    minWidth: '32px',
                    height: '32px',
                    borderRadius: '16px',
                    border: '1.5px solid var(--cp-navy)',
                    background:
                      unidadActualIdx === idx ? 'var(--cp-navy)' : 'var(--cp-white)',
                    color:
                      unidadActualIdx === idx ? 'var(--cp-cream)' : 'var(--cp-navy)',
                    fontWeight: 800,
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  {idx + 1}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  const baseOpts = opcionesPorUnidad[unidadActualIdx] || [];
                  setOpcionesPorUnidad((prev) => {
                    const next = { ...prev };
                    for (let i = 0; i < cantidad; i++) {
                      next[i] = [...baseOpts];
                    }
                    return next;
                  });
                }}
                style={{
                  minHeight: '32px',
                  padding: '0 10px',
                  borderRadius: '16px',
                  border: '1.5px solid var(--cp-navy)',
                  background: 'var(--cp-white)',
                  color: 'var(--cp-navy)',
                  fontWeight: 800,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                Copiar a todas
              </button>
            </div>
          </div>
        )}

        {/* Pie: Stepper de cantidad y Botón Agregar */}
        {!asistente && <div
          className="salon-pie-fijo"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
            marginTop: '8px',
          }}
        >
          {!libre && controlCantidad}

          <button
            type="button"
            onClick={handleAgregar}
            disabled={!puedeAgregar}
            style={{
              flex: '1 1 200px',
              minHeight: '52px',
              border: 0,
              borderRadius: '12px',
              background: 'var(--cp-orange)',
              color: 'var(--cp-navy)',
              fontFamily: 'Montserrat, sans-serif',
              fontWeight: 800,
              fontSize: '15px',
              opacity: puedeAgregar ? 1 : 0.5,
              cursor: puedeAgregar ? 'pointer' : 'not-allowed',
            }}
          >
            <span>
              {comboAgotado
                ? 'Agotado'
                : sinStock
                  ? 'Sin stock'
                  : saborMode && !saboresListos
                    ? 'Elige los sabores'
                    : libre
                      ? `Agregar ${llevas} al pedido`
                      : !puedeAgregar && faltaTexto
                        ? `Falta elegir: ${faltaTexto}`
                        : 'Agregar al pedido'}
            </span>
            <span> · S/ {precioTotal.toFixed(2)}</span>
          </button>
        </div>}
        </AsistenteCombo>
      </div>
      <Confirmar
        abierto={confirmarSalida}
        titulo="¿Salir sin agregar el combo?"
        mensaje="Se perderán las opciones que ya elegiste."
        textoSi="Sí, salir"
        textoNo="Seguir armando"
        peligro
        focoInicialNo
        alConfirmar={alCerrar}
        alCancelar={() => setConfirmarSalida(false)}
      />
    </div>
  );
}
