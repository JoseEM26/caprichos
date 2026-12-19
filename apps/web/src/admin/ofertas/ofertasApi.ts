import { api, clienteFetch } from '../../comun/api';

/** Presentación de un producto (tamaño): «Unidad» = 1 unidad, «Media docena» = 6. */
export interface TamanoProductoItem {
  id: string;
  nombre: string;
  precio?: number;
  /** Id del valor de la lista de tamaños (lo que guarda la oferta). */
  valorId?: string;
  /** Unidades que trae la presentación. */
  unidades?: number;
}

export interface ComboPrecioItem {
  tamanoValorId?: string;
  tamanoNombre: string;
  precio: number;
  /** Solo en el editor: apagado = el tamaño no se ofrece. */
  activo?: boolean;
  /** Descripción y foto propias del tamaño (opcionales); sin ellas, la carta usa las del combo. */
  descripcion?: string | null;
  fotoArchivoId?: string | null;
  fotoUrl?: string | null;
  /** Solo carta: cantidad propia de cada parte para este tamaño ({ parteId: n }). */
  cantidades?: Record<string, number>;
}

/** Opción de una parte con lista (juguetes, donas) o alternativa: si se puede elegir ahora y, por sabor, cada sabor con su saldo. */
export interface OpcionDetalleCombo {
  id: string;
  nombre: string;
  disponible: boolean;
  /** Bloqueada por saldo 0 (se muestra «No hay stock») */
  sinStock?: boolean;
  /** Lugares que ocupa en la parte (solo si es más de 1; ausente = 1). */
  cupos?: number;
  /** Foto del producto (bebidas por categorías). */
  fotoUrl?: string;
  /** Categoría del producto (si el servidor la envía): habilita los chips de categoría en las bebidas del combo. */
  categoria?: string;
  sabores?: { id: string; nombre: string; disponible: boolean; saldo: number; fotoUrl?: string }[];
}

/** Alternativa de una parte: producto y cantidad («si no hay stock, el cliente podrá elegir»). Mismo precio del combo. */
export interface AlternativaParteItem extends OpcionDetalleCombo {
  cantidad: number;
  /** Tamaño del combo en el que vale (nombre del tamaño); null o ausente = todos los tamaños. */
  tamanoNombre?: string | null;
  tamanoValorId?: string | null;
}

export interface ComboParteItem {
  id?: string;
  tipo?: 'A_ELECCION' | 'UNA_DE' | 'FIJO';
  tipoParte?: 'A_ELECCION' | 'UNA_DE' | 'FIJO' | 'OPCIONES';
  cantidad: number;
  nombre?: string;
  categorias?: string[];
  productos?: any[];
  opciones?: any[];
  orden?: number;
  /** Alternativas en orden. Entrada (admin): producto y cantidad; salida: además disponibilidad ahora. */
  alternativas?: AlternativaParteItem[];
  /** Calculado por el servidor: el original no alcanza y hay alguna alternativa con stock. */
  alternativasActivas?: boolean;
  /** Calculado por el servidor en tiempo real */
  disponible?: boolean;
  opcionesDisponibles?: string[];
  principalNombre?: string;
  /** Complemento a elegir: las partes con el mismo grupo se reparten en paquetes (por nombre) y se elige UNO. Null = parte normal. */
  paqueteGrupo?: string | null;
  paqueteNombre?: string | null;
  /** Sabores permitidos en la parte (ids de sabor); vacío o ausente = todos. */
  saboresIds?: string[];
  /** Productos que no entran en la parte aunque su categoría sí. */
  productosExcluidos?: string[];
  /** Solo A_ELECCION: lugares que ocupa cada producto ({ productoId: 2 }); lo no listado vale 1. */
  cuposProducto?: Record<string, number>;
  /** Carta: mostrar la foto de cada elegible de la parte (apagado por defecto). */
  mostrarImagenes?: boolean;
  /** Cantidad propia por tamaño del combo ({ tamanoValorId: n }); lo no listado usa `cantidad`. */
  cantidadPorTamano?: Record<string, number>;
  /** Parte FIJO opcional: el cliente puede quitarla o pedir extras. `cantidad` = incluidas; lleva de cantidadMin a cantidadMax (null = incluidas). */
  opcional?: boolean;
  cantidadMin?: number;
  cantidadMax?: number | null;
  incluidaPorDefecto?: boolean;
  /** Cobro por cada unidad por encima de las incluidas; null = sin cobro. */
  precioExtra?: number | null;
  /** Solo del editor (no viaja al servidor): tipo de pieza de un complemento y si su título lo escribió el dueño. */
  pieza?: 'CATEGORIA' | 'PRODUCTO';
  nombreManual?: boolean;
  uid?: string;
  /** FIJO de un producto: tamaño (producto_tamano) elegido y su nombre; vacío = sin tamaño */
  tamanoId?: string | null;
  tamanoNombre?: string | null;
  tamanoUnidades?: number;
  /** A_ELECCION con lista (juguetes, donas): cada opción y si se puede elegir ahora. */
  opcionesDetalle?: OpcionDetalleCombo[];
  /** Parte de bebidas por categorías: el cliente elige «Bebida 1..N» entre `opcionesDetalle`. */
  bebidas?: boolean;
  /** Parte FIJA que es una bebida (siempre incluida): su vaso también lleva nombre. */
  bebidaFija?: boolean;
}

