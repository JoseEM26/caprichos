import { BadRequestException } from '@nestjs/common';

// Ajustes de tamaño y posición de la carta pública. Viven dentro de versionCarta.contenido.disposicion
// (borrador y publicada, mismo flujo que banner y promos). Los valores por defecto reproducen
// exactamente el diseño anterior, así que una carta sin disposición se ve igual que antes.

export const SECCIONES_CARTA = ['mes', 'franja', 'momentos', 'novedades', 'categorias'] as const;
export const ITEMS_FRANJA = ['estado', 'delivery', 'entrega', 'medios'] as const;
export const TAMANOS_BANNER = ['compacto', 'normal', 'grande'] as const;
export const AJUSTES_FOTO = ['cubrir', 'contener'] as const;
export const FOCOS_FOTO = ['arriba', 'centro', 'abajo'] as const;
export const TAMANOS_TARJETA = ['chico', 'normal', 'grande'] as const;
export const COLUMNAS_CARTA = ['auto', '2', '3', '4'] as const;

export interface DisposicionCarta {
  secciones: { id: string; visible: boolean }[];
  banner: { tamanoPc: string; tamanoCelular: string; ajusteFoto: string; focoFoto: string };
  franja: { items: { id: string; visible: boolean }[] };
  momentos: { tamano: string };
  novedades: { tamano: string };
  /** `categorias`: título y nota propios de una sección de la carta (clave = nombre en mayúsculas); sin entrada, el de siempre. */
  carta: { columnasPc: string; categorias: Record<string, { titulo?: string; nota?: string }> };
}

export const DISPOSICION_CARTA_DEFECTO: DisposicionCarta = {
  secciones: SECCIONES_CARTA.map((id) => ({ id, visible: true })),
  banner: { tamanoPc: 'normal', tamanoCelular: 'normal', ajusteFoto: 'cubrir', focoFoto: 'centro' },
  franja: { items: ITEMS_FRANJA.map((id) => ({ id, visible: true })) },
  momentos: { tamano: 'normal' },
  novedades: { tamano: 'normal' },
  carta: { columnasPc: 'auto', categorias: {} },
};

const esObjeto = (v: unknown): v is Record<string, any> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Valida y completa la disposición. Con `estricto` lanza 400 ante cualquier valor fuera de
 * catálogo (al guardar el borrador); sin `estricto` cae al valor por defecto (al leer la carta
 * pública, para que un dato viejo nunca rompa la carta).
 */
const MAX_CATEGORIAS_TEXTO = 30;

/** Títulos y notas propios de las secciones: máximo 30 secciones, título hasta 60 letras y nota hasta 140; lo vacío no se guarda. */
function categoriasValidas(v: unknown, errores: string[]): Record<string, { titulo?: string; nota?: string }> {
  const salida: Record<string, { titulo?: string; nota?: string }> = {};
  if (v === undefined || v === null) return salida;
  if (!esObjeto(v)) { errores.push('carta.categorias debe ser un objeto'); return salida; }
  const claves = Object.keys(v);
  if (claves.length > MAX_CATEGORIAS_TEXTO) { errores.push(`carta.categorias admite hasta ${MAX_CATEGORIAS_TEXTO} secciones`); return salida; }
  for (const clave of claves) {
    const e = v[clave];
    if (clave.length === 0 || clave.length > 60 || !esObjeto(e)) { errores.push(`carta.categorias.${clave.slice(0, 20)} no es válida`); continue; }
    const titulo = typeof e.titulo === 'string' ? e.titulo.trim() : '';
    const nota = typeof e.nota === 'string' ? e.nota.trim() : '';
    if (titulo.length > 60) errores.push(`carta.categorias.${clave}.titulo admite hasta 60 letras`);
    if (nota.length > 140) errores.push(`carta.categorias.${clave}.nota admite hasta 140 letras`);
    if (titulo || nota) salida[clave] = { ...(titulo ? { titulo } : {}), ...(nota ? { nota } : {}) };
  }
  return salida;
}

