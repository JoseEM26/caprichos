import { hoyLima, normalizarBotonesBanner, vigenteHoy } from './banner-botones';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { OfertasService } from '../ofertas/ofertas.service';
import { EventosGateway } from '../../comun/socket/eventos.gateway';
import { UsuarioAutenticado } from '../acceso/acceso.tipos';
import { resolverDisposicionCarta } from './disposicion-carta';
import { normalizarConocenos, normalizarGaleria } from './conocenos';
import {
  ActualizarBorradorDisenoDto,
  ActualizarDestacadaDto,
  ActualizarNovedadDto,
  ActualizarNovedadesEncabezadoDto,
  CrearDestacadaDto,
  CrearMensajeCartaDto,
  CrearNovedadDto,
  GuardarPaletaDto,
  TAMANOS_NOVEDAD,
} from './contenido.dto';

const CLAVE_CONOCENOS = 'contenido_conocenos';
const CLAVE_NOVEDADES_BORRADOR = 'contenido_novedades_borrador';
const CLAVE_NOVEDADES_MOMENTOS = 'contenido_novedades_momentos';

export const NOVEDADES_ENCABEZADO_DEFAULT = {
  etiqueta: 'NOVEDADES',
  titulo: 'Lo nuevo en Caprichos',
  subtitulo: 'Promociones, lanzamientos, datos útiles y lo que pasa en nuestras redes.',
};

export const PAL_DEFAULT: Record<string, Record<string, string>> = {
  ninguno: {
    accent: '#E67929',
    on: '#0B2C3E',
    ink: '#0B2C3E',
    bg: '#FBF4EC',
    card: '#FFFFFF',
    price: '#B2500F',
    sec: '#D99E39',
    soft: '#2C4C5D',
    line: '#E3D6C6',
  },
  halloween: {
    accent: '#F2812A',
    on: '#2B1B3F',
    ink: '#2B1B3F',
    bg: '#F4ECF6',
    card: '#FCF8FD',
    price: '#A8460B',
    sec: '#9B6BD6',
    soft: '#4A3A66',
    line: '#DCCBE3',
  },
  navidad: {
    accent: '#C0392B',
    on: '#FFFFFF',
    ink: '#0F3D2B',
    bg: '#EEF6EE',
    card: '#FAFEF9',
    price: '#B22222',
    sec: '#2F7D4F',
    soft: '#2F5D45',
    line: '#C9DFCD',
  },
  anonuevo: {
    accent: '#F5C84B',
    on: '#14142B',
    ink: '#14142B',
    bg: '#FBF8EE',
    card: '#FFFEFA',
    price: '#8A5A00',
    sec: '#B58A1E',
    soft: '#4B4B6B',
    line: '#E8E1C8',
  },
  sanvalentin: {
    accent: '#D6336C',
    on: '#FFFFFF',
    ink: '#4A1020',
    bg: '#FFF0F3',
    card: '#FFFAFB',
    price: '#B3123F',
    sec: '#F2A1B5',
    soft: '#6B3A48',
    line: '#F0D0D8',
  },
  madre: {
    accent: '#C2417A',
    on: '#FFFFFF',
    ink: '#3B2A4A',
    bg: '#FFF2F7',
    card: '#FFFAFC',
    price: '#A93469',
    sec: '#C9A0DC',
    soft: '#5E4A70',
    line: '#EBD3E0',
  },
  padre: {
    accent: '#1F6FB5',
    on: '#FFFFFF',
    ink: '#0F2A44',
    bg: '#EEF4FA',
    card: '#FAFCFF',
    price: '#1C5FA3',
    sec: '#7FB3D5',
    soft: '#3A5570',
    line: '#D0DFEC',
  },
  patrias: {
    accent: '#C8102E',
    on: '#FFFFFF',
    ink: '#3A0A12',
    bg: '#FFF4F4',
    card: '#FFFFFF',
    price: '#B0122A',
    sec: '#E8A2AB',
    soft: '#6B3A41',
    line: '#F0D0D4',
  },
  ninos: {
    accent: '#FFC93C',
    on: '#1B3A5F',
    ink: '#1B3A5F',
    bg: '#FFF8E4',
    card: '#FFFDF5',
    price: '#B84F00',
    sec: '#7ED6A5',
    soft: '#3F5E80',
    line: '#F1E2B5',
  },
  aniversario: {
    accent: '#8E44AD',
    on: '#FFFFFF',
    ink: '#2E1A47',
    bg: '#F8F1FD',
    card: '#FEFBFF',
    price: '#7B2FA0',
    sec: '#D4A93C',
    soft: '#5B4678',
    line: '#E2D1EF',
  },
};

/**
 * Ruta de archivo (columna archivo.ruta) a partir de la URL que guarda el borrador o el formulario.
 * Única puerta: `/archivos/<ruta>` se convierte a `<ruta>` para encontrar el archivo subido; un data URL
 * (imagen incrustada) no es un archivo y se rechaza. Las URL externas (http) se guardan tal cual.
 */
function rutaDesdeUrl(url: string): string {
  if (url.startsWith('data:')) {
    throw new BadRequestException({
      codigo: 'IMAGEN_NO_SUBIDA',
      mensaje: 'Una imagen no está guardada en el servidor. Súbela de nuevo.',
    });
  }
  return url.startsWith('/archivos/') ? url.slice('/archivos/'.length) : url;
}

/**
 * Quita los data URLs (imágenes incrustadas) de un borrador antes de guardarlo: el borrador solo guarda
 * URLs de archivos subidos. Las fotos que llegaron así se pierden del borrador; hay que subirlas de nuevo.
 */
function sinDataUrls(valor: unknown): unknown {
  if (typeof valor === 'string') return valor.startsWith('data:') ? undefined : valor;
  if (Array.isArray(valor)) return valor.map(sinDataUrls).filter((x) => x !== undefined);
  if (valor && typeof valor === 'object') {
    const salida: Record<string, unknown> = {};
    for (const [clave, v] of Object.entries(valor)) {
      const limpio = sinDataUrls(v);
      if (limpio !== undefined) salida[clave] = limpio;
    }
    return salida;
  }
  return valor;
}

/** Ruta pública de un archivo guardado (misma regla que el catálogo: /archivos/<ruta>). */
function urlArchivo(ruta: string): string {
  if (/^(https?:|data:)/.test(ruta)) return ruta;
  if (ruta.startsWith('/archivos/') || ruta.startsWith('/imagenes/')) return ruta;
  return `/archivos/${ruta.replace(/^\/+/, '')}`;
}

/** Tamaño del cuadro de una novedad; ausente o inválido cuenta como MEDIANO. */
function tamanoNovedad(valor?: string | null): string {
  return TAMANOS_NOVEDAD.includes(valor ?? '') ? (valor as string) : 'MEDIANO';
}

function extraerPieDeRuta(ruta?: string | null): string {
  if (!ruta) return '';
  const idx = ruta.indexOf('#');
  if (idx < 0) return '';
  const params = new URLSearchParams(ruta.slice(idx + 1));
  return params.get('pie') || '';
}

function extraerOffDeRuta(ruta?: string | null): boolean {
  if (!ruta) return false;
  const idx = ruta.indexOf('#');
  if (idx < 0) return false;
  const params = new URLSearchParams(ruta.slice(idx + 1));
  return params.get('off') === '1';
}

interface DestacadasMeta {
  activos: Record<string, boolean>;
  fotosMeta: Record<string, Array<{ id?: string; url: string; pie: string; orden: number }>>;
}

@Injectable()
export class ContenidoService {
  private readonly logger = new Logger(ContenidoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly eventosGateway: EventosGateway,
    private readonly ofertas: OfertasService,
  ) {}

  // =========================================================================
  // CARTA PÚBLICA (GET /carta/contenido)
  // =========================================================================