export interface LlevaPagaConfig {
  lleva: number;
  paga: number;
  precio: number;
  componentes: Array<{
    tipo: 'PRODUCTO' | 'CATEGORIA' | 'TIPO';
    productoId?: string;
    nombre: string;
    categoriaId?: string;
    cantidad: number;
  }>;
}

/** Tipos de oferta. REGALO = «Compra N × producto y llévate de regalo…» (con o sin delivery gratis). */
export type TipoOferta = 'COMBO' | 'LLEVA_PAGA' | 'DESCUENTO' | 'DESCUENTO_AUTOMATICO' | 'ENVIO_GRATIS' | 'REGALO';

export interface OfertaItem {
  id: string;
  tipo: TipoOferta;
  nombre: string;
  descripcion?: string | null;
  lleva?: number | null;
  paga?: number | null;
  subtipo?: string | null;
  aplicaA?: 'TODA_LA_CARTA' | 'CATEGORIA' | 'PRODUCTO';
  alcanceCategoriaId?: string | null;
  alcanceCategoriaIds?: string[];
  categoriasNombres?: string[];
  alcanceProductoId?: string | null;
  categoriaId?: string | null;
  categoriaNombre?: string | null;
  productoId?: string | null;
  productoNombre?: string | null;
  descuentoTipo?: 'PORCENTAJE' | 'MONTO' | 'MONTO_FIJO' | null;
  descuentoValor?: number | null;
  compraMinima?: number | null;
  dias?: number[];
  diasSemana?: number[];
  horaDesde?: string | null;
  horaHasta?: string | null;
  horaInicio?: string | null;
  horaFin?: string | null;
  fechaDesde?: string | null;
  fechaHasta?: string | null;
  fechaInicio?: string | null;
  fechaFin?: string | null;
  canales?: string[];
  /** Tipos de pedido donde vale (COMER_LOCAL, LLEVAR, RECOGER, DELIVERY); vacío = todos */
  modalidades?: string[];
  /** Medios de pago con los que vale (promo por medio); vacío = cualquier medio */
  mediosPago?: string[];
  limiteUsos?: number | null;
  /** REGALO: productos que se pueden regalar (con más de uno, el cliente elige uno). */
  regaloProductoIds?: string[];
  /** REGALO: categorías de regalo; el cliente elige uno de sus productos activos. Debe haber productos o categorías. */
  regaloCategoriaIds?: string[];
  /** REGALO: unidades que se regalan (def. 1). */
  regaloCantidad?: number;
  /** REGALO y COMBO: el pedido lleva delivery gratis cuando cumple la promo. */
  incluyeEnvioGratis?: boolean;
  /** REGALO: tamaño exigido del producto que hay que comprar (id del valor de tamaño); null = cualquier presentación. Solo con producto. */
  alcanceTamanoValorId?: string | null;
  /** REGALO (salida): nombre de ese tamaño, para el resumen («Media docena»). */
  alcanceTamanoNombre?: string | null;
  /** REGALO: promo independiente; el regalo y el delivery gratis solo se dan si el cliente la pide desde la carta. Exige producto. */
  independiente?: boolean;
  /** REGALO: presentación del regalo. Valor = esa presentación; libre = el cliente elige; ninguno = la más pequeña. */
  regaloTamanoValorId?: string | null;
  regaloTamanoNombre?: string | null;
  regaloTamanoLibre?: boolean;
  /** REGALO (lectura): productos de regalo ya expandidos por el servidor (sueltos + los de las categorías, sin repetir). */
  regaloProductos?: { id: string; nombre: string }[];
  usosActuales?: number;
  noSumaBeneficios?: boolean;
  mostrarEnSaludoBot?: boolean;
  soloPrimeraCompra?: boolean;
  orden?: number;
  activo: boolean;
  /** Se muestra en la carta virtual (el diseñador la oculta sin apagar el descuento) */
  visibleCarta?: boolean;
  /** Archivada: no sale en la lista normal. */
  archivada?: boolean;
  creadoEn: string;
  vigenteAhora?: boolean;
  imagenArchivoId?: string | null;
  imagenUrl?: string | null;
  combosPrecio?: ComboPrecioItem[];
  combosPrecios?: ComboPrecioItem[];
  combosParte?: ComboParteItem[];
  /** Combo: se puede armar ahora (calculado; no cambia `activo`) */
  disponible?: boolean;
  motivoAgotado?: string | null;
  /** Solo panel: piezas que bloquean el combo y por qué. */
  piezasBloqueadas?: { productoId: string; nombre: string; motivo: string }[];
  /** Última desactivación a mano (de la auditoría): cuándo y quién. Solo en el listado del panel. */
  desactivadaEn?: string | null;
  desactivadaPor?: string | null;
  /** Combo no armable por saldo 0 de sus productos: se muestra «No disponible». */
  sinStock?: boolean;
  combosPartes?: ComboParteItem[];
  llevaPaga?: LlevaPagaConfig | null;
}

