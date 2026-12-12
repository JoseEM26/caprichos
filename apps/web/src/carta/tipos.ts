export interface TamanoCarta {
  id: string;
  nombre: string;
  precio: number;
  /** Donas y galletas con sabores: unidades que trae el tamaño (1, 6 o 12). */
  unidades?: number;
  /** Valor de la lista TAMANO: enlaza el tamaño con el precio del combo (foto, descripción y cantidades propias). */
  tamanoValorId?: string | null;
  /** Foto propia del tamaño; solo se muestra con `mostrarImagenesTamanos` del producto. */
  fotoUrl?: string | null;
}

export interface OpcionCarta {
  id: string;
  nombre: string;
  precioExtra: number;
  disponible: boolean;
  /** Foto propia de la opción; solo se muestra con `mostrarImagenes` del grupo. */
  fotoUrl?: string | null;
}

export interface GrupoOpcionesCarta {
  id: string;
  nombre: string;
  obligatorio: boolean;
  minimo: number;
  maximo: number;
  /** Interruptor «Mostrar imágenes» del grupo. */
  mostrarImagenes?: boolean;
  opciones: OpcionCarta[];
  /** Plan B: «Se acabaron: X. Elige entre: Y» */
  aviso?: string | null;
  /** Todas las opciones del paso agotadas por stock: el combo no se puede armar */
  sinStock?: boolean;
}

export interface SaborCarta {
  id: string;
  nombre: string;
  disponible: boolean;
  activo?: boolean;
  /** Foto propia del sabor; solo se muestra con `mostrarImagenesSabores` del producto. */
  fotoUrl?: string | null;
  /** Unidades que quedan de este sabor hoy; null = sin tope. Solo con saboresConStock. */
  quedan?: number | null;
}

/** Sabor elegido en una línea de mezcla: cuántas unidades de ese sabor. */
export interface SaborLinea {
  saborId: string;
  cantidad: number;
  /** Nombre para mostrar en el carrito; no viaja al servidor. */
  nombre?: string;
}

export interface ProductoCarta {
  id: string;
  nombre: string;
  descripcion: string | null;
  fotoUrl: string | null;
  /** Fotos extra (galería) del producto, en orden; la principal sigue en `fotoUrl`. */
  imagenes?: Array<{ id: string; url: string | null; orden: number }>;
  precio: number;
  tamanos: TamanoCarta[];
  grupos: GrupoOpcionesCarta[];
  sabores: SaborCarta[];
  /** Interruptores «Mostrar imágenes» de sabores y tamaños. */
  mostrarImagenesSabores?: boolean;
  mostrarImagenesTamanos?: boolean;
  noSumaBeneficios: boolean;
  disponible: boolean;
  agotadoHasta: string | null;
  /** Producto terminado con conteo (donas, galletas). Ausente o false = sin control de stock. */
  controlaStock?: boolean;
  /** Unidades que quedan hoy; null si no controla stock o no hay conteo de apertura del día. */
  quedan?: number | null;
  /** Stock por sabor (donas y galletas por media docena o docena): se elige cuántas de cada sabor. */
  saboresConStock?: boolean;
  /** «Stock compartido entre sabores»: un solo «Quedan N» del producto; los sabores no llevan saldo propio. */
  stockCompartidoSabores?: boolean;
  /** «Alcanza para …» (texto corto), si el producto lo trae. */
  porciones?: string | null;
  /** Alérgenos del producto; solo se muestran con alergenosConfirmados. */
  alergenos?: string[];
  alergenosConfirmados?: boolean;
}

export interface CategoriaCarta {
  id: string;
  nombre: string;
  orden: number;
  productos: ProductoCarta[];
}

export interface EstadoLocalCarta {
  abierta: boolean;
  motivo: string;
  texto: string;
  abre: string | null;
  cierra: string | null;
  pausaAltaDemanda: boolean;
  tiempoPrometidoMin: number | null;
  altaDemandaMin: number;
  cartaAvisoEntrada?: boolean;
}

export interface MedioPagoInfo {
  activo: boolean;
  titular?: string;
  numero?: string;
  qrUrl?: string;
  banco?: string;
  tipoCuenta?: string;
  cuenta?: string;
  cci?: string;
}

export interface HorarioDiaCarta {
  dia_semana: number;
  dia: string;
  abre: string | null;
  cierra: string | null;
  cerrado: boolean;
}

export interface DatosLocalCarta {
  nombre: string;
  direccion: string;
  telefono: string;
  whatsapp: string;
  redes: Record<string, string>;
  /** Frase bajo el nombre; el servidor manda «Cafetería artesanal» si el dueño no puso otra. */
  lema?: string;
  horario: HorarioDiaCarta[];
  mediosPago: Record<string, MedioPagoInfo>;
  /** Interruptores medio × canal (Configuración); la carta usa los de CARTA. Sin dato = todos como siempre. */
  mediosPagoCanal?: unknown;
  /** Orden, tamaño e insignia de los medios de pago (Configuración › Pagos) */
  mediosPagoPresentacion?: unknown;
  envioGratisDesde: number | null;
  envioGratisModo?: 'desde' | 'mas_de' | string;
  pedidoMinimo: number | null;
  puntosPorcentaje?: number;
  /** Umbrales de «Quedan N» y «¡Últimas!» (Configuración); sin dato valen 5 y 3. */
  avisoStock?: { quedan: number; ultimas: number };
  /** Propina opcional: interruptor de la carta y tope en soles (lo decide el dueño en Configuración) */
  propina?: { carta: boolean; bot: boolean; mozo?: boolean; caja?: boolean; tope: number };
  /** Pedir como invitado (sin celular): lo decide el dueño en Configuración. Sin dato = no permitido. */
  invitadoPermitido?: boolean;
  lat?: number;
  lng?: number;
}