  async obtenerContenidoPublicoCarta() {
    // 1. Versión publicada de la carta
    const versionPublicada = await this.prisma.versionCarta.findFirst({
      where: { estado: 'PUBLICADA' },
      orderBy: { id: 'desc' },
    });

    const decoracion = versionPublicada?.decoracion || 'NINGUNO';
    const organizacion = versionPublicada?.organizacion || 'SECCIONES';
    const contenidoConfig = (versionPublicada?.contenido as any) || {};

    // 2. Paleta activa
    const paramPaleta = await this.prisma.parametro.findUnique({
      where: { clave: 'carta_paleta_decoracion' },
    });
    const decoracionKey = decoracion.toLowerCase();
    const paletaBase = PAL_DEFAULT[decoracionKey] || PAL_DEFAULT.ninguno;
    const paletaGuardada = (paramPaleta?.valor as any)?.[decoracionKey] || (paramPaleta?.valor as any) || {};
    const paletaActiva = { ...paletaBase, ...paletaGuardada };

    // 3. Novedades activas y vigentes
    const hoy = new Date();
    const novedadesDb = await this.prisma.novedad.findMany({
      where: { activo: true },
      orderBy: { orden: 'asc' },
      include: {
        fotos: {
          include: { archivo: true },
          orderBy: { orden: 'asc' },
        },
      },
    });

    const novedadesVigentes = novedadesDb.filter((n) => {
      if (n.desde && new Date(n.desde) > hoy) return false;
      if (n.hasta && new Date(n.hasta) < hoy) return false;
      return true;
    });

    const novedades = novedadesVigentes.map((n) => ({
      id: n.id.toString(),
      tipo: n.tipo,
      titulo: n.titulo,
      texto: n.texto,
      tema: n.tema,
      video_url: n.video_url,
      evento_fecha: n.evento_fecha,
      evento_lugar: n.evento_lugar,
      orden: n.orden,
      activo: n.activo,
      tamano: tamanoNovedad(n.tamano),
      fotos: n.fotos.map((f) => ({
        id: f.archivo.id.toString(),
        url: urlArchivo(f.archivo.ruta),
      })),
    }));

    // 4. Destacadas («Momentos Caprichos»)
    // Regla RN-CAP-064 / RQ-CON-03-08: Un círculo sin fotos o desactivado NO se ve en la carta
    const [destacadasDb, metaDestacadas] = await Promise.all([
      this.prisma.destacada.findMany({
        where: { archivada: false },
        orderBy: { orden: 'asc' },
        include: {
          fotos: {
            include: { archivo: true },
            orderBy: { orden: 'asc' },
          },
          portada_archivo: true,
        },
      }),
      this.leerMetaDestacadas(),
    ]);

    const destacadasConFotos = destacadasDb.filter((d) => {
      const idStr = d.id.toString();
      const activo =
        metaDestacadas.activos[idStr] !== undefined
          ? metaDestacadas.activos[idStr]
          : !extraerOffDeRuta(d.portada_archivo?.ruta);
      if (activo === false) return false;
      const fotosMeta = metaDestacadas.fotosMeta[idStr];
      const cantFotos = fotosMeta ? fotosMeta.length : d.fotos.length;
      return cantFotos > 0;
    });

    const destacadas = destacadasConFotos.map((d) => {
      const idStr = d.id.toString();
      const fotosMeta = metaDestacadas.fotosMeta[idStr];
      const fotos =
        fotosMeta && fotosMeta.length > 0
          ? fotosMeta.map((fm, idx) => ({
              id: fm.id || `${idStr}-${idx + 1}`,
              url: urlArchivo(fm.url),
              pie: fm.pie ?? extraerPieDeRuta(fm.url),
            }))
          : d.fotos.map((f) => ({
              id: f.archivo.id.toString(),
              url: urlArchivo(f.archivo.ruta),
              pie: extraerPieDeRuta(f.archivo.ruta),
            }));
      return {
        id: idStr,
        titulo: d.titulo,
        orden: d.orden,
        activo: true,
        portada_url: d.portada_archivo
          ? urlArchivo(d.portada_archivo.ruta)
          : fotos[0]?.url
          ? fotos[0].url
          : null,
        fotos,
      };
    });

    // 5. Ranking del mes actual (más vendidos con estrellas)
    // Regla RN-CAP-052 / RQ-CAR-03-01 / 03: tres estrellas al primero, una a los dos siguientes.
    // El administrador puede ocultar las estrellas.
    const paramEstrellas = await this.prisma.parametro.findUnique({
      where: { clave: 'carta_estrellas_visible' },
    });
    const estrellasVisibles = paramEstrellas ? (paramEstrellas.valor as any)?.visible !== false : true;

    const anioMesActual = new Date().toISOString().slice(0, 7);
    const rankingDb = await this.prisma.rankingMes.findMany({
      where: { anio_mes: anioMesActual },
      orderBy: { puesto: 'asc' },
      take: 3,
      include: { producto: true },
    });

    const rankingMes = rankingDb.map((r, index) => {
      const puesto = r.puesto ?? index + 1;
      return {
        productoId: r.producto_id.toString(),
        nombre: r.producto.nombre,
        unidades: r.unidades,
        puesto,
        estrellas: puesto === 1 ? 3 : 1,
        textoEstrellas: puesto === 1 ? '★★★ MÁS COMPRADO DEL MES' : '★ MÁS COMPRADO DEL MES',
      };
    });

    const paramEncabezado = await this.prisma.parametro.findUnique({
      where: { clave: 'contenido_novedades_encabezado' },
    });
    const encVal = (paramEncabezado?.valor as any) || {};
    const novedadesEncabezado = {
      etiqueta: (encVal.etiqueta || '').trim() || NOVEDADES_ENCABEZADO_DEFAULT.etiqueta,
      titulo: (encVal.titulo || '').trim() || NOVEDADES_ENCABEZADO_DEFAULT.titulo,
      subtitulo: (encVal.subtitulo || '').trim() || NOVEDADES_ENCABEZADO_DEFAULT.subtitulo,
    };

    const paramConocenos = await this.prisma.parametro.findUnique({
      where: { clave: CLAVE_CONOCENOS },
    });
    const paramMomentos = await this.prisma.parametro.findUnique({
      where: { clave: CLAVE_NOVEDADES_MOMENTOS },
    });

    return {
      versionCarta: {
        id: versionPublicada?.id.toString() ?? '1',
        organizacion,
        decoracion,
        publicada_en: versionPublicada?.publicada_en ?? null,
        contenido: contenidoConfig,
      },
      decoracion,
      organizacion,
      paleta: paletaActiva,
      novedades,
      destacadas,
      rankingMes: estrellasVisibles ? rankingMes : [],
      estrellasVisibles,
      novedadesEncabezado,
      conocenos: normalizarConocenos(paramConocenos?.valor),
      novedadesMomentos: normalizarGaleria((paramMomentos?.valor as any)?.fotos).filter((f) => f.activo),
      banner: await this.bannerPublico(
        contenidoConfig.banner && typeof contenidoConfig.banner === 'object'
          ? contenidoConfig.banner
          : { activo: false, tag: '', title: '', sub: '' },
      ),
      promos: contenidoConfig.promos ?? [],
      disposicion: resolverDisposicionCarta(contenidoConfig.disposicion),
    };
  }

  /**
   * Banner que ve el cliente: solo los banners de imagen vigentes hoy (fechas de Lima) y los enlaces a
   * categorías o productos que siguen existiendo y visibles; el resto deja de enlazar.
   */
  private async bannerPublico(crudo: any) {
    const banner = normalizarBotonesBanner(crudo);
    const hoy = hoyLima();
    const lista = banner.imagenes.filter((b: any) => vigenteHoy(b, hoy)) as any[];
    const ids = (tipo: string) => lista.filter((b) => b.enlace?.tipo === tipo).map((b) => BigInt(b.enlace.valor));
    const cats = ids('CATEGORIA');
    const prods = ids('PRODUCTO');
    const ofs = ids('OFERTA');
    const okCat = new Set(cats.length ? (await this.prisma.categoria.findMany({ where: { id: { in: cats }, oculta: false }, select: { id: true } })).map((c: any) => c.id.toString()) : []);
    const okProd = new Set(prods.length ? (await this.prisma.producto.findMany({ where: { id: { in: prods }, oculto: false }, select: { id: true } })).map((p: any) => p.id.toString()) : []);
    // Promoción vigente: activa, no archivada, visible en la carta y dentro de sus fechas (hoy en Lima)
    const hoyFecha = new Date(`${hoy}T00:00:00Z`);
    const okOf = new Set(
      ofs.length
        ? (
            await this.prisma.oferta.findMany({
              where: {
                id: { in: ofs },
                activo: true,
                archivada: false,
                visible_carta: true,
                AND: [{ OR: [{ fecha_desde: null }, { fecha_desde: { lte: hoyFecha } }] }, { OR: [{ fecha_hasta: null }, { fecha_hasta: { gte: hoyFecha } }] }],
              },
              select: { id: true },
            })
          ).map((o: any) => o.id.toString())
        : [],
    );
    // «Ver promociones»: solo enlaza si hoy hay al menos una promoción vigente visible en la carta
    let hayPromos = false;
    if (lista.some((b) => b.enlace?.tipo === 'PROMOCIONES')) {
      hayPromos =
        (await this.prisma.oferta.count({
          where: {
            activo: true,
            archivada: false,
            visible_carta: true,
            AND: [{ OR: [{ fecha_desde: null }, { fecha_desde: { lte: hoyFecha } }] }, { OR: [{ fecha_hasta: null }, { fecha_hasta: { gte: hoyFecha } }] }],
          },
        })) > 0;
    }
    const imagenes = lista.map((b) => {
      const t = b.enlace?.tipo;
      if ((t === 'PROMOCIONES' && !hayPromos) || (t === 'CATEGORIA' && !okCat.has(b.enlace.valor)) || (t === 'PRODUCTO' && !okProd.has(b.enlace.valor)) || (t === 'OFERTA' && !okOf.has(b.enlace.valor))) {
        const { enlace: _x, ...sin } = b;
        return sin;
      }
      return b;
    });
    return { ...banner, imagenes };
  }