export function resolverDisposicionCarta(raw: unknown, estricto = false): DisposicionCarta {
  const errores: string[] = [];
  const d = DISPOSICION_CARTA_DEFECTO;
  const src: Record<string, any> = esObjeto(raw) ? raw : {};

  const enumerado = (valor: unknown, permitidos: readonly string[], defecto: string, campo: string): string => {
    if (valor === undefined || valor === null) return defecto;
    if (typeof valor === 'string' && permitidos.includes(valor)) return valor;
    errores.push(`${campo} no es válido`);
    return defecto;
  };

  // Secciones: orden completo y sin repetir; ocultar = visible false
  let secciones = d.secciones;
  if (src.secciones !== undefined) {
    const lista = Array.isArray(src.secciones) ? src.secciones : null;
    const ids = (lista ?? []).map((s: any) => s?.id);
    const completo =
      lista !== null &&
      lista.length === SECCIONES_CARTA.length &&
      SECCIONES_CARTA.every((id) => ids.includes(id)) &&
      lista.every((s: any) => esObjeto(s) && typeof s.visible === 'boolean');
    if (completo) {
      secciones = lista!.map((s: any) => ({ id: s.id, visible: s.visible }));
    } else {
      errores.push('secciones debe listar cada sección una sola vez, con visible true o false');
    }
  }

  // Franja de datos: mismo criterio que secciones
  let items = d.franja.items;
  if (src.franja !== undefined) {
    const lista = esObjeto(src.franja) && Array.isArray(src.franja.items) ? src.franja.items : null;
    const ids = (lista ?? []).map((s: any) => s?.id);
    const completo =
      lista !== null &&
      lista.length === ITEMS_FRANJA.length &&
      ITEMS_FRANJA.every((id) => ids.includes(id)) &&
      lista.every((s: any) => esObjeto(s) && typeof s.visible === 'boolean');
    if (completo) {
      items = lista!.map((s: any) => ({ id: s.id, visible: s.visible }));
    } else {
      errores.push('franja.items debe listar cada dato una sola vez, con visible true o false');
    }
  }

  const banner = esObjeto(src.banner) ? src.banner : {};
  const momentos = esObjeto(src.momentos) ? src.momentos : {};
  const novedades = esObjeto(src.novedades) ? src.novedades : {};
  const carta = esObjeto(src.carta) ? src.carta : {};

  const resultado: DisposicionCarta = {
    secciones,
    banner: {
      tamanoPc: enumerado(banner.tamanoPc, TAMANOS_BANNER, d.banner.tamanoPc, 'banner.tamanoPc'),
      tamanoCelular: enumerado(banner.tamanoCelular, TAMANOS_BANNER, d.banner.tamanoCelular, 'banner.tamanoCelular'),
      ajusteFoto: enumerado(banner.ajusteFoto, AJUSTES_FOTO, d.banner.ajusteFoto, 'banner.ajusteFoto'),
      focoFoto: enumerado(banner.focoFoto, FOCOS_FOTO, d.banner.focoFoto, 'banner.focoFoto'),
    },
    franja: { items },
    momentos: { tamano: enumerado(momentos.tamano, TAMANOS_TARJETA, d.momentos.tamano, 'momentos.tamano') },
    novedades: { tamano: enumerado(novedades.tamano, TAMANOS_TARJETA, d.novedades.tamano, 'novedades.tamano') },
    carta: { columnasPc: enumerado(carta.columnasPc, COLUMNAS_CARTA, d.carta.columnasPc, 'carta.columnasPc'), categorias: categoriasValidas(carta.categorias, errores) },
  };

  if (estricto && errores.length > 0) {
    throw new BadRequestException(`Disposición de la carta no válida: ${errores.join('; ')}`);
  }
  return resultado;
}