export interface CuponItem {
  id: string;
  codigoBase: string;
  descripcion: string;
  modo: 'UNICO_COMPROBANTE' | 'COMPARTIDO' | 'ASIGNADO_PERSONAL';
  /** ASIGNADO_PERSONAL: dados (sin los quitados) y canjeados. */
  totalDados?: number;
  tipo?: 'PORCENTAJE' | 'MONTO_FIJO';
  descuentoTipo?: 'PORCENTAJE' | 'MONTO' | 'ENVIO_GRATIS';
  valor?: number;
  descuentoValor?: number;
  compraMinima?: number | null;
  /** Horario del cupón (vacío = siempre) */
  dias?: number[];
  horaDesde?: string | null;
  horaHasta?: string | null;
  fechaDesde?: string | null;
  fechaHasta?: string | null;
  maxUsos?: number | null;
  topeUsos?: number | null;
  usosActuales: number;
  maxPorCliente?: number | null;
  aplicaA?: 'TODA_LA_CARTA' | 'CATEGORIA' | 'PRODUCTO';
  categoriaId?: string | null;
  categoriaNombre?: string | null;
  productoId?: string | null;
  productoNombre?: string | null;
  imprimirEnComprobante?: boolean;
  tituloImpreso?: string | null;
  diasValidezImpreso?: number | null;
  diasValidez?: number | null;
  canal?: string;
  canales?: string[];
  /** Medios de pago con los que vale el cupón (vacío = cualquiera) */
  mediosPago?: string[];
  requiereCuenta?: boolean;
  orden: number;
  activo: boolean;
  totalEmitidos?: number;
  totalCanjeados?: number;
  totalVigentes?: number;
  vecesImpreso?: number;
  creadoEn: string;
}

export interface UsoCuponFila {
  fecha: string;
  pedidoCodigo: string;
  canal: string | null;
  aplicadoPor: string | null;
  cliente: { nombre: string | null; celular: string | null; sinCuenta?: boolean };
  totalPedido: number;
  descuento: number;
  anulado: boolean;
}

export interface DadoCuponFila {
  fecha: string;
  codigo: string;
  estado: 'VIGENTE' | 'CANJEADO' | 'VENCIDO' | 'ANULADO';
  pedidoOrigenCodigo: string | null;
  otorgadoPor: string | null;
  cliente: { nombre: string | null; celular: string | null; sinCuenta?: boolean };
  pedidoCanjeCodigo: string | null;
  canjeadoEn: string | null;
  canjeadoCanal: string | null;
  descuento: number;
}

export interface CuponParaDar {
  id: string;
  codigoBase: string;
  descripcion: string | null;
  descuentoTipo: string;
  descuentoValor: number;
  diasValidez: number;
  quedan: number | null;
  /** «Toda la carta», «Solo <producto>» o «Solo <categoría>» */
  alcance: string;
}

export interface CuponDado {
  id: string;
  cuponId: string;
  codigo: string;
  codigoBase?: string;
  descripcion: string | null;
  venceEn: string | null;
  estado: string;
}