  // =========================================================================
  // COMENTARIO / BUZÓN DE LA CARTA (POST /carta/contenido/comentario)
  // =========================================================================

  async crearComentarioCarta(dto: CrearMensajeCartaDto) {
    const mensaje = await this.prisma.mensajeCarta.create({
      data: {
        tipo: dto.tipo,
        texto: dto.texto,
        nombre: dto.nombre || null,
        contacto: dto.contacto || null,
      },
    });

    // Regla RN-CAP-061 / RQ-CAR-03-07: una queja avisa al correo del dueño y genera notificación
    if (dto.tipo === 'QUEJA' || dto.tipo === 'RECLAMO') {
      try {
        await this.prisma.notificacion.create({
          data: {
            tipo: 'RECLAMO_CARTA',
            titulo: 'Nueva queja recibida en la carta',
            mensaje: `${dto.nombre || 'Cliente anónimo'}: ${dto.texto.slice(0, 120)}`,
            enlace: '/admin/mensajes',
          },
        });
      } catch (err) {
        this.logger.warn(`No se pudo crear notificación de queja: ${err}`);
      }
    }

    try {
      this.eventosGateway.emitirAdmin('carta:comentario', {
        id: mensaje.id.toString(),
        tipo: mensaje.tipo,
        nombre: mensaje.nombre,
      });
    } catch {
      // socket opcional
    }

    return {
      ok: true,
      id: mensaje.id.toString(),
      mensaje: '¡Gracias por escribirnos! Tu opinión nos ayuda a mejorar cada día.',
    };
  }

  // =========================================================================
  // ADMINISTRATIVO: DISEÑO DE LA CARTA (FT-CON-02)
  // =========================================================================

  async obtenerDisenoAdmin() {
    const [publicada, borrador, categoriasDb, productosDb] = await Promise.all([
      this.prisma.versionCarta.findFirst({
        where: { estado: 'PUBLICADA' },
        orderBy: { id: 'desc' },
      }),
      this.prisma.versionCarta.findFirst({
        where: { estado: 'BORRADOR' },
        orderBy: { id: 'desc' },
      }),
      this.prisma.categoria.findMany({
        orderBy: { orden: 'asc' },
      }),
      this.prisma.producto.findMany({
        orderBy: { orden: 'asc' },
        include: { foto_archivo: true },
      }),
    ]);

    const versionActiva = borrador || publicada;
    const tieneBorrador = !!borrador;

    // Listado de categorías y productos formateados
    const categorias = categoriasDb.map((c) => ({
      id: c.id.toString(),
      nombre: c.nombre,
      orden: c.orden,
      oculto: c.oculta,
    }));

    const productos = productosDb.map((p) => ({
      id: p.id.toString(),
      categoriaId: p.categoria_id.toString(),
      nombre: p.nombre,
      descripcion: p.descripcion,
      precio: Number(p.precio),
      orden: p.orden,
      oculto: p.oculto,
      fotoUrl: p.foto_archivo
        ? urlArchivo(p.foto_archivo.ruta)
        : null,
    }));

    return {
      publicada: publicada
        ? {
            id: publicada.id.toString(),
            estado: publicada.estado,
            organizacion: publicada.organizacion,
            decoracion: publicada.decoracion,
            contenido: publicada.contenido,
            publicada_en: publicada.publicada_en,
          }
        : null,
      borrador: borrador
        ? {
            id: borrador.id.toString(),
            estado: borrador.estado,
            organizacion: borrador.organizacion,
            decoracion: borrador.decoracion,
            contenido: borrador.contenido,
          }
        : null,
      tieneBorrador,
      organizacionActual: versionActiva?.organizacion || 'SECCIONES',
      decoracionActual: versionActiva?.decoracion || 'NINGUNO',
      contenidoActual: (versionActiva?.contenido as any) || {},
      disposicionActual: resolverDisposicionCarta((versionActiva?.contenido as any)?.disposicion),
      categorias,
      productos,
    };
  }