export interface ConsultaEnvioRespuesta {
  cubierto: boolean;
  zona: string | null;
  tarifa: number | null;
  tarifaZona: number | null;
  gratisDesde: number;
  modoGratis: 'desde' | 'mas_de';
  /** Promo ENVIO_GRATIS vigente en la carta (aditivo). */
  envioGratisPromo?: { nombre: string; hasta: string | null; compraMinima: number | null } | null;
}

/** Dirección de la libreta del cliente con cuenta (GET /carta/cuenta/direcciones). */
export interface DireccionCliente {
  id: string;
  direccion: string;
  referencia: string | null;
  lat: number | null;
  lng: number | null;
  alias: string | null;
  usos: number;
  ultimoUsoEn: string;
  origen: string;
}

export interface OpcionElegida {
  id: string;
  nombre: string;
  precioExtra: number;
  grupoId: string;
  grupoNombre: string;
}

export interface UnidadPersonalizada {
  persona?: string;
  opciones: OpcionElegida[];
}

export interface LineaCarrito {
  id: string;
  productoId: string;
  nombre: string;
  fotoUrl?: string | null;
  tamanoId?: string;
  tamanoNombre?: string;
  precioBase: number;
  cantidad: number;
  opciones: OpcionElegida[];
  nota?: string;
  personas?: string[];
  /** Solo con «Comer en el local»: cuántas de sus unidades van para llevar (0..cantidad); el resto se come aquí. */
  llevar: number;
  /** Combo con parte fija: el combo y qué producto se eligió en cada parte (principal o reemplazo) */
  ofertaId?: string;
  /** Promo independiente (paquete pedido desde la carta): nombre para mostrarla como «🎁 Promo: …» en el carrito. */
  promoNombre?: string;
  /** Regalo de una promo REGALO: la línea va a precio 0 y apunta a la promo que la regala (su ofertaId). */
  regaloDeOfertaId?: string;
  esRegalo?: true;
  /** Paquete de una promo independiente (cada vez que se pide la promo es un paquete aparte): lo llevan sus líneas y su regalo. */
  paqueteId?: string;
  regaloDePaqueteId?: string;
  comboElecciones?: { parteId: string; productoId: string; saborId?: string }[];
  unidades?: UnidadPersonalizada[];
  /** Mezcla de sabores: unidades que reparte cada media docena o docena (del tamaño elegido). */
  unidadesPorMezcla?: number;
  /** Producto con stock: unidades que trae el tamaño elegido (1/2 docena = 6); cada cantidad consume estas unidades. */
  unidadesTamano?: number;
  sabores?: SaborLinea[];
  precioUnitario: number;
  subtotal: number;
}

export type ModalidadEntrega = 'DELIVERY' | 'RECOGER' | 'COMER_LOCAL';
export type TipoComprobante = 'SIMPLE' | 'BOLETA' | 'FACTURA';
export type MetodoPago = 'EFECTIVO' | 'YAPE' | 'PLIN' | 'TARJETA' | 'TRANSFERENCIA' | 'CULQI';

export interface DatosClienteFormulario {
  nombre: string;
  telefono: string;
}

export interface DatosEntregaFormulario {
  direccion: string;
  referencia?: string;
  lat?: number;
  lng?: number;
  origen?: 'GPS' | 'ESCRITA' | 'MAPA' | 'WHATSAPP' | 'ENLACE';
  costoEnvio: number | null;
  zona: string | null;
  fueraDeCobertura: boolean;
}

export interface DatosComprobanteFormulario {
  tipo: TipoComprobante;
  dni?: string;
  ruc?: string;
  razonSocial?: string;
  direccion?: string;
}

export interface DatosPagoFormulario {
  metodo: MetodoPago;
  pagaCon?: number;
}

export interface PedidoConfirmado {
  id: string;
  codigo: string;
  estado: string;
  subtotal: number;
  envio: number | null;
  total: number;
  mensaje: string;
  clienteNombre: string;
  modalidad: ModalidadEntrega;
  seguimientoToken: string;
  /** Propina aparte de la venta (0 o ausente = sin propina) */
  propina?: number;
  /** Se pidió con «Tarjeta / Yape en línea»: la confirmación abre el pago sola */
  enLinea?: boolean;
  creadoEn?: string;
  /** Pedido programado con el local cerrado: instante ISO pactado (la confirmación lo dice). */
  programadoPara?: string;
}