export interface UsosCupon {
  cuponId: string;
  modo: 'UNICO_COMPROBANTE' | 'COMPARTIDO' | 'ASIGNADO_PERSONAL';
  resumen: {
    usos: number;
    tope: number | null;
    quedan: number | null;
    descuentoTotal: number;
    clientesDistintos: number;
    anulados: number;
    emitidos?: number;
    canjeados?: number;
    vencidos?: number;
  };
  /** `dados` y `canjeados` solo en ASIGNADO_PERSONAL (ahí `usos` = dados). */
  porTrabajador: { partyId: string | null; nombre: string; usos: number; soles: number; dados?: number; canjeados?: number }[];
  porDia: { dia: string; usos: number; soles: number }[];
  /** ASIGNADO_PERSONAL trae filas de tipo DadoCuponFila. */
  historial: { items: (UsoCuponFila | DadoCuponFila)[]; total: number; pagina: number; tamano: number; totalPaginas: number };
}

export interface CuponEmitidoItem {
  id: string;
  cuponId: string;
  codigo: string;
  pedidoOrigenId?: string | null;
  pedidoOrigenCodigo?: string | null;
  venceEn?: string | null;
  estado: 'VIGENTE' | 'CANJEADO' | 'VENCIDO' | 'ANULADO';
  canjeadoEn?: string | null;
  pedidoCanjeId?: string | null;
  pedidoCanjeCodigo?: string | null;
  motivoAnulacion?: string | null;
  anuladoEn?: string | null;
  creadoEn: string;
  cuponCodigoBase: string;
  cuponDescripcion: string;
  descuentoTipo: 'PORCENTAJE' | 'MONTO' | 'MONTO_FIJO';
  descuentoValor: number;
}

export interface ReglasAcumulacionItem {
  id: number;
  cuponConDescuento: boolean;
  promoConDescuento: boolean;
  cuponesPorComprobante: number;
  diasValidezCupon?: number;
  textoPie: string;
  actualizadoEn?: string;
}

export interface RevisionCupon {
  codigo: string;
  existe: boolean;
  aplicable: boolean;
  motivo: string | null;
  estado?: 'VIGENTE' | 'CANJEADO' | 'VENCIDO' | 'ANULADO' | 'INACTIVO';
  descuento?: number | null;
  nuevoTotal?: number | null;
  totalActual?: number | null;
  cupon: {
    codigoBase: string;
    descripcion: string | null;
    modo: string;
    tipo: 'PORCENTAJE' | 'MONTO' | 'ENVIO_GRATIS';
    valor: number;
    compraMinima: number | null;
    alcance: string | null;
    canales: string[];
    venceEn: string | null;
  } | null;
  dado?: { por: string | null; en: string; pedido: string | null; cliente: string | null } | null;
  canje?: { en: string | null; por: string | null; canal: string | null; pedido: string | null } | null;
}

/** Campos que se envían al crear o actualizar una oferta (los de REGALO solo cuando aplican: `regaloProductoIds` y/o `regaloCategoriaIds`). */
export type OfertaPayload = Partial<Omit<OfertaItem, 'id' | 'tipo' | 'regaloProductos' | 'creadoEn'>> & {
  nombre: string;
  tipo: TipoOferta;
};