  async guardarBorradorDiseno(dto: ActualizarBorradorDisenoDto, usuario?: UsuarioAutenticado) {
    const borradorExistente = await this.prisma.versionCarta.findFirst({
      where: { estado: 'BORRADOR' },
      orderBy: { id: 'desc' },
    });

    const publicada = await this.prisma.versionCarta.findFirst({
      where: { estado: 'PUBLICADA' },
      orderBy: { id: 'desc' },
    });

    if (dto.contenido) dto = { ...dto, contenido: sinDataUrls(dto.contenido) as any };
    let contenido: any = dto.contenido || borradorExistente?.contenido || publicada?.contenido || {};
    if (dto.contenido) {
      // Disposición: si el cliente no la manda, se conserva la del borrador (o la publicada); si la manda, se valida estricta
      const previa = (borradorExistente?.contenido as any)?.disposicion ?? (publicada?.contenido as any)?.disposicion;
      const entrante = dto.contenido.disposicion !== undefined ? dto.contenido.disposicion : resolverDisposicionCarta(previa);
      contenido = { ...dto.contenido, disposicion: resolverDisposicionCarta(entrante, true) };
      const bn = contenido.banner;
      if (bn && typeof bn === 'object' && !Array.isArray(bn)) {
        contenido.banner = normalizarBotonesBanner(bn, true);
        // Un banner que lleva a una promoción: la promoción debe existir (activa o no; si se apaga después, la carta cae a la carta)
        const ofertaIds = [...new Set<string>(contenido.banner.imagenes.filter((x: any) => x.enlace?.tipo === 'OFERTA').map((x: any) => x.enlace.valor))];
        if (ofertaIds.length) {
          const hay = await this.prisma.oferta.findMany({ where: { id: { in: ofertaIds.map((i) => BigInt(i)) } }, select: { id: true } });
          const faltan = ofertaIds.filter((i) => !hay.some((o: any) => o.id.toString() === i));
          if (faltan.length) throw new BadRequestException('El banner enlaza a una promoción que no existe. Elige otra de la lista.');
        }
      }
    }

    const data = {
      estado: 'BORRADOR',
      organizacion: dto.organizacion || borradorExistente?.organizacion || publicada?.organizacion || 'SECCIONES',
      decoracion: dto.decoracion || borradorExistente?.decoracion || publicada?.decoracion || 'NINGUNO',
      contenido,
    };

    let guardado;
    if (borradorExistente) {
      guardado = await this.prisma.versionCarta.update({
        where: { id: borradorExistente.id },
        data,
      });
    } else {
      guardado = await this.prisma.versionCarta.create({
        data,
      });
    }

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'carta_diseno',
      accion: 'GUARDAR_BORRADOR',
      resultado: 'OK',
      partyId: usuario?.partyId,
      despues: data,
    });

    return {
      ok: true,
      id: guardado.id.toString(),
      mensaje: 'Borrador guardado exitosamente',
    };
  }

  async publicarDiseno(usuario?: UsuarioAutenticado) {
    const borrador = await this.prisma.versionCarta.findFirst({
      where: { estado: 'BORRADOR' },
      orderBy: { id: 'desc' },
    });

    if (!borrador) {
      throw new BadRequestException('No hay cambios pendientes en borrador para publicar');
    }

    // Archivar versiones publicadas anteriores
    await this.prisma.versionCarta.updateMany({
      where: { estado: 'PUBLICADA' },
      data: { estado: 'ARCHIVADA' },
    });

    // Publicar el borrador
    const publicada = await this.prisma.versionCarta.update({
      where: { id: borrador.id },
      data: {
        estado: 'PUBLICADA',
        publicada_en: new Date(),
        publicada_por: usuario?.partyId ?? null,
      },
    });

    // Si el contenido trae reorden o actualizaciones de productos, aplicarlas
    const contenido = (borrador.contenido as any) || {};
    if (contenido.productosConfig && typeof contenido.productosConfig === 'object') {
      for (const [prodIdStr, conf] of Object.entries(contenido.productosConfig as Record<string, any>)) {
        try {
          const prodId = BigInt(prodIdStr);
          await this.prisma.producto.update({
            where: { id: prodId },
            data: {
              ...(conf.orden != null ? { orden: conf.orden } : {}),
              ...(conf.oculto != null ? { oculto: conf.oculto } : {}),
              ...(conf.precio != null ? { precio: conf.precio } : {}),
              ...(conf.nombre ? { nombre: conf.nombre } : {}),
              ...(conf.descripcion ? { descripcion: conf.descripcion } : {}),
              ...(typeof conf.fotoUrl === 'string' && conf.fotoUrl
                ? { foto_archivo_id: await this.archivoDeRuta(conf.fotoUrl) }
                : {}),
            },
          });
        } catch {
          // Si el id no existe en base, continuar
        }
      }
    }

    // Orden de las categorías (el diseñador guarda sus nombres en el orden elegido)
    if (Array.isArray(contenido.secciones)) {
      for (const [i, nombre] of (contenido.secciones as unknown[]).entries()) {
        if (typeof nombre !== 'string') continue;
        try {
          await this.prisma.categoria.update({ where: { nombre }, data: { orden: i + 1 } });
        } catch {
          // categoría que ya no existe
        }
      }
    }

    const sinPromos = await this.aplicarPromosDelBorrador(publicada.id, contenido, usuario);
    await this.aplicarMomentosDelBorrador(publicada.id, sinPromos, usuario);

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'carta_diseno',
      accion: 'PUBLICAR_CARTA',
      resultado: 'OK',
      partyId: usuario?.partyId,
      despues: { id: publicada.id.toString(), decoracion: publicada.decoracion },
    });

    try {
      this.eventosGateway.emitirAdmin('carta:actualizada', {
        id: publicada.id.toString(),
        decoracion: publicada.decoracion,
      });
    } catch { /* el aviso en tiempo real es opcional; el cambio ya se guardo */ }

    return {
      ok: true,
      id: publicada.id.toString(),
      mensaje: 'Cambios de la carta publicados exitosamente',
    };
  }

  private async archivoDeRuta(url: string): Promise<bigint> {
    const ruta = rutaDesdeUrl(url);
    const existente = await this.prisma.archivo.findFirst({ where: { ruta } });
    if (existente) return existente.id;
    const creado = await this.prisma.archivo.create({
      data: { ruta, tipo_mime: 'image/webp', bytes: 1024, privado: false },
    });
    return creado.id;
  }

  /**
   * Promociones de la carta: el diseñador solo cambia lo visual y de ubicación (nombre, descripción, foto, orden y
   * visible en la carta). Se aplica con OfertasService.actualizarOferta, sin tocar las reglas del descuento.
   * Devuelve el contenido sin `promos` (ya aplicado) para que no se arrastre al siguiente borrador.
   */
  private async aplicarPromosDelBorrador(versionId: bigint, contenido: any, usuario?: UsuarioAutenticado) {
    const { promos, ...resto } = contenido ?? {};
    if (promos === undefined) return contenido;
    if (promos && typeof promos === 'object' && !Array.isArray(promos)) {
      for (const [idStr, p] of Object.entries(promos as Record<string, any>)) {
        if (!/^\d+$/.test(idStr) || !p || typeof p !== 'object') continue;
        try {
          const dto: Record<string, unknown> = {};
          if (typeof p.nombre === 'string' && p.nombre.trim()) dto.nombre = p.nombre.trim();
          if (typeof p.descripcion === 'string') dto.descripcion = p.descripcion.trim() || null;
          if (typeof p.orden === 'number') dto.orden = p.orden;
          if (typeof p.oculto === 'boolean') dto.visibleCarta = !p.oculto;
          if (typeof p.fotoUrl === 'string' && p.fotoUrl) dto.imagenArchivoId = String(await this.archivoDeRuta(p.fotoUrl));
          if (Object.keys(dto).length) await this.ofertas.actualizarOferta(idStr, dto as any, usuario);
        } catch (err) {
          this.logger.warn(`No se pudo actualizar la promoción ${idStr}: ${err}`);
        }
      }
    }
    await this.prisma.versionCarta.update({ where: { id: versionId }, data: { contenido: resto } });
    return resto;
  }

  /**
   * «Momentos Caprichos» se edita en el diseñador como borrador (orden, títulos, portadas, activos y nuevos);
   * al publicar se aplica sobre las destacadas con los mismos métodos (y auditoría) del módulo de destacadas.
   */
  private async aplicarMomentosDelBorrador(versionId: bigint, contenido: any, usuario?: UsuarioAutenticado) {
    const m = contenido?.momentos;
    if (!m || typeof m !== 'object') return;
    const orden: string[] = Array.isArray(m.orden) ? m.orden.filter((x: unknown) => typeof x === 'string') : [];
    const items: Record<string, any> = m.items && typeof m.items === 'object' ? m.items : {};
    const nuevos: any[] = Array.isArray(m.nuevos) ? m.nuevos : [];
    const reales = new Map<string, string>();
    for (const n of nuevos) {
      if (!n || typeof n.id !== 'string' || typeof n.foto !== 'string' || !n.foto) continue;
      try {
        const r = await this.crearDestacada(
          { titulo: String(n.titulo || 'Nuevo momento').slice(0, 80), portada_url: n.foto, activo: n.activo !== false },
          usuario,
        );
        await this.actualizarDestacada(r.id, { fotos: [{ url: n.foto }] }, usuario);
        reales.set(n.id, r.id);
      } catch (err) {
        this.logger.warn(`No se pudo crear el momento ${n.id}: ${err}`);
      }
    }
    let posicion = 0;
    for (const idBorrador of orden) {
      const id = reales.get(idBorrador) ?? idBorrador;
      if (!/^\d+$/.test(id)) continue;
      posicion++;
      const it = items[idBorrador] ?? {};
      try {
        await this.actualizarDestacada(
          id,
          {
            orden: posicion,
            ...(typeof it.titulo === 'string' && it.titulo.trim() ? { titulo: it.titulo.trim().slice(0, 80) } : {}),
            ...(typeof it.portada === 'string' && it.portada ? { portada_url: it.portada } : {}),
            ...(typeof it.activo === 'boolean' ? { activo: it.activo } : {}),
          },
          usuario,
        );
      } catch (err) {
        this.logger.warn(`No se pudo actualizar el momento ${id}: ${err}`);
      }
    }
    // Ya aplicado: la versión publicada no lo vuelve a arrastrar al siguiente borrador
    const { momentos: _aplicado, ...resto } = contenido;
    await this.prisma.versionCarta.update({ where: { id: versionId }, data: { contenido: resto } });
  }

  async descartarDiseno(usuario?: UsuarioAutenticado) {
    const borrador = await this.prisma.versionCarta.findFirst({
      where: { estado: 'BORRADOR' },
      orderBy: { id: 'desc' },
    });

    if (borrador) {
      await this.prisma.versionCarta.delete({
        where: { id: borrador.id },
      });
    }

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'carta_diseno',
      accion: 'DESCARTAR_BORRADOR',
      resultado: 'OK',
      partyId: usuario?.partyId,
    });

    return {
      ok: true,
      mensaje: 'Cambios descartados. Se volvió a la versión publicada.',
    };
  }

  // =========================================================================
  // ADMINISTRATIVO: NOVEDADES Y PUBLICIDAD (FT-CON-03)
  // =========================================================================

  async listarNovedadesAdmin() {
    const novedades = await this.prisma.novedad.findMany({
      orderBy: { orden: 'asc' },
      include: {
        fotos: {
          include: { archivo: true },
          orderBy: { orden: 'asc' },
        },
      },
    });

    return novedades.map((n) => ({
      id: n.id.toString(),
      tipo: n.tipo,
      titulo: n.titulo,
      texto: n.texto,
      tema: n.tema,
      video_url: n.video_url,
      evento_fecha: n.evento_fecha,
      evento_lugar: n.evento_lugar,
      desde: n.desde,
      hasta: n.hasta,
      orden: n.orden,
      activo: n.activo,
      tamano: tamanoNovedad(n.tamano),
      fotos: n.fotos.map((f) => ({
        id: f.archivo.id.toString(),
        url: urlArchivo(f.archivo.ruta),
      })),
    }));
  }

  async crearNovedad(dto: CrearNovedadDto, usuario?: UsuarioAutenticado) {
    const maxOrden = await this.prisma.novedad.aggregate({ _max: { orden: true } });
    const nuevoOrden = dto.orden ?? (maxOrden._max.orden ?? 0) + 1;

    const creada = await this.prisma.novedad.create({
      data: {
        tipo: dto.tipo,
        titulo: dto.titulo,
        texto: dto.texto || null,
        tema: dto.tema || null,
        video_url: dto.video_url || null,
        evento_fecha: dto.evento_fecha ? new Date(dto.evento_fecha) : null,
        evento_lugar: dto.evento_lugar || null,
        desde: dto.desde ? new Date(dto.desde) : null,
        hasta: dto.hasta ? new Date(dto.hasta) : null,
        orden: nuevoOrden,
        activo: dto.activo ?? true,
        tamano: tamanoNovedad(dto.tamano),
      },
    });

    if (dto.fotos && dto.fotos.length > 0) {
      await this.asociarFotosNovedad(creada.id, dto.fotos);
    }

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'novedades',
      accion: 'CREAR_NOVEDAD',
      resultado: 'OK',
      partyId: usuario?.partyId,
      despues: { id: creada.id.toString(), titulo: creada.titulo },
    });

    return {
      ok: true,
      id: creada.id.toString(),
      mensaje: 'Novedad creada exitosamente',
    };
  }

  async actualizarNovedad(id: string, dto: ActualizarNovedadDto, usuario?: UsuarioAutenticado) {
    const novedadId = BigInt(id);
    const existente = await this.prisma.novedad.findUnique({ where: { id: novedadId } });
    if (!existente) throw new NotFoundException('Novedad no encontrada');

    const data: any = {};
    if (dto.tipo !== undefined) data.tipo = dto.tipo;
    if (dto.titulo !== undefined) data.titulo = dto.titulo;
    if (dto.texto !== undefined) data.texto = dto.texto;
    if (dto.tema !== undefined) data.tema = dto.tema;
    if (dto.video_url !== undefined) data.video_url = dto.video_url;
    if (dto.evento_fecha !== undefined) data.evento_fecha = dto.evento_fecha ? new Date(dto.evento_fecha) : null;
    if (dto.evento_lugar !== undefined) data.evento_lugar = dto.evento_lugar;
    if (dto.desde !== undefined) data.desde = dto.desde ? new Date(dto.desde) : null;
    if (dto.hasta !== undefined) data.hasta = dto.hasta ? new Date(dto.hasta) : null;
    if (dto.orden !== undefined) data.orden = dto.orden;
    if (dto.activo !== undefined) data.activo = dto.activo;
    if (dto.tamano !== undefined) data.tamano = tamanoNovedad(dto.tamano);

    await this.prisma.novedad.update({
      where: { id: novedadId },
      data,
    });

    if (dto.fotos !== undefined) {
      await this.prisma.novedadFoto.deleteMany({ where: { novedad_id: novedadId } });
      if (dto.fotos.length > 0) {
        await this.asociarFotosNovedad(novedadId, dto.fotos);
      }
    }

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'novedades',
      accion: 'ACTUALIZAR_NOVEDAD',
      resultado: 'OK',
      partyId: usuario?.partyId,
      despues: { id, cambios: data },
    });

    return {
      ok: true,
      id,
      mensaje: 'Novedad actualizada exitosamente',
    };
  }

  async eliminarNovedad(id: string, usuario?: UsuarioAutenticado) {
    const novedadId = BigInt(id);
    const existente = await this.prisma.novedad.findUnique({ where: { id: novedadId } });
    if (!existente) throw new NotFoundException('Novedad no encontrada');

    // Las filas de novedad_foto se borran en cascada; los archivos se conservan.
    await this.prisma.novedad.delete({ where: { id: novedadId } });

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'novedades',
      accion: 'ELIMINAR_NOVEDAD',
      resultado: 'OK',
      partyId: usuario?.partyId,
      antes: { id, titulo: existente.titulo, tipo: existente.tipo },
    });

    return { ok: true };
  }

  async obtenerNovedadesEncabezadoAdmin() {
    const [publicadoParam, borradorParam] = await Promise.all([
      this.prisma.parametro.findUnique({ where: { clave: 'contenido_novedades_encabezado' } }),
      this.prisma.parametro.findUnique({ where: { clave: 'contenido_novedades_encabezado_borrador' } }),
    ]);

    const pubVal = (publicadoParam?.valor as any) || {};
    const publicado = {
      etiqueta: (pubVal.etiqueta || '').trim() || NOVEDADES_ENCABEZADO_DEFAULT.etiqueta,
      titulo: (pubVal.titulo || '').trim() || NOVEDADES_ENCABEZADO_DEFAULT.titulo,
      subtitulo: (pubVal.subtitulo || '').trim() || NOVEDADES_ENCABEZADO_DEFAULT.subtitulo,
    };

    const tieneBorrador = Boolean(borradorParam);
    const borVal = (borradorParam?.valor as any) || {};
    const encabezado = tieneBorrador
      ? {
          etiqueta: (borVal.etiqueta || '').trim() || NOVEDADES_ENCABEZADO_DEFAULT.etiqueta,
          titulo: (borVal.titulo || '').trim() || NOVEDADES_ENCABEZADO_DEFAULT.titulo,
          subtitulo: (borVal.subtitulo || '').trim() || NOVEDADES_ENCABEZADO_DEFAULT.subtitulo,
        }
      : publicado;

    return {
      encabezado,
      publicado,
      tieneBorrador,
    };
  }

  async guardarBorradorNovedadesEncabezado(
    dto: ActualizarNovedadesEncabezadoDto,
    usuario?: UsuarioAutenticado,
  ) {
    const borrador = {
      etiqueta: (dto.etiqueta || '').trim() || NOVEDADES_ENCABEZADO_DEFAULT.etiqueta,
      titulo: (dto.titulo || '').trim() || NOVEDADES_ENCABEZADO_DEFAULT.titulo,
      subtitulo: (dto.subtitulo || '').trim() || NOVEDADES_ENCABEZADO_DEFAULT.subtitulo,
    };

    await this.prisma.parametro.upsert({
      where: { clave: 'contenido_novedades_encabezado_borrador' },
      update: { valor: borrador as any },
      create: { clave: 'contenido_novedades_encabezado_borrador', valor: borrador as any },
    });

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'novedades',
      accion: 'GUARDAR_BORRADOR_ENCABEZADO',
      resultado: 'OK',
      partyId: usuario?.partyId,
      despues: borrador,
    });

    return {
      ok: true,
      encabezado: borrador,
      tieneBorrador: true,
      mensaje: 'Borrador del encabezado guardado',
    };
  }

  async descartarNovedadesEncabezado(usuario?: UsuarioAutenticado) {
    await this.prisma.parametro.deleteMany({
      where: { clave: 'contenido_novedades_encabezado_borrador' },
    });
    await this.prisma.parametro.deleteMany({ where: { clave: CLAVE_NOVEDADES_BORRADOR } });
    await this.prisma.parametro.deleteMany({ where: { clave: `${CLAVE_NOVEDADES_MOMENTOS}_borrador` } });

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'novedades',
      accion: 'DESCARTAR_BORRADOR_ENCABEZADO',
      resultado: 'OK',
      partyId: usuario?.partyId,
    });

    const datos = await this.obtenerNovedadesEncabezadoAdmin();
    return {
      ok: true,
      ...datos,
      mensaje: 'Borrador del encabezado descartado',
    };
  }

  // --- Conócenos: borrador y publicado, como el encabezado de novedades ---

  async obtenerConocenosAdmin() {
    const [pub, bor] = await Promise.all([
      this.prisma.parametro.findUnique({ where: { clave: CLAVE_CONOCENOS } }),
      this.prisma.parametro.findUnique({ where: { clave: `${CLAVE_CONOCENOS}_borrador` } }),
    ]);
    const publicado = normalizarConocenos(pub?.valor);
    const tieneBorrador = Boolean(bor);
    return { contenido: tieneBorrador ? normalizarConocenos(bor?.valor) : publicado, publicado, tieneBorrador };
  }

  async guardarBorradorConocenos(dto: unknown, usuario?: UsuarioAutenticado) {
    const borrador = normalizarConocenos(sinDataUrls(dto));
    await this.prisma.parametro.upsert({
      where: { clave: `${CLAVE_CONOCENOS}_borrador` },
      update: { valor: borrador as any },
      create: { clave: `${CLAVE_CONOCENOS}_borrador`, valor: borrador as any },
    });
    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'novedades',
      accion: 'GUARDAR_BORRADOR_CONOCENOS',
      resultado: 'OK',
      partyId: usuario?.partyId,
      despues: borrador,
    });
    return { ok: true, contenido: borrador, tieneBorrador: true, mensaje: 'Borrador de Conócenos guardado' };
  }

  async publicarConocenos(usuario?: UsuarioAutenticado) {
    const bor = await this.prisma.parametro.findUnique({ where: { clave: `${CLAVE_CONOCENOS}_borrador` } });
    if (!bor) throw new BadRequestException('No hay borrador de Conócenos para publicar');
    await this.prisma.parametro.upsert({
      where: { clave: CLAVE_CONOCENOS },
      update: { valor: bor.valor as any },
      create: { clave: CLAVE_CONOCENOS, valor: bor.valor as any },
    });
    await this.prisma.parametro.deleteMany({ where: { clave: `${CLAVE_CONOCENOS}_borrador` } });
    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'novedades',
      accion: 'PUBLICAR_CONOCENOS',
      resultado: 'OK',
      partyId: usuario?.partyId,
      despues: bor.valor as any,
    });
    return { ok: true, ...(await this.obtenerConocenosAdmin()), mensaje: 'Conócenos publicado' };
  }

  async descartarConocenos(usuario?: UsuarioAutenticado) {
    await this.prisma.parametro.deleteMany({ where: { clave: `${CLAVE_CONOCENOS}_borrador` } });
    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'novedades',
      accion: 'DESCARTAR_BORRADOR_CONOCENOS',
      resultado: 'OK',
      partyId: usuario?.partyId,
    });
    return { ok: true, ...(await this.obtenerConocenosAdmin()), mensaje: 'Borrador de Conócenos descartado' };
  }

  // --- Novedades: borrador de todas las tarjetas (texto, foto, tamaño, orden, activa, nuevas y quitadas) ---

  async obtenerNovedadesBorrador() {
    const p = await this.prisma.parametro.findUnique({ where: { clave: CLAVE_NOVEDADES_BORRADOR } });
    const items = (p?.valor as any)?.items;
    return { items: Array.isArray(items) ? items : null, tieneBorrador: Array.isArray(items) };
  }

  async guardarNovedadesBorrador(items: unknown, usuario?: UsuarioAutenticado) {
    if (!Array.isArray(items)) throw new BadRequestException('Las novedades del borrador deben ser una lista');
    const listaSinDataUrls = sinDataUrls(items) as any[];
    const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined);
    const limpias = listaSinDataUrls
      .filter((n: any) => n && typeof n.id === 'string' && n.id)
      .slice(0, 100)
      .map((n: any) => ({
        id: n.id,
        tipo: txt(n.tipo, 30) || 'AVISO',
        titulo: txt(n.titulo, 200) ?? '',
        texto: txt(n.texto, 1000) ?? null,
        tema: txt(n.tema, 60) ?? null,
        video_url: txt(n.video_url, 500) ?? null,
        evento_fecha: txt(n.evento_fecha, 40) ?? null,
        evento_lugar: txt(n.evento_lugar, 200) ?? null,
        desde: txt(n.desde, 40) ?? null,
        hasta: txt(n.hasta, 40) ?? null,
        activo: n.activo !== false,
        tamano: tamanoNovedad(n.tamano),
        fotos: (Array.isArray(n.fotos) ? n.fotos : []).filter((f: unknown) => typeof f === 'string' && f).slice(0, 12),
      }));
    await this.prisma.parametro.upsert({
      where: { clave: CLAVE_NOVEDADES_BORRADOR },
      update: { valor: { items: limpias } as any },
      create: { clave: CLAVE_NOVEDADES_BORRADOR, valor: { items: limpias } as any },
    });
    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'novedades',
      accion: 'GUARDAR_BORRADOR_NOVEDADES',
      resultado: 'OK',
      partyId: usuario?.partyId,
      despues: { cantidad: limpias.length },
    });
    return { ok: true, items: limpias, tieneBorrador: true };
  }

  /** Aplica el borrador de tarjetas: las que ya no están se eliminan, las «nueva-…» se crean y el orden es el de la lista. */
  private async aplicarNovedadesBorrador(usuario?: UsuarioAutenticado) {
    const { items } = await this.obtenerNovedadesBorrador();
    if (!items) return;
    const existentes = await this.prisma.novedad.findMany({ select: { id: true } });
    const idsBorrador = new Set(items.map((n: any) => n.id));
    for (const e of existentes) {
      if (!idsBorrador.has(e.id.toString())) await this.eliminarNovedad(e.id.toString(), usuario);
    }
    const idsActuales = new Set(existentes.map((e: any) => e.id.toString()));
    for (const [i, n] of (items as any[]).entries()) {
      const datos = {
        tipo: n.tipo,
        titulo: n.titulo || 'Novedad',
        texto: n.texto ?? undefined,
        tema: n.tema ?? undefined,
        video_url: n.video_url ?? undefined,
        evento_fecha: n.evento_fecha || undefined,
        evento_lugar: n.evento_lugar ?? undefined,
        desde: n.desde || undefined,
        hasta: n.hasta || undefined,
        activo: n.activo,
        tamano: n.tamano,
        orden: i + 1,
        fotos: n.fotos,
      };
      if (idsActuales.has(n.id)) await this.actualizarNovedad(n.id, datos, usuario);
      else await this.crearNovedad(datos, usuario);
    }
    await this.prisma.parametro.deleteMany({ where: { clave: CLAVE_NOVEDADES_BORRADOR } });
  }

  // --- Novedades: fotos de «Momentos Caprichos». Son propias: no reutilizan las fotos de las tarjetas ---

  async obtenerNovedadesMomentosAdmin() {
    const [pub, bor] = await Promise.all([
      this.prisma.parametro.findUnique({ where: { clave: CLAVE_NOVEDADES_MOMENTOS } }),
      this.prisma.parametro.findUnique({ where: { clave: `${CLAVE_NOVEDADES_MOMENTOS}_borrador` } }),
    ]);
    const tieneBorrador = Boolean(bor);
    const fuente = tieneBorrador ? bor : pub;
    return { fotos: normalizarGaleria((fuente?.valor as any)?.fotos), tieneBorrador };
  }

  async guardarNovedadesMomentosBorrador(fotos: unknown, usuario?: UsuarioAutenticado) {
    if (!Array.isArray(fotos)) throw new BadRequestException('Las fotos de Momentos deben ser una lista');
    const limpias = normalizarGaleria(sinDataUrls(fotos));
    await this.prisma.parametro.upsert({
      where: { clave: `${CLAVE_NOVEDADES_MOMENTOS}_borrador` },
      update: { valor: { fotos: limpias } as any },
      create: { clave: `${CLAVE_NOVEDADES_MOMENTOS}_borrador`, valor: { fotos: limpias } as any },
    });
    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'novedades',
      accion: 'GUARDAR_BORRADOR_MOMENTOS',
      resultado: 'OK',
      partyId: usuario?.partyId,
      despues: { cantidad: limpias.length },
    });
    return { ok: true, fotos: limpias, tieneBorrador: true };
  }

  async publicarNovedades(usuario?: UsuarioAutenticado) {
    await this.aplicarNovedadesBorrador(usuario);

    // Momentos: si hay borrador, pasa a publicado tal cual (sus fotos son las suyas)
    const borradorMomentos = await this.prisma.parametro.findUnique({
      where: { clave: `${CLAVE_NOVEDADES_MOMENTOS}_borrador` },
    });
    if (borradorMomentos) {
      await this.prisma.parametro.upsert({
        where: { clave: CLAVE_NOVEDADES_MOMENTOS },
        update: { valor: borradorMomentos.valor as any },
        create: { clave: CLAVE_NOVEDADES_MOMENTOS, valor: borradorMomentos.valor as any },
      });
      await this.prisma.parametro.deleteMany({ where: { clave: `${CLAVE_NOVEDADES_MOMENTOS}_borrador` } });
    }

    // Si hay borrador de encabezado de novedades, promoverlo a publicado
    const borradorEncabezado = await this.prisma.parametro.findUnique({
      where: { clave: 'contenido_novedades_encabezado_borrador' },
    });
    if (borradorEncabezado) {
      await this.prisma.parametro.upsert({
        where: { clave: 'contenido_novedades_encabezado' },
        update: { valor: borradorEncabezado.valor as any },
        create: { clave: 'contenido_novedades_encabezado', valor: borradorEncabezado.valor as any },
      });
      await this.prisma.parametro.deleteMany({
        where: { clave: 'contenido_novedades_encabezado_borrador' },
      });
    }

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'novedades',
      accion: 'PUBLICAR_NOVEDADES',
      resultado: 'OK',
      partyId: usuario?.partyId,
    });

    try {
      this.eventosGateway.emitirAdmin('novedades:actualizadas', { timestamp: new Date() });
    } catch { /* el aviso en tiempo real es opcional; el cambio ya se guardo */ }

    return {
      ok: true,
      mensaje: 'Novedades publicadas en la carta exitosamente',
    };
  }

  private async asociarFotosNovedad(novedadId: bigint, fotos: string[]) {
    let ord = 1;
    for (const f of fotos) {
      const ruta = rutaDesdeUrl(f);
      let archivo = await this.prisma.archivo.findFirst({ where: { ruta } });
      if (!archivo) {
        archivo = await this.prisma.archivo.create({
          data: {
            ruta,
            tipo_mime: 'image/webp',
            bytes: 1024,
            privado: false,
          },
        });
      }
      await this.prisma.novedadFoto.upsert({
        where: {
          novedad_id_archivo_id: {
            novedad_id: novedadId,
            archivo_id: archivo.id,
          },
        },
        update: { orden: ord },
        create: {
          novedad_id: novedadId,
          archivo_id: archivo.id,
          orden: ord,
        },
      });
      ord++;
    }
  }

  // =========================================================================
  // ADMINISTRATIVO: DESTACADAS DE LA CARTA (FT-CON-03)
  // =========================================================================

  private async leerMetaDestacadas(): Promise<DestacadasMeta> {
    const param = await this.prisma.parametro.findUnique({
      where: { clave: 'carta_destacadas_meta' },
    });
    const val = (param?.valor as any) || {};
    return {
      activos: val.activos && typeof val.activos === 'object' ? val.activos : {},
      fotosMeta: val.fotosMeta && typeof val.fotosMeta === 'object' ? val.fotosMeta : {},
    };
  }

  private async guardarMetaDestacadas(meta: DestacadasMeta): Promise<void> {
    await this.prisma.parametro.upsert({
      where: { clave: 'carta_destacadas_meta' },
      update: { valor: meta as any },
      create: { clave: 'carta_destacadas_meta', valor: meta as any },
    });
  }

  async listarDestacadasAdmin() {
    const [destacadas, meta] = await Promise.all([
      this.prisma.destacada.findMany({
        orderBy: { orden: 'asc' },
        include: {
          fotos: {
            include: { archivo: true },
            orderBy: { orden: 'asc' },
          },
          portada_archivo: true,
        },
      }),
      this.leerMetaDestacadas(),
    ]);

    return destacadas.map((d) => {
      const idStr = d.id.toString();
      const activo =
        meta.activos[idStr] !== undefined
          ? meta.activos[idStr]
          : !extraerOffDeRuta(d.portada_archivo?.ruta);
      const fotosMeta = meta.fotosMeta[idStr];
      const fotos =
        fotosMeta && fotosMeta.length > 0
          ? fotosMeta.map((fm, idx) => ({
              id: fm.id || `${idStr}-${idx + 1}`,
              url: urlArchivo(fm.url),
              pie: fm.pie ?? extraerPieDeRuta(fm.url),
            }))
          : d.fotos.map((f) => ({
              id: f.archivo.id.toString(),
              url: urlArchivo(f.archivo.ruta),
              pie: extraerPieDeRuta(f.archivo.ruta),
            }));
      return {
        id: idStr,
        titulo: d.titulo,
        orden: d.orden,
        activo,
        archivada: d.archivada,
        portada_url: d.portada_archivo
          ? urlArchivo(d.portada_archivo.ruta)
          : null,
        fotos,
      };
    });
  }

  async crearDestacada(dto: CrearDestacadaDto, usuario?: UsuarioAutenticado) {
    const maxOrden = await this.prisma.destacada.aggregate({ _max: { orden: true } });
    const nuevoOrden = dto.orden ?? (maxOrden._max.orden ?? 0) + 1;

    let portadaArchivoId: bigint | null = null;
    if (dto.portada_url) {
      const rutaPortada = rutaDesdeUrl(dto.portada_url);
      let archivo = await this.prisma.archivo.findFirst({ where: { ruta: rutaPortada } });
      if (!archivo) {
        archivo = await this.prisma.archivo.create({
          data: {
            ruta: rutaPortada,
            tipo_mime: 'image/webp',
            bytes: 1024,
            privado: false,
          },
        });
      }
      portadaArchivoId = archivo.id;
    }

    const creada = await this.prisma.destacada.create({
      data: {
        titulo: dto.titulo,
        orden: nuevoOrden,
        portada_archivo_id: portadaArchivoId,
        archivada: false,
      },
    });

    if (dto.activo !== undefined) {
      const meta = await this.leerMetaDestacadas();
      meta.activos[creada.id.toString()] = dto.activo;
      await this.guardarMetaDestacadas(meta);
    }

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'destacadas',
      accion: 'CREAR_DESTACADA',
      resultado: 'OK',
      partyId: usuario?.partyId,
      despues: { id: creada.id.toString(), titulo: creada.titulo },
    });

    return {
      ok: true,
      id: creada.id.toString(),
      mensaje: 'Destacada creada exitosamente',
    };
  }

  async actualizarDestacada(id: string, dto: ActualizarDestacadaDto, usuario?: UsuarioAutenticado) {
    const destacadaId = BigInt(id);
    const existente = await this.prisma.destacada.findUnique({ where: { id: destacadaId } });
    if (!existente) throw new NotFoundException('Destacada no encontrada');

    const data: any = {};
    if (dto.titulo !== undefined) data.titulo = dto.titulo;
    if (dto.orden !== undefined) data.orden = dto.orden;
    if (dto.archivada !== undefined) data.archivada = dto.archivada;

    if (dto.portada_url !== undefined) {
      if (dto.portada_url) {
        const rutaPortada = rutaDesdeUrl(dto.portada_url);
        let archivo = await this.prisma.archivo.findFirst({ where: { ruta: rutaPortada } });
        if (!archivo) {
          archivo = await this.prisma.archivo.create({
            data: { ruta: rutaPortada, tipo_mime: 'image/webp', bytes: 1024, privado: false },
          });
        }
        data.portada_archivo_id = archivo.id;
      } else {
        data.portada_archivo_id = null;
      }
    }

    await this.prisma.destacada.update({
      where: { id: destacadaId },
      data,
    });

    let metaCambiada = false;
    const meta = await this.leerMetaDestacadas();
    if (dto.activo !== undefined) {
      meta.activos[id] = dto.activo;
      metaCambiada = true;
    }

    if (dto.fotos !== undefined) {
      await this.prisma.destacadaFoto.deleteMany({ where: { destacada_id: destacadaId } });
      let ord = 1;
      const vistos = new Set<string>();
      const fotosMetaList: Array<{ id?: string; url: string; pie: string; orden: number }> = [];
      for (const item of dto.fotos) {
        const rutaFoto = rutaDesdeUrl(item.url);
        let archivo = await this.prisma.archivo.findFirst({ where: { ruta: rutaFoto } });
        if (!archivo) {
          archivo = await this.prisma.archivo.create({
            data: { ruta: rutaFoto, tipo_mime: 'image/webp', bytes: 1024, privado: false },
          });
        }
        const ordenItem = item.orden ?? ord++;
        fotosMetaList.push({
          id: archivo.id.toString(),
          url: item.url,
          pie: item.pie ?? extraerPieDeRuta(item.url),
          orden: ordenItem,
        });
        const keyArchivo = archivo.id.toString();
        if (!vistos.has(keyArchivo)) {
          vistos.add(keyArchivo);
          await this.prisma.destacadaFoto.create({
            data: {
              destacada_id: destacadaId,
              archivo_id: archivo.id,
              orden: ordenItem,
            },
          });
        }
      }
      meta.fotosMeta[id] = fotosMetaList;
      metaCambiada = true;
    }

    if (metaCambiada) {
      await this.guardarMetaDestacadas(meta);
    }

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'destacadas',
      accion: 'ACTUALIZAR_DESTACADA',
      resultado: 'OK',
      partyId: usuario?.partyId,
      despues: { id, cambios: data },
    });

    return {
      ok: true,
      id,
      mensaje: 'Destacada actualizada exitosamente',
    };
  }

  async archivarDestacada(id: string, archivar = true, usuario?: UsuarioAutenticado) {
    const destacadaId = BigInt(id);
    await this.prisma.destacada.update({
      where: { id: destacadaId },
      data: { archivada: archivar },
    });

    if (!archivar) {
      const meta = await this.leerMetaDestacadas();
      meta.activos[id] = false;
      await this.guardarMetaDestacadas(meta);
    }

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'destacadas',
      accion: archivar ? 'ARCHIVAR_DESTACADA' : 'RESTAURAR_DESTACADA',
      resultado: 'OK',
      partyId: usuario?.partyId,
      despues: { id, archivada: archivar },
    });

    return {
      ok: true,
      id,
      mensaje: archivar ? 'Destacada archivada' : 'Destacada restaurada',
    };
  }

  // DT-06: Excepción a la regla general: una destacada sí se puede eliminar físicamente
  async eliminarDestacada(id: string, usuario?: UsuarioAutenticado) {
    const destacadaId = BigInt(id);
    await this.prisma.destacada.delete({
      where: { id: destacadaId },
    });

    const meta = await this.leerMetaDestacadas();
    if (meta.activos[id] !== undefined || meta.fotosMeta[id] !== undefined) {
      delete meta.activos[id];
      delete meta.fotosMeta[id];
      await this.guardarMetaDestacadas(meta);
    }

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'destacadas',
      accion: 'ELIMINAR_DESTACADA',
      resultado: 'OK',
      partyId: usuario?.partyId,
      despues: { id },
    });

    return {
      ok: true,
      mensaje: 'Destacada eliminada para siempre',
    };
  }

  async cargarFotosEjemplo(usuario?: UsuarioAutenticado) {
    const destacadas = await this.prisma.destacada.findMany({
      where: { archivada: false },
      orderBy: { orden: 'asc' },
    });

    const ejemplos = [
      ['publico/seed/americano.webp', 'publico/seed/canelatte_caramel.webp'],
      ['publico/seed/capriberry_vainilla.webp', 'publico/seed/chocolate_caliente.webp'],
      ['publico/seed/croissant_mantequilla.webp', 'publico/seed/dona_artesanal.webp'],
      ['publico/seed/frappe_cafe.webp', 'publico/seed/frappe_choco_lucuma.webp'],
      ['publico/seed/frappe_oreo.webp', 'publico/seed/latte_caramelo.webp'],
    ];

    let idx = 0;
    for (const d of destacadas) {
      const rutas = ejemplos[idx % ejemplos.length];
      idx++;
      let ord = 1;
      for (const r of rutas) {
        let archivo = await this.prisma.archivo.findFirst({ where: { ruta: r } });
        if (!archivo) {
          archivo = await this.prisma.archivo.create({
            data: { ruta: r, tipo_mime: 'image/webp', bytes: 2048, privado: false },
          });
        }
        await this.prisma.destacadaFoto.upsert({
          where: {
            destacada_id_archivo_id: {
              destacada_id: d.id,
              archivo_id: archivo.id,
            },
          },
          update: { orden: ord },
          create: {
            destacada_id: d.id,
            archivo_id: archivo.id,
            orden: ord,
          },
        });
        ord++;
      }
    }

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'destacadas',
      accion: 'CARGAR_FOTOS_EJEMPLO',
      resultado: 'OK',
      partyId: usuario?.partyId,
    });

    return {
      ok: true,
      mensaje: 'Fotos de ejemplo cargadas en las destacadas',
    };
  }

  async publicarDestacadas(usuario?: UsuarioAutenticado) {
    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'destacadas',
      accion: 'PUBLICAR_DESTACADAS',
      resultado: 'OK',
      partyId: usuario?.partyId,
    });

    try {
      this.eventosGateway.emitirAdmin('destacadas:actualizadas', { timestamp: new Date() });
    } catch { /* el aviso en tiempo real es opcional; el cambio ya se guardo */ }

    return {
      ok: true,
      mensaje: 'Destacadas publicadas en la carta exitosamente',
    };
  }

  // =========================================================================
  // ADMINISTRATIVO: PALETA DE COLORES (FT-CON-02 / Paleta)
  // =========================================================================

  async obtenerPaletasAdmin() {
    const [publicada, borrador, paramPaleta, paramBorrador] = await Promise.all([
      this.prisma.versionCarta.findFirst({
        where: { estado: 'PUBLICADA' },
        orderBy: { id: 'desc' },
      }),
      this.prisma.versionCarta.findFirst({
        where: { estado: 'BORRADOR' },
        orderBy: { id: 'desc' },
      }),
      this.prisma.parametro.findUnique({
        where: { clave: 'carta_paleta_decoracion' },
      }),
      this.prisma.parametro.findUnique({
        where: { clave: 'carta_paleta_decoracion_borrador' },
      }),
    ]);

    const decoracionActiva = (borrador?.decoracion || publicada?.decoracion || 'NINGUNO').toLowerCase();
    const guardadas = (paramPaleta?.valor as any) || {};
    const borradorPaletas = (paramBorrador?.valor as any) || null;

    const tieneBorrador = !!paramBorrador;

    // Compilar los 10 temas
    const paletas: Record<string, Record<string, string>> = {};
    for (const [key, base] of Object.entries(PAL_DEFAULT)) {
      const g = borradorPaletas?.[key] || guardadas?.[key] || {};
      paletas[key] = { ...base, ...g };
    }

    let productoEjemplo: { categoria: string; nombre: string; sub: string; precio: string } | null = null;
    try {
      const prod = await this.prisma.producto?.findFirst?.({
        where: { nombre: 'FRAPPE OREO' },
        include: { categoria: true },
      });
      if (prod) {
        productoEjemplo = {
          categoria: prod.categoria?.nombre || 'Frappes',
          nombre: prod.nombre,
          sub: 'Disponible en 12, 16 y 21 oz',
          precio: `Desde s/ ${Number(prod.precio).toFixed(2)}`,
        };
      }
    } catch {
      // en tests sin mock de producto.findFirst
    }

    return {
      paletas,
      decoracionActiva,
      tieneBorrador,
      productoEjemplo,
    };
  }

  async guardarBorradorPaleta(dto: GuardarPaletaDto, usuario?: UsuarioAutenticado) {
    await this.prisma.parametro.upsert({
      where: { clave: 'carta_paleta_decoracion_borrador' },
      update: { valor: (dto.paletas as any) || {} },
      create: { clave: 'carta_paleta_decoracion_borrador', valor: (dto.paletas as any) || {} },
    });

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'paleta',
      accion: 'GUARDAR_BORRADOR_PALETA',
      resultado: 'OK',
      partyId: usuario?.partyId,
    });

    return {
      ok: true,
      mensaje: 'Borrador de colores guardado',
    };
  }

  async publicarPaleta(usuario?: UsuarioAutenticado) {
    const borrador = await this.prisma.parametro.findUnique({
      where: { clave: 'carta_paleta_decoracion_borrador' },
    });

    if (!borrador) {
      throw new BadRequestException('No hay cambios de paleta pendientes para publicar');
    }

    await this.prisma.parametro.upsert({
      where: { clave: 'carta_paleta_decoracion' },
      update: { valor: (borrador.valor as any) || {} },
      create: { clave: 'carta_paleta_decoracion', valor: (borrador.valor as any) || {} },
    });

    await this.prisma.parametro.delete({
      where: { clave: 'carta_paleta_decoracion_borrador' },
    });

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'paleta',
      accion: 'PUBLICAR_PALETA',
      resultado: 'OK',
      partyId: usuario?.partyId,
    });

    try {
      this.eventosGateway.emitirAdmin('paleta:actualizada', { timestamp: new Date() });
    } catch { /* el aviso en tiempo real es opcional; el cambio ya se guardo */ }

    return {
      ok: true,
      mensaje: 'Colores publicados en la carta exitosamente',
    };
  }

  async descartarPaleta(usuario?: UsuarioAutenticado) {
    const borrador = await this.prisma.parametro.findUnique({
      where: { clave: 'carta_paleta_decoracion_borrador' },
    });

    if (borrador) {
      await this.prisma.parametro.delete({
        where: { clave: 'carta_paleta_decoracion_borrador' },
      });
    }

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'paleta',
      accion: 'DESCARTAR_PALETA',
      resultado: 'OK',
      partyId: usuario?.partyId,
    });

    return {
      ok: true,
      mensaje: 'Cambios de colores descartados',
    };
  }

  // =========================================================================
  // ADMINISTRATIVO: MENSAJES Y BUZÓN DE OPINIONES (FT-CAR-03)
  // =========================================================================

  async listarMensajesAdmin() {
    const mensajes = await this.prisma.mensajeCarta.findMany({
      orderBy: { creado_en: 'desc' },
    });

    return mensajes.map((m) => ({
      id: m.id.toString(),
      tipo: m.tipo,
      texto: m.texto,
      nombre: m.nombre,
      contacto: m.contacto,
      creado_en: m.creado_en,
      atendido_en: m.atendido_en,
      atendido_por: m.atendido_por ? m.atendido_por.toString() : null,
      estado: m.atendido_en ? 'ATENDIDO' : 'NUEVO',
    }));
  }

  async atenderMensaje(id: string, usuario?: UsuarioAutenticado) {
    const mensajeId = BigInt(id);
    const mensaje = await this.prisma.mensajeCarta.findUnique({ where: { id: mensajeId } });
    if (!mensaje) throw new NotFoundException('Mensaje no encontrado');

    const actualizado = await this.prisma.mensajeCarta.update({
      where: { id: mensajeId },
      data: {
        atendido_en: new Date(),
        atendido_por: usuario?.partyId ?? null,
      },
    });

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'mensajes_carta',
      accion: 'ATENDER_MENSAJE',
      resultado: 'OK',
      partyId: usuario?.partyId,
      despues: { id },
    });

    return {
      ok: true,
      id: actualizado.id.toString(),
      mensaje: 'Mensaje marcado como atendido',
    };
  }

  // =========================================================================
  // ADMINISTRATIVO: RANKING MENSUAL (FT-CAR-03)
  // =========================================================================

  async obtenerRankingAdmin() {
    const anioMesActual = new Date().toISOString().slice(0, 7);
    const rankings = await this.prisma.rankingMes.findMany({
      orderBy: [{ anio_mes: 'desc' }, { puesto: 'asc' }],
      include: { producto: true },
    });

    const paramEstrellas = await this.prisma.parametro.findUnique({
      where: { clave: 'carta_estrellas_visible' },
    });
    const estrellasVisibles = paramEstrellas ? (paramEstrellas.valor as any)?.visible !== false : true;

    return {
      anioMesActual,
      estrellasVisibles,
      ranking: rankings.map((r) => ({
        anio_mes: r.anio_mes,
        productoId: r.producto_id.toString(),
        nombre: r.producto.nombre,
        unidades: r.unidades,
        puesto: r.puesto,
      })),
    };
  }

  async toggleVisibilidadEstrellas(visible: boolean, usuario?: UsuarioAutenticado) {
    await this.prisma.parametro.upsert({
      where: { clave: 'carta_estrellas_visible' },
      update: { valor: { visible } },
      create: { clave: 'carta_estrellas_visible', valor: { visible } },
    });

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'carta_diseno',
      accion: 'TOGGLE_ESTRELLAS',
      resultado: 'OK',
      partyId: usuario?.partyId,
      despues: { visible },
    });

    return {
      ok: true,
      visible,
      mensaje: visible ? 'Estrellas activadas en la carta' : 'Estrellas ocultas en la carta',
    };
  }
}