export const ofertasApi = {
  // Ofertas (Promos y Descuentos)
  async listarOfertas(tipo?: string, soloActivas?: boolean, canal?: string, archivadas?: boolean): Promise<OfertaItem[]> {
    const params = new URLSearchParams();
    if (archivadas) params.append('archivadas', 'true');
    if (tipo) params.append('tipo', tipo);
    if (soloActivas !== undefined) params.append('soloActivas', String(soloActivas));
    if (canal) params.append('canal', canal);
    const query = params.toString() ? `?${params.toString()}` : '';
    return api.get<OfertaItem[]>(`/admin/ofertas${query}`);
  },

  /** Crear: el payload ya lleva `tipo`, y en REGALO, `regaloProductoIds`, `regaloCantidad` e `incluyeEnvioGratis`. */
  async crearOferta(payload: OfertaPayload): Promise<OfertaItem> {
    return api.post<OfertaItem>('/admin/ofertas', payload);
  },

  async actualizarOferta(id: string, payload: OfertaPayload): Promise<OfertaItem> {
    return api.put<OfertaItem>(`/admin/ofertas/${id}`, payload);
  },

  /** Al desactivar, `visibleCarta` dice si la carta la oculta (false) o la muestra como «No disponible» (true). */
  async cambiarEstadoOferta(id: string, activo: boolean, visibleCarta?: boolean): Promise<OfertaItem> {
    return api.patch<OfertaItem>(`/admin/ofertas/${id}/estado`, { activo, ...(visibleCarta !== undefined ? { visibleCarta } : {}) });
  },

  /** Archivar (solo una oferta desactivada) o restaurar; restaurar no la enciende. */
  async archivarOferta(id: string, archivada: boolean): Promise<OfertaItem> {
    return api.patch<OfertaItem>(`/admin/ofertas/${id}/archivar`, { archivada });
  },

  // Reglas
  async obtenerReglas(): Promise<ReglasAcumulacionItem> {
    return api.get<ReglasAcumulacionItem>('/admin/ofertas/reglas');
  },

  async actualizarReglas(payload: Partial<ReglasAcumulacionItem>): Promise<ReglasAcumulacionItem> {
    return api.put<ReglasAcumulacionItem>('/admin/ofertas/reglas', payload);
  },

  // Cupones
  async listarCupones(soloActivos?: boolean): Promise<CuponItem[]> {
    const query = soloActivos ? '?soloActivos=true' : '';
    return api.get<CuponItem[]>(`/admin/cupones${query}`);
  },

  async crearCupon(payload: any): Promise<CuponItem> {
    return api.post<CuponItem>('/admin/cupones', payload);
  },

  async actualizarCupon(id: string, payload: any): Promise<CuponItem> {
    return api.put<CuponItem>(`/admin/cupones/${id}`, payload);
  },

  async cambiarEstadoCupon(id: string, activo: boolean): Promise<CuponItem> {
    return api.patch<CuponItem>(`/admin/cupones/${id}/estado`, { activo });
  },

  async listarCuponesEmitidos(estado?: string, q?: string): Promise<CuponEmitidoItem[]> {
    const params = new URLSearchParams();
    if (estado && estado !== 'Todos') params.append('estado', estado);
    if (q) params.append('q', q);
    const query = params.toString() ? `?${params.toString()}` : '';
    return api.get<CuponEmitidoItem[]>(`/admin/cupones/emitidos${query}`);
  },

  async anularCuponEmitido(id: string, motivo: string): Promise<any> {
    return api.post(`/admin/cupones/emitidos/${id}/anular`, { motivo });
  },

  /** Sin pedidoId: la lista para la ventana de nuevo pedido (dado = null). Con pedidoId: también el cupón que ya tiene el pedido. */
  async cuponesParaDar(pedidoId?: string): Promise<{ cupones: CuponParaDar[]; dado: CuponDado | null }> {
    return api.get(pedidoId ? `/admin/cupones/para-dar?pedidoId=${encodeURIComponent(pedidoId)}` : '/admin/cupones/para-dar');
  },

  async darCupon(cuponId: string, pedidoId: string): Promise<CuponDado & { yaExistia: boolean }> {
    return api.post(`/admin/cupones/${cuponId}/dar`, { pedidoId });
  },

  async revisarCupon(codigo: string, pedidoId: string | undefined, canal: 'CAJA' | 'MOZO'): Promise<RevisionCupon> {
    return api.get(`/admin/cupones/revisar?codigo=${encodeURIComponent(codigo)}${pedidoId ? `&pedidoId=${encodeURIComponent(pedidoId)}` : ''}&canal=${canal}`);
  },

  async canjearCupon(codigo: string, pedidoId: string, canal: 'CAJA' | 'MOZO'): Promise<{ canjeado: boolean; descuento: number; totalActualizado: number }> {
    return api.post('/admin/cupones/canjear', { codigo, pedidoId, canal });
  },

  async quitarCuponDado(emitidoId: string): Promise<any> {
    return api.post(`/admin/cupones/dados/${emitidoId}/quitar`, {});
  },

  async usosDeCupon(id: string, pagina = 1, tamano = 10): Promise<UsosCupon> {
    return api.get<UsosCupon>(`/admin/cupones/${id}/usos?pagina=${pagina}&tamano=${tamano}`);
  },

  async subirFoto(file: File): Promise<{ id: string; url: string }> {
    const formData = new FormData();
    formData.append('archivo', file);
    return clienteFetch<{ id: string; url: string }>('/admin/archivos', {
      method: 'POST',
      body: formData,
    });
  },
};
