import { BotonAccion, FilaLista } from '../puerto/whatsapp-mensajeria.puerto';
import { DatosHorarioLocal } from './tipos-conversacion';
import { armarBienvenida, interpolar, NOMBRE_LOCAL_BOT, OpcionesBienvenida } from './bienvenida.util';

/**
 * Catálogo centralizado de textos y botones del bot de WhatsApp para Caprichos.
 * Fiel reflejo del guión y textos del mockup Chatbot.dc.html.
 *
 * Límites de WhatsApp Cloud API:
 * - Botón de mensaje de lista: máximo 20 caracteres.
 * - Título de fila de lista: máximo 24 caracteres.
 * - Descripción de fila de lista: máximo 72 caracteres.
 * - Hasta 10 filas por mensaje de lista.
 * - Título de botón de respuesta rápida (quick reply): máximo 20 caracteres.
 * - Hasta 3 botones de respuesta rápida por mensaje.
 * - Cuerpo del mensaje: máximo 1024 caracteres.
 */

// Botones de lista (action.button)
export const BOTON_LISTA_MENU = 'Ver opciones';
export const BOTON_LISTA_CATEGORIAS = 'Ver categorías';
export const BOTON_LISTA_PRODUCTOS = 'Ver productos';
export const BOTON_LISTA_PREGUNTAS = 'Ver preguntas';

// Títulos de sección de lista (action.sections[].title)
export const TITULO_SECCION_MENU = 'Menú';
export const TITULO_SECCION_CATEGORIAS = 'Categorías';
export const TITULO_SECCION_PREGUNTAS = 'Preguntas';

// Filas del Menú Principal (5 opciones; el pedido se toma por chat, con el flujo de pedido)
export const FILAS_MENU_PRINCIPAL: FilaLista[] = [
  { id: 'pedir', titulo: 'Hacer pedido', descripcion: 'Pide aquí mismo por WhatsApp' },
  { id: 'carta', titulo: 'Ver la carta', descripcion: 'Productos destacados y la carta' },
  { id: 'mipedido', titulo: 'Estado de mi pedido', descripcion: 'Cómo va tu pedido de hoy' },
  { id: 'preguntar', titulo: 'Preguntas frecuentes', descripcion: 'Horario, ubicación, pagos y más' },
  { id: 'persona', titulo: 'Hablar con una persona', descripcion: 'Te atiende alguien del equipo' },
];

// Botones de respuesta rápida comunes
export const BOTONES_MENU_PRINCIPAL: BotonAccion[] = [
  { id: 'pedir', titulo: 'Hacer pedido' },
  { id: 'btn_carta', titulo: 'Ver la carta' },
  { id: 'btn_persona', titulo: 'Hablar con persona' },
];

export const BOTON_HACER_PEDIDO: BotonAccion = {
  id: 'pedir',
  titulo: 'Hacer pedido',
};

export const BOTON_VOLVER_MENU: BotonAccion = {
  id: 'btn_menu',
  titulo: 'Volver al menú',
};

export const BOTON_VOLVER_CATEGORIAS: BotonAccion = {
  id: 'btn_categorias',
  titulo: 'Volver a categorías',
};

export const BOTON_VER_CARTA: BotonAccion = {
  id: 'btn_carta',
  titulo: 'Ver la carta',
};

export const BOTON_OTRAS_PREGUNTAS: BotonAccion = {
  id: 'btn_preguntas',
  titulo: 'Otras preguntas',
};

export const BOTON_HABLAR_PERSONA: BotonAccion = {
  id: 'btn_persona',
  titulo: 'Hablar con asesor',
};

export const BOTONES_MI_PEDIDO: BotonAccion[] = [
  { id: 'c_eta', titulo: '¿Cuánto falta?' },
  { id: 'c_dir', titulo: 'Cambiar dirección' },
  { id: 'btn_persona', titulo: 'Hablar con asesor' },
];

// Botones específicos del flujo de Pedido (Ola 2, Agente C)
export const BOTONES_PEDIDO_MODALIDAD: BotonAccion[] = [
  { id: 'ped_mod_delivery', titulo: 'Delivery' },
  { id: 'ped_mod_recojer', titulo: 'Para recoger' },
];

/** Delivery: se pide la ubicación actual; quien no quiere mandarla puede recoger en el local o salir al menú. */
export const BOTONES_PEDIDO_UBICACION: BotonAccion[] = [{ id: 'ped_mod_recojer', titulo: 'Mejor para recoger' }, BOTON_VOLVER_MENU];

export const BOTONES_PEDIDO_UBICACION_FALLIDA: BotonAccion[] = [
  { id: 'ped_mod_recojer', titulo: 'Para recoger' },
  BOTON_VOLVER_MENU,
];

export const BOTONES_PEDIDO_ACCION_CARRITO: BotonAccion[] = [
  { id: 'ped_otro', titulo: 'Agregar producto' },
  { id: 'ped_ver_carrito', titulo: 'Ver mi pedido' },
  { id: 'ped_continuar', titulo: 'Continuar' },
];

export const BOTONES_PEDIDO_TELEFONO: BotonAccion[] = [
  { id: 'ped_tel_mismo', titulo: 'Usar este número' },
  { id: 'ped_tel_otro', titulo: 'Escribir otro' },
];

export const BOTONES_PEDIDO_NOMBRES_ENVASE: BotonAccion[] = [
  { id: 'ped_nom_si', titulo: 'Sí, correcto' },
  { id: 'ped_nom_no', titulo: 'No, cambiar' },
];

export const BOTONES_PEDIDO_VER_CARRITO: BotonAccion[] = [
  { id: 'ped_continuar', titulo: 'Continuar' },
  { id: 'ped_otro', titulo: 'Agregar producto' },
  { id: 'ped_quitar', titulo: 'Quitar producto' },
];

export const BOTONES_PEDIDO_NOMBRE_CONFIRMAR: BotonAccion[] = [
  { id: 'ped_nombre_ok', titulo: 'Sí, es correcto' },
  { id: 'ped_nombre_otro', titulo: 'Escribir mi nombre' },
];

export const BOTONES_PEDIDO_COMPROBANTE: BotonAccion[] = [
  { id: 'ped_comp_simple', titulo: 'Comprobante simple' },
  { id: 'ped_comp_boleta', titulo: 'Boleta' },
  { id: 'ped_comp_factura', titulo: 'Factura' },
];

export const BOTONES_PEDIDO_PROPINA: BotonAccion[] = [
  { id: 'ped_propina_no', titulo: 'Sin propina' },
  { id: 'ped_propina_si', titulo: 'Dejar propina' },
];

export const BOTONES_PEDIDO_CONFIRMAR_FINAL: BotonAccion[] = [
  { id: 'ped_confirmar', titulo: 'Confirmar pedido' },
  { id: 'ped_cambiar', titulo: 'Cambiar algo' },
];

/** Resumen con ticket simple por defecto: quien necesita boleta o factura la pide aquí (sin preguntarlo a todos). */
export const BOTONES_PEDIDO_CONFIRMAR_FINAL_CON_COMPROBANTE: BotonAccion[] = [
  { id: 'ped_confirmar', titulo: 'Confirmar pedido' },
  { id: 'ped_cambiar', titulo: 'Cambiar algo' },
  { id: 'ped_comp_pedir', titulo: 'Boleta o factura' },
];

export const BOTONES_PEDIDO_CANCELAR_CONFIRMAR: BotonAccion[] = [
  { id: 'ped_cancelar_si', titulo: 'Sí, cancelar' },
  { id: 'ped_cancelar_no', titulo: 'No, continuar' },
];

export const BOTONES_PEDIDO_NOTAS: BotonAccion[] = [
  { id: 'ped_nota_sin', titulo: 'Sin notas' },
  { id: 'ped_continuar', titulo: 'Continuar' },
];

export const BOTONES_PEDIDO_RETOMAR: BotonAccion[] = [
  { id: 'ped_continuar', titulo: 'Sí, continuar' },
  { id: 'ped_otro', titulo: 'Agregar producto' },
  { id: 'ped_nuevo', titulo: 'Empezar de nuevo' },
];

export const BOTONES_PEDIDO_PERSONALIZAR: BotonAccion[] = [
  { id: 'ped_per_no', titulo: 'Así está bien' },
  { id: 'ped_per_si', titulo: 'Personalizar' },
];

export const BOTONES_PEDIDO_CANTIDADES: BotonAccion[] = [
  { id: 'ped_cant_1', titulo: '1 unidad' },
  { id: 'ped_cant_2', titulo: '2 unidades' },
  { id: 'ped_cant_3', titulo: '3 unidades' },
];

// Filas de Preguntas Frecuentes (mockup líneas 215-221: DUDAS)
export const FILAS_PREGUNTAS_FRECUENTES: FilaLista[] = [
  {
    id: 'faq_lactosa',
    titulo: 'Intolerancia lactosa',
    descripcion: 'Leche sin lactosa y bebida vegetal disponible',
  },
  {
    id: 'faq_calientes',
    titulo: 'Bebidas calientes',
    descripcion: 'Cafés y bebidas calientes disponibles',
  },
  {
    id: 'faq_postres',
    titulo: 'Postres de hoy',
    descripcion: 'Waffles y postres disponibles hoy',
  },
  {
    id: 'faq_horario',
    titulo: 'Horario y ubicación', // un solo botón: horario, dirección y cómo llegar
    descripcion: 'Horario de hoy, dirección y mapa',
  },
  {
    id: 'faq_pagos',
    titulo: 'Medios de pago',
    descripcion: 'Yape, Plin, efectivo, tarjeta y transferencia',
  },
  {
    id: 'faq_delivery',
    titulo: 'Costo de delivery',
    descripcion: 'Tarifas de envío y envío gratis',
  },
  {
    id: 'btn_persona',
    titulo: 'Hablar con una persona',
    descripcion: 'Atención personalizada con un asesor',
  },
];

export const TEXTO_ASISTIDO_FRASE_FIJA =
  'Ya avise a una persona; mientras tanto puedo ayudarte con esto:';

export const TEXTO_PERDONA_ESPERA = 'Perdona la espera 🙏 ¿te ayudo yo mientras tanto?';

export const BOTONES_MODO_ASISTIDO: BotonAccion[] = [
  { id: 'btn_asi_carta', titulo: 'Ver la carta' },
  { id: 'btn_asi_pedido', titulo: 'Estado de mi pedido' },
  { id: 'btn_asi_persona', titulo: 'Hablar con persona' },
];

export interface InfoEstadoPedido {
  codigo: string;
  estado: string;
  modalidad?: string;
  tiempoEstimadoMin?: number;
  tiempoMaxMin?: number;
  minutosTranscurridos?: number;
  altaDemanda?: boolean;
  minutosExtraDemanda?: number;
}

export interface InfoOfertaBot {
  nombre: string;
  tipo?: string;
  descripcion?: string | null;
  descuentoTipo?: string | null;
  descuentoValor?: number | null;
  compraMinima?: number | null;
  vigenteAhora: boolean;
  /** Combos: precio por tamaño («Regular S/ 33.00 · Grande S/ 37.00»). */
  combosPrecio?: { tamanoNombre?: string; precio: number }[];
  diasTexto?: string;
  horasTexto?: string;
}

/** Promociones que NO valen por WhatsApp: se nombran, pero no se ofrecen por el chat. */
export interface PromosFueraDeWhatsapp {
  /** Valen en la carta web (`tambienLocal`: además en el local). */
  soloWeb: (InfoOfertaBot & { tambienLocal?: boolean })[];
  /** Valen solo en el local. */
  soloLocal: InfoOfertaBot[];
  /** Enlace de la carta web. */
  cartaUrl?: string;
}

export interface InfoOpcionBot {
  nombre: string;
  precioExtra?: number;
  disponible: boolean;
  agotadoHasta?: string | null;
}

export interface InfoGrupoBot {
  nombre: string;
  obligatorio: boolean;
  opciones: InfoOpcionBot[];
}

export interface InfoProductoBot {
  id: string;
  nombre: string;
  descripcion?: string | null;
  precio: number;
  disponible: boolean;
  agotadoHasta?: string | null;
  tamanos?: { nombre: string; precio: number }[];
  grupos?: InfoGrupoBot[];
  sabores?: { nombre: string; disponible: boolean }[];
}

const TEXTO_ENVIO_GRATIS_DEFECTO = '🛵 Envío gratis por «{promo}»';

export const TEXTOS_BOT = {
  /**
   * Saludo de bienvenida (mockup línea 139 + aviso de alta demanda / pausa / horario cerrado).
   */
  saludoBienvenida: (
    nombre?: string | null,
    datosLocal?: DatosHorarioLocal | null,
    textoPersonalizado?: string | null,
    extra?: OpcionesBienvenida,
  ): string => {
    // Fuente única (bienvenida.util): saludo + promociones vigentes + «más descuento en la carta virtual»
    const textos = { ...(extra?.textos ?? {}) } as Record<string, string>;
    if (textoPersonalizado?.trim()) textos.chatbot_texto_bienvenida = textoPersonalizado;
    return armarBienvenida(nombre, datosLocal, { ...extra, textos });
  },

  /**
   * Mensaje de despedida cuando el cliente agradece o se despide.
   */
  despedida: (textoPersonalizado?: string | null): string => {
    return interpolar(
      textoPersonalizado?.trim() ||
      '¡Gracias a ti! 🥰 Te esperamos pronto en Caprichos ☕💛',
      { local: NOMBRE_LOCAL_BOT },
    );
  },

  /**
   * Respuesta informativa cuando el cliente solicita hacer un pedido (Ola 1 / ganchos Ola 2).
   * Mockup línea 336.
   */
  pedidoProximamente: (cartaUrl?: string | null): string => {
    const urlLimpia = String(cartaUrl || '').trim();
    const enlace = urlLimpia ? ` Puedes hacer tu pedido en nuestra carta digital: ${urlLimpia}` : '';
    return `Perfecto. ¿Cómo lo quieres?\n\nEsta opción estará disponible muy pronto para pedir directamente por WhatsApp.${enlace}`;
  },

  /**
   * Respuesta informativa para Reservar mesa (Ola 1 / gancho Ola 3).
   * Mockup línea 344.
   */
  reservaProximamente: (): string => {
    return '¿Para cuántas personas es la reserva?\n\nEsta opción estará disponible muy pronto para reservar por WhatsApp. Si deseas una mesa ahora, un asesor te puede ayudar.';
  },

  /**
   * Horario y ubicación integrando LocalService (mockup líneas 219-220).
   */
  horarioYUbicacion: (datos?: DatosHorarioLocal | null): string => {
    const direccion = datos?.direccion?.trim() || 'Av. Principal 123';
    const enlaceMapa =
      datos?.enlaceMapa?.trim() || 'https://www.google.com/maps?q=-12.0196436,-76.963255';
    const ref = datos?.referencia?.trim() ? ` ${datos.referencia.trim()}.` : '';
    const tel = datos?.telefono?.trim() ? ` Si prefieres llamar: ${datos.telefono.trim()}.` : '';

    if (datos?.pausaAltaDemanda) {
      const motivo = datos.motivoPausa || 'alta demanda de pedidos';
      return [
        `Por el momento no estamos recibiendo pedidos (${motivo}).`,
        `Estamos en ${direccion}.${ref}${tel}`,
        `Cómo llegar: ${enlaceMapa}`,
      ].join('\n');
    }

    let textoHorario = 'Cerrado por el momento.';
    if (datos?.abierta && datos.cierra) {
      textoHorario = `Abierto hoy hasta las ${datos.cierra}.`;
    } else if (!datos?.abierta && datos?.abre) {
      const hasta = datos.cierra ? ` (hasta las ${datos.cierra})` : '';
      textoHorario = `Cerrado · abre hoy a las ${datos.abre}${hasta}.`;
    }

    return [
      `Nuestro horario: ${datos?.textoEstado || 'Lunes a Domingo'}. Hoy: ${textoHorario}`,
      `Estamos en ${direccion}.${ref}${tel}`,
      `Cómo llegar: ${enlaceMapa}`,
    ].join('\n');
  },

  /**
   * Pase a persona (mockup línea 141).
   */
  pasarAPersona: (textoPersonalizado?: string | null): string => {
    return interpolar(
      textoPersonalizado?.trim() ||
      '¡Claro que sí! 🥰 Te paso con alguien del equipo; te escribe en unos minutos 💛\nSi quieres, cuéntame aquí qué necesitas para que te atiendan más rápido.',
      { local: NOMBRE_LOCAL_BOT },
    );
  },

  /**
   * Primera repregunta cuando no se entiende el mensaje (mockup línea 305).
   */
  noEntiendoRepregunta: (textoPersonalizado?: string | null): string => {
    return interpolar(
      textoPersonalizado?.trim() ||
      'Ay, creo que no te entendí bien 🙈 ¿Me cuentas qué necesitas?\nPuedes elegir una opción o escribirme de otra forma 💛',
      { local: NOMBRE_LOCAL_BOT },
    );
  },

  /**
   * Derivación automática tras no entender por segunda vez (mockup línea 304).
   */
  noEntiendoDerivacion: (textoPersonalizado?: string | null): string => {
    return interpolar(
      textoPersonalizado?.trim() ||
      'Disculpa, no logro entender bien tu mensaje 🙏 Mejor te paso con una persona del equipo para ayudarte con cariño 💛',
      { local: NOMBRE_LOCAL_BOT },
    );
  },

  /**
   * Error al consultar base de datos o servicio (requisito f).
   */
  errorServicio: (): string => {
    return 'Estoy teniendo un problema para ver eso, te paso con una persona.';
  },

  // ---------------------------------------------------------------------------
  // NAVEGACIÓN DE CARTA DENTRO DEL CHAT (requisitos a, b, c)
  // ---------------------------------------------------------------------------

  cuerpoCategorias: (abierto = true): string => {
    if (!abierto) {
      return 'Ahora estamos cerrados, pero puedes revisar nuestra carta de productos y precios:';
    }
    return 'Elige una categoría para ver sus productos y precios:';
  },

  categoriaAgotada: (categoria: string): string => {
    return `Todos los productos de la categoría ${categoria} están agotados por el momento. Te invitamos a revisar otra categoría.`;
  },

  cuerpoProductosCategoria: (categoria: string): string => {
    return `Estos son nuestros ${categoria.toLowerCase()}. ¿Cuál te provoca?`;
  },

  detalleProducto: (prod: InfoProductoBot, cartaUrl?: string | null): string => {
    const lineas: string[] = [];
    lineas.push(`*${prod.nombre.toUpperCase()}*`);

    if (prod.descripcion?.trim()) {
      lineas.push(prod.descripcion.trim());
    }

    if (!prod.disponible) {
      const retorno = prod.agotadoHasta ? ` (regresa aprox. ${prod.agotadoHasta})` : '';
      lineas.push(`\n⚠️ *Por ahora no está disponible*${retorno}.`);
    } else {
      if (prod.tamanos && prod.tamanos.length > 0) {
        lineas.push('\n*Presentaciones:*');
        prod.tamanos.forEach((t) => {
          lineas.push(`• ${t.nombre}: s/ ${t.precio.toFixed(2)}`);
        });
      } else {
        lineas.push(`\n*Precio:* s/ ${prod.precio.toFixed(2)}`);
      }

      if (prod.grupos && prod.grupos.length > 0) {
        prod.grupos.forEach((g) => {
          lineas.push(`\n*${g.nombre}:*`);
          g.opciones.forEach((o) => {
            const extra = o.precioExtra && o.precioExtra > 0 ? ` (+ s/ ${o.precioExtra.toFixed(2)})` : '';
            const disp = o.disponible ? '' : ' [Por ahora no disponible]';
            lineas.push(`• ${o.nombre}${extra}${disp}`);
          });
        });
      }

      if (prod.sabores && prod.sabores.length > 0) {
        lineas.push('\n*Sabores:*');
        prod.sabores.forEach((s) => {
          const disp = s.disponible ? '' : ' [Agotado]';
          lineas.push(`• ${s.nombre}${disp}`);
        });
      }
    }

    const enlace = cartaUrl ? `\n\nPídelo en nuestra carta virtual:\n${cartaUrl.trim()}` : '';
    lineas.push(enlace);

    return lineas.filter(Boolean).join('\n').slice(0, 1024);
  },

  /**
   * Promociones por canal, en bloques cortos (máx. 1024 caracteres, el tope del cuerpo de WhatsApp):
   *  1. Las que valen por este chat (se piden desde «Hacer un pedido» o «Pedir este»).
   *  2. Las SOLO de la carta web: se nombran y se manda al enlace, nunca se ofrecen por el chat.
   *  3. Las solo del local.
   *  4. Las que hoy no aplican.
   * Si no cabe todo, se recorta desde el final (primero las que hoy no aplican, luego local, web, WhatsApp) y se avisa.
   */
  promocionesHoy: (ofertas: InfoOfertaBot[], fuera?: PromosFueraDeWhatsapp): string => {
    const vigentes = (ofertas || []).filter((o) => o.vigenteAhora);
    const noVigentes = (ofertas || []).filter((o) => !o.vigenteAhora);
    const soloWeb = fuera?.soloWeb ?? [];
    const soloLocal = fuera?.soloLocal ?? [];
    if (vigentes.length + noVigentes.length + soloWeb.length + soloLocal.length === 0) {
      return 'Por el momento no tenemos promociones activas para hoy. ¡Revisa nuestra carta para ver todos los productos!';
    }

    const detalle = (o: InfoOfertaBot) => {
      const desc = o.descripcion ? ` — ${o.descripcion}` : '';
      const min = o.compraMinima ? ` (Compra mín. s/ ${o.compraMinima.toFixed(2)})` : '';
      return `• *${o.nombre}*${desc}${min}`;
    };
    const enlace = fuera?.cartaUrl?.trim();
    // Cada sección: encabezado, filas y pie (el enlace de la carta va siempre con la de la web)
    const secciones: { cabecera: string; filas: string[]; pie?: string }[] = [
      {
        cabecera: '🏷 *Vigentes hoy (las pides por aquí):*',
        filas: vigentes.flatMap((o) => [
          detalle(o),
          // Combo que el bot vende: el precio de cada tamaño; se pide desde «Hacer un pedido» o el botón «Pedir este»
          ...(o.tipo === 'COMBO' && o.combosPrecio?.length
            ? [`   ${o.combosPrecio.map((c) => `${c.tamanoNombre ? `${c.tamanoNombre} ` : ''}S/ ${Number(c.precio).toFixed(2)}`).join(' · ')}`]
            : []),
        ]),
      },
      {
        cabecera: '🌐 *Solo en nuestra carta web (no se piden por este chat):*',
        filas: soloWeb.map((o) => `${detalle(o)}${o.tambienLocal ? ' (y en el local)' : ''}`),
        pie: enlace ? `👉 ${enlace}` : undefined,
      },
      { cabecera: '🏪 *Solo en el local:*', filas: soloLocal.map(detalle) },
      {
        cabecera: '📅 *Otras promociones (hoy no aplican):*',
        filas: noVigentes.map((o) => `• *${o.nombre}*${o.diasTexto ? ` (aplica: ${o.diasTexto})` : ''}`),
      },
    ];

    const armar = (recortado: boolean) => {
      const bloques = secciones
        .filter((sec) => sec.filas.length > 0)
        .map((sec) => [sec.cabecera, ...sec.filas, ...(sec.pie ? [sec.pie] : [])].join('\n'));
      const cola = recortado ? `…y más promociones en nuestra carta${enlace ? `: ${enlace}` : '.'}` : '';
      return ['*Promociones y ofertas:*', ...bloques, ...(cola ? [cola] : [])].join('\n\n');
    };

    let texto = armar(false);
    // Recorta una fila a la vez desde el final (la sección que menos importa primero) hasta que quepa
    for (const sec of [...secciones].reverse()) {
      while (texto.length > 1024 && sec.filas.length > 0) {
        sec.filas.pop();
        texto = armar(true);
      }
    }
    return texto.slice(0, 1024);
  },

  // ---------------------------------------------------------------------------
  // MI PEDIDO Y SEGUIMIENTO (requisito d, mockup líneas 268-285)
  // ---------------------------------------------------------------------------

  miPedidoPedirCodigo: (): string => {
    return 'Por favor escribe el código de tu pedido (ejemplo: CP-0110) para consultar su estado:';
  },

  miPedidoNoEncontrado: (): string => {
    return 'No encuentro un pedido activo con tu número. ¿Quieres hacer uno ahora?';
  },

  miPedidoDemasiadasConsultas: (): string => {
    return 'Has consultado tu pedido varias veces en poco tiempo. Por favor espera un momento antes de volver a consultar.';
  },

  miPedidoOpciones: (codigo: string): string => {
    return `Claro. ¿Qué necesitas de tu pedido ${codigo}? También puedes escribírmelo.`;
  },

  miPedidoEstado: (info: InfoEstadoPedido): string => {
    const code = info.codigo;
    const st = info.estado.toLowerCase();

    if (st === 'esperando_pago') {
      return `Tu pedido ${code} está registrado y esperando la captura de tu pago 📲.`;
    }

    if (st === 'validando_pago') {
      return `Tu pedido ${code} tiene su captura en revisión por Caja 👩‍💻. En unos momentos te confirmamos.`;
    }

    if (st === 'entregado') {
      return `Tu pedido ${code} figura como entregado. Si hubo algún problema, ya avisé a una persona del equipo para que te escriba.`;
    }

    if (st === 'llego') {
      return `El repartidor ya está en tu puerta con el pedido ${code}. Por favor sal a recibirlo: espera como máximo 10 minutos.`;
    }

    if (st === 'en_camino' || st === 'ruta') {
      return `Tu pedido ${code} ya está en camino con el repartidor 🛵. Atenta a tu celular: te llamará al llegar.`;
    }

    const base = (info.tiempoEstimadoMin || 25) + (info.minutosExtraDemanda || 0);
    const tope = (info.tiempoMaxMin || 35) + (info.minutosExtraDemanda || 0);
    const transcurrido = info.minutosTranscurridos || 0;
    const demora = transcurrido >= tope;

    const estadoTexto = st === 'listo' ? 'listo y esperando al repartidor' : 'en cocina 👩‍🍳';

    if (demora) {
      return `Tu pedido está ${estadoTexto} y ya pasamos el tiempo que te dijimos (${base} a ${tope} minutos). Disculpa la demora: ya avisé al equipo para apurarlo y una persona te escribe.`;
    }

    const r1 = Math.max(0, base - transcurrido);
    const r2 = Math.max(5, tope - transcurrido);
    const tiempoTexto = r1 > 0 ? `${r1} a ${r2}` : `pocos (máximo ${r2})`;
    const extraDemanda = info.altaDemanda ? ' Hoy hay mucha demanda y tarda un poco más.' : '';

    return `Tu pedido ${code} está ${estadoTexto}. Te llega en unos ${tiempoTexto} minutos.${extraDemanda}`;
  },

  miPedidoCambioDireccion: (enRuta: boolean): string => {
    if (enRuta) {
      return 'Tu pedido ya salió con el repartidor y por seguridad no lo puedo cambiar desde aquí. Ya avisé a un asesor para que hable contigo y con el repartidor ahora mismo.';
    }
    return 'Tu pedido ya está en preparación. Ya avisé a un asesor para ver si se puede cambiar la dirección; si la nueva zona cuesta distinto, te confirma el nuevo envío.';
  },

  miPedidoCambioOAnulacion: (enRuta: boolean): string => {
    if (enRuta) {
      return 'Tu pedido ya va en camino y no se puede modificar. Ya avisé a un asesor por si necesitas algo más.';
    }
    return 'Tu pedido ya está en cocina y quitar productos no siempre se puede. Ya avisé a un asesor para revisarlo contigo ahora.';
  },

  // ---------------------------------------------------------------------------
  // PREGUNTAS FRECUENTES (requisito e, mockup líneas 215-221)
  // ---------------------------------------------------------------------------

  preguntasCuerpo: (): string => {
    return 'Hola, soy Capri, la asistente virtual de Caprichos. Dime tu consulta y te ayudo.';
  },

  faqLactosa: (opcionesLeche: { nombre: string; extra: number; disponible: boolean }[]): string => {
    const disponibles = opcionesLeche.filter((o) => o.disponible);
    const textoLeches = disponibles.length > 0
      ? disponibles
          .map((o) => (o.extra > 0 ? `${o.nombre} (+ s/ ${o.extra.toFixed(2)})` : o.nombre))
          .join(' y ')
      : 'leche sin lactosa';
    return `Revisé lo que hay ahora: tenemos ${textoLeches}. Te recomiendo el Capuccino o el Mocaccino con leche sin lactosa. El pedido lo hacemos por botones.`;
  },

  faqCalientes: (calientes: { nombre: string; disponible: boolean }[]): string => {
    const disponibles = calientes.filter((p) => p.disponible).map((p) => p.nombre);
    const nombres = disponibles.length > 0 ? disponibles.join(', ') : 'Mocaccino, Capuccino y Café americano';
    return `Disponibles ahora: ${nombres}. ¿Te gustan más dulces o más fuertes? Con eso te recomiendo una. El pedido lo hacemos por botones.`;
  },

  faqPostres: (
    postres: { nombre: string; disponible: boolean }[],
    sugerencia?: string,
  ): string => {
    const disp = postres.filter((p) => p.disponible).map((p) => p.nombre);
    const agot = postres.filter((p) => !p.disponible).map((p) => p.nombre);
    const textoDisp = disp.length > 0 ? `Hoy hay ${disp.join(', ')}.` : 'Hoy tenemos waffles y dulces recién horneados.';
    const textoAgot = agot.length > 0
      ? ` ${agot.join(', ')} se acabaron; te sugiero ${sugerencia || 'nuestro Nutewaffle'}.`
      : '';
    return `${textoDisp}${textoAgot} El pedido lo hacemos por botones.`;
  },

  faqUbicacion: (datos?: DatosHorarioLocal | null): string => {
    const direccion = datos?.direccion?.trim() || 'Campoy, San Juan de Lurigancho, Lima';
    const ref = datos?.referencia?.trim() ? ` ${datos.referencia.trim()}.` : '';
    const mapa = datos?.enlaceMapa?.trim() ? ` Cómo llegar: ${datos.enlaceMapa.trim()}` : '';
    const tel = datos?.telefono?.trim() ? ` Si prefieres llamar: ${datos.telefono.trim()}.` : '';
    return `Estamos en ${direccion}.${ref}${mapa}${tel}`;
  },

  faqHorario: (datos?: DatosHorarioLocal | null): string => {
    const estado = datos?.abierta && datos.cierra
      ? `abierto hasta las ${datos.cierra}`
      : datos?.abre
        ? `cerrado · abre hoy a las ${datos.abre}`
        : 'cerrado por hoy';
    return `Nuestro horario: ${datos?.textoEstado || 'Lunes a Domingo'}. Hoy: ${estado}. El pedido lo hacemos por botones.`;
  },

  faqPagos: (mediosPago: Record<string, any>): string => {
    const nombres = Object.keys(mediosPago).map((k) => {
      const c = mediosPago[k];
      return c?.nombre || k.toUpperCase();
    });
    const lista = nombres.length > 0 ? nombres.join(', ') : 'Yape, Plin, efectivo, tarjeta y transferencia bancaria';
    return `Aceptamos los siguientes medios de pago: ${lista}. En pedidos por WhatsApp, coordinamos el pago por aquí y una persona del equipo lo valida.`;
  },

  // Sin `pedido_minimo` configurado no se menciona ningún mínimo.
  faqDelivery: (minimo?: number | null, envioGratis?: number | null): string => {
    const minTexto = minimo && minimo > 0
      ? `El pedido mínimo para delivery es s/ ${minimo.toFixed(2)} en productos (para recoger en el local no hay mínimo). `
      : '';
    const gratisTexto = envioGratis ? `¡El envío es gratis en compras a partir de s/ ${envioGratis.toFixed(2)}! ` : '';
    return `${minTexto}${gratisTexto}La tarifa exacta depende de tu ubicación en nuestras zonas de reparto.`;
  },

  // =========================================================================
  // FLUJO DE PEDIDO POR BOTONES (Ola 2, Agente C - Mockup Chatbot.dc.html)
  // =========================================================================

  pedidoModalidad: (): string => {
    return 'Perfecto. ¿Cómo lo quieres?';
  },

  /** Primera vez que pide: se invita a la carta virtual (puntos y atención más rápida); el chat queda como alternativa. */
  pedirPorWebPrimera: (url: string, puntos: number): string =>
    `Con gusto te tomo el pedido por aquí 😊 Pero si lo haces en nuestra *NUEVA CARTA VIRTUAL* 👉 ${url} 👈 te devolvemos el *${puntos}% de tu compra en puntos* para canjear cualquier día, en delivery o en el local ⭐ Tu pedido se suma solo a tu cuenta y te atendemos más rápido ⚡\n\nEntonces, ¿te gustaría que te espere en línea ☺️ mientras haces tu pedido por la web, para ponernos a trabajar enseguida? 💪`,

  /** Segunda vez: más corto; ofrece también a una persona. */
  pedirPorWebSegunda: (url: string, puntos: number): string =>
    `Te cuento: por la carta virtual 👉 ${url} es más rápido, ves fotos y precios, y ganas el *${puntos}% en puntos* 🎁 ¿Seguro que prefieres pedir por aquí? Si quieres, también te paso con un asesor 💛`,

  pedirPorWebEspero: (): string =>
    '¡Perfecto! 🥰 Te espero por aquí. Cuando termines tu pedido en la web, escríbeme si necesitas algo más 💪',

  pedidoPedirUbicacion: (): string => {
    return '¿Dónde te lo llevamos? 📍 Envíanos tu ubicación actual: toca el clip 📎 > Ubicación > Enviar mi ubicación actual.';
  },

  pedidoUbicacionEscrita: (): string =>
    'Con una dirección escrita no puedo calcular tu envío 📍 Toca el clip 📎 > Ubicación > Enviar mi ubicación actual, o elige recoger en el local.',

  pedidoFueraDeCobertura: (): string => {
    return 'Tu ubicación está fuera de nuestra zona de reparto. Puedes pedir para recoger en el local o enviarnos otra ubicación.';
  },

  /** Ubicación recibida: el envío y, en el mismo mensaje, las categorías. */
  pedidoUbicacionExitosa: (envio: number | null, esGratis: boolean): string => {
    const txtEnvio = esGratis
      ? 'El envío a tu ubicación es gratis.'
      : envio === null
        ? 'El costo del envío lo confirma un asesor.'
        : `El envío a tu ubicación cuesta S/ ${envio.toFixed(2)}.`;
    return `¡Listo, te encontramos! ${txtEnvio} Elige una categoría:`;
  },

  pedidoRecojoConfirmado: (): string => {
    return 'Anotado: Para recoger. Elige una categoría.';
  },

  pedidoCategoriasPrompt: (): string => {
    return 'Elige una categoría:';
  },

  pedidoCategoriaSeleccionada: (catNombre: string): string => {
    return `Estos son nuestros ${catNombre.toLowerCase()}. ¿Cuál te provoca?`;
  },

  carruselFavoritos: (catNombre: string, total?: number): string => {
    const cuantos = total && total > 10 ? ` (los 10 primeros de ${total})` : '';
    return `Los favoritos de nuestros clientes ⭐\nDesliza para ver ${catNombre.toLowerCase()}${cuantos} y toca «Pedir este» en el que te provoque.`;
  },

  carruselMasOpciones: (): string => 'Más opciones para ti 💛\nDesliza y toca «Pedir este» en el que quieras.',

  carruselVerListaCompleta: (): string => '¿Quieres ver todo lo que tenemos en esta categoría?',

  carruselVerMas: (quedan: number): string =>
    `Hay ${quedan} ${quedan === 1 ? 'opción más' : 'opciones más'} en esta categoría. ¿Las vemos?`,

  pedidoProductoAgotado: (nombre: string, alternativas: string[] = []): string => {
    const altTexto = alternativas.length > 0 ? ` Te sugiero ${alternativas.join(' o ')}.` : '';
    return `Por ahora no hay stock de ${nombre}.${altTexto}`;
  },

  pedidoCategoriaVacia: (): string => {
    return 'Por ahora no tenemos productos disponibles en esta categoría. Te invitamos a revisar nuestras otras categorías.';
  },

  pedidoPreguntarTamano: (nombreProd: string): string => {
    return `${nombreProd}. ¿Qué presentación prefieres?`;
  },

  pedidoPreguntarGrupo: (nombreGrupo: string, obligatorio: boolean): string => {
    return obligatorio
      ? `¿${nombreGrupo}? Es obligatorio.`
      : `¿Quieres ${nombreGrupo.toLowerCase()}? Es opcional.`;
  },

  pedidoOpcionObligatoriaFaltante: (nombreGrupo: string): string => {
    return `Por favor elige una opción de ${nombreGrupo} para continuar (es obligatorio).`;
  },

  pedidoPreguntarSabor: (): string => {
    return '¿Qué sabor prefieres?';
  },

  /** Repregunta del sabor cuando las unidades pedidas superan lo que queda de ese sabor (misma lista). */
  pedidoSoloQuedanSabor: (quedan: number, saborNombre: string): string => {
    return `Solo quedan ${quedan} de ${saborNombre} 😅 Elige otro sabor:`;
  },

  /** El sabor se agotó después de armar el carrito (lo rechazó el servidor): vuelve a elegir sabor. */
  pedidoSaborAgotado: (saborNombre: string): string => {
    return `Ya no quedan ${saborNombre}… ¿elegimos otro?`;
  },

  pedidoPreguntarNotas: (nombreProd: string): string => {
    return `¿Tienes alguna indicación especial para ${nombreProd}? Si no tienes notas, presiona Continuar.`;
  },

  /** Un solo mensaje para varios grupos opcionales (leche, endulzante…). */
  pedidoPersonalizar: (producto: string, grupos: string[]): string =>
    `¿Quieres personalizar tu ${producto}? Puedes elegir ${grupos.map((g) => g.toLowerCase()).join(', ')} (todo es opcional).`,

  pedidoPreguntarCantidad: (nombreProd: string, avisoStock?: string | null): string => {
    return `${avisoStock ? `${avisoStock}\n` : ''}¿Cuántas unidades deseas de ${nombreProd}? Elige una opción o escribe el número:`;
  },

  pedidoProductoAgregado: (nombreProd: string, subtotalLinea: number, cantidad = 0, avisoStock?: string | null): string => {
    // La cantidad no se pregunta (se asume 1): se dice cuántas van y cómo corregirlo
    const cuantas = cantidad > 0 ? `${cantidad} ` : '';
    const corregir = cantidad === 1 ? ' Si quieres otra cantidad, escribe «mejor que sean 3».' : '';
    return `${avisoStock ? `${avisoStock}\n` : ''}Agregué ${cuantas}${nombreProd} (S/ ${subtotalLinea.toFixed(2)}) a tu pedido.${corregir} ¿Quieres algo más?`;
  },

  pedidoVerCarrito: (itemsTexto: string, subtotal: number): string => {
    return `🛒 *Tu pedido actual:*\n${itemsTexto}\n\n*Subtotal:* S/ ${subtotal.toFixed(2)}`;
  },

  pedidoProductoEliminado: (nombreProd: string): string => {
    return `Eliminé ${nombreProd} de tu pedido.`;
  },

  pedidoCarritoVacio: (): string => {
    return 'Tu carrito está vacío. Elige una categoría para empezar a agregar productos:';
  },

  pedidoMinimoNoAlcanzado: (minimo: number, faltante: number): string => {
    return `El pedido mínimo para delivery es S/ ${minimo.toFixed(2)} en productos. Te faltan S/ ${faltante.toFixed(2)}; agrega algo más.`;
  },

  /** Mismo mensaje de siempre: se agrega la línea de puntos (solo acumulan, con el celular de quien escribe). */
  pedidoConfirmarNombre: (nombrePerfil: string, puntos: { celular: string | null; saldo: number | null }): string => {
    const donde = puntos.celular ? `tu número ${puntos.celular}` : 'tu número de WhatsApp';
    const saldo = puntos.saldo !== null ? `\nTu saldo: ${Number(puntos.saldo).toFixed(2)} puntos.` : '';
    return (
      `¿Confirmas que tu nombre es ${nombrePerfil}? 👤\n\n` +
      `⭐ Con este pedido sumas puntos en ${donde}. Aquí solo se acumulan; los canjeas en nuestra carta virtual.` +
      saldo
    );
  },

  pedidoIngresarNombre: (): string => {
    return 'Por favor escribe tu nombre completo para el pedido:';
  },

  pedidoIngresarTelefono: (): string => {
    return 'Por favor escribe tu número de celular de 9 dígitos para coordinar tu pedido y la entrega:';
  },

  pedidoConfirmarTelefono: (tel: string): string => {
    return `¿Usamos este número para coordinar tu pedido y la entrega: ${tel}?`;
  },

  pedidoPedirNombreEnvase: (producto: string, indice: number, total: number): string => {
    if (total === 1) return `¿A nombre de quién va tu ${producto}? Va escrito en la etiqueta del envase.`;
    const base = `Tu ${producto}: escribe el nombre para el envase ${indice} de ${total}.`;
    return indice === 1 ? `${base} Puedes escribir los ${total} nombres juntos, separados por coma (Ana, Luis).` : base;
  },

  pedidoConfirmarNombresEnvases: (producto: string, nombres: string[]): string => {
    const lista = nombres.map((n, i) => `${i + 1}. ${n}`).join('\n');
    return `Estos son los nombres de tus ${nombres.length} envases de ${producto}:\n${lista}\n\n¿Está correcto?`;
  },

  pedidoTelefonoInvalido: (): string => {
    return 'El número ingresado no es válido. Debe tener 9 dígitos y empezar con 9 (ejemplo: 987654321). Por favor escríbelo nuevamente:';
  },

  pedidoMedioPago: (): string => {
    return '¿Cómo pagarás?';
  },

  pedidoMontoEfectivo: (): string => {
    return '¿Con cuánto pagas? Escribe el monto o selecciona una opción.\nTe preparamos el vuelto 💵';
  },

  pedidoPagaConSinMonto: (total: number): string => {
    return `Necesito el monto con el que pagarás para preparar tu vuelto. Escribe un número (por ejemplo ${Math.ceil(total / 10) * 10}) o toca «Exacto» si pagas justo S/ ${total.toFixed(2)}.`;
  },

  pedidoPagaConMenorQueTotal:(total: number): string => {
    return `El monto debe ser al menos de S/ ${total.toFixed(2)}. ¿Con cuánto pagarás?`;
  },

  pedidoComprobanteTipo: (): string => {
    return '¿Cómo quieres tu comprobante?\n\nEl comprobante simple es el ticket de tu pedido, sin datos tuyos. La boleta y la factura se emiten a SUNAT.';
  },

  pedidoComprobanteDniInvalido: (): string => {
    return 'El DNI debe tener exactamente 8 dígitos. Escríbelo de nuevo o escribe "omitir":';
  },

  pedidoComprobanteDniObligatorio: (): string => {
    return 'Una boleta de más de S/ 700 exige DNI (8 dígitos). Escríbelo, por favor:';
  },

  pedidoComprobanteRucInvalido: (): string => {
    return 'El RUC debe tener 11 dígitos y empezar con 10, 15, 17 o 20. Escríbelo de nuevo:';
  },

  pedidoComprobanteRazonVacia: (): string => {
    return 'Necesito la razón social para la factura. Escríbela, por favor:';
  },

  pedidoComprobanteDni: (): string => {
    return 'Para tu boleta con documento, escribe tu número de DNI (8 dígitos), solo para tu comprobante, o escribe "omitir":';
  },

  pedidoComprobanteRuc: (): string => {
    return 'Por favor escribe el RUC de tu empresa (11 dígitos):';
  },

  pedidoComprobanteRucGuardado: (rucMasc: string, razon: string | null): string => {
    return `Tengo guardado el RUC ${rucMasc}${razon ? ` (${razon})` : ''} de tu cuenta. Escribe SI para usarlo o escribe otro RUC (11 dígitos):`;
  },

  pedidoComprobanteRazon: (): string => {
    return 'Por favor escribe la Razón Social de tu empresa:';
  },

  cuentaCreada: (nombre: string): string =>
    `¡Listo, ${nombre}! Tu cuenta quedó creada con este número. Para entrar en caprichos.pe define tu contraseña con “¿Olvidaste tu contraseña?”; te llegará un código por aquí.`,
  cuentaNoCreada: (): string =>
    `No pude crear tu cuenta ahora, pero tu pedido sigue en marcha. Puedes crearla después en la carta con este mismo número. 😊`,
  puntosMiSaldo: (primerNombre: string, saldo: number, porcentaje: number): string =>
    `⭐ ${primerNombre}, tienes ${saldo.toFixed(2)} puntos.\nGanas ${porcentaje} % de lo que pagas en productos sin promoción.`,
  puntosSinCuenta: (urlCarta: string): string =>
    `No encontré una cuenta con este número de WhatsApp.\nCrea la tuya con tu celular en ${urlCarta}, usando este mismo número, y empieza a sumar puntos.`,
  puntosNoDisponible: (): string => `Ahora no puedo consultar tus puntos. Inténtalo en unos minutos.`,

  /** Línea de descuento del resumen: «Descuento <promo> −S/ x», con el nombre de la promoción en pocas palabras. */
  lineaDescuentoBot: (nombre: string | null, monto: number): string => {
    const corto = (nombre || 'promoción').trim().slice(0, 30);
    return `Descuento ${corto} −S/ ${monto.toFixed(2)}`;
  },

  /** Línea de envío gratis por promoción: «🛵 Envío gratis por «<promo>»». La plantilla es configurable ({promo}). */
  lineaEnvioGratisBot: (nombre: string, plantilla?: string): string =>
    (plantilla?.trim() || TEXTO_ENVIO_GRATIS_DEFECTO).replace(/\{promo\}/g, nombre.trim().slice(0, 40)),

  lineaFaltaEnvioGratisBot: (falta: number): string => `Te faltan S/ ${falta.toFixed(2)} para envío gratis 🛵`,

  pedidoPropinaPregunta: (tope: number): string =>
    `*Propina opcional para el equipo*\n` +
    `Si quieres dejar una propina, va aparte de tu pedido: no es parte de la venta ni del comprobante. ` +
    `Máximo S/ ${tope.toFixed(2)}.`,

  pedidoPropinaMonto: (tope: number): string =>
    `¿Cuánto quieres dejar de propina? Escribe el monto en soles (por ejemplo 5 o 2.50), máximo S/ ${tope.toFixed(2)}. ` +
    `Escribe 0 si no quieres dejar propina.`,

  pedidoPropinaInvalida: (tope: number): string =>
    `Escribe un monto en soles entre 0 y S/ ${tope.toFixed(2)}, con hasta 2 decimales.`,

  pedidoResumenFinal: (params: {
    lineasTexto: string;
    /** Una línea corta: «Descuento <promo> −S/ x» (solo si la promoción con casilla BOT aplica) */
    descuentoTexto?: string;
    envioTexto: string;
    /** Línea completa de envío cuando una promoción de envío gratis aplica (reemplaza «Envío: …») */
    envioLinea?: string;
    /** «Te faltan S/ x para envío gratis» (solo si una promoción vigente por WhatsApp pide una compra mínima) */
    faltaEnvioTexto?: string;
    total: number;
    /** Propina (aparte de la venta): se muestra como línea antes del total a pagar */
    propina?: number;
    modalidad: string;
    direccionTexto?: string;
    pagoTexto: string;
    tiempoMin: number;
    tiempoMax: number;
    avisoDemanda?: string;
    /** Pedido programado: reemplaza la línea de tiempo estimado por «Programado para…». */
    programadoTexto?: string;
    /** «Ana · cel. 987654321»: a nombre de quién sale y, en delivery, el celular de contacto. */
    clienteTexto?: string;
    /** Solo si pidió boleta o factura (el ticket simple es lo normal y no se menciona). */
    comprobanteTexto?: string;
  }): string => {
    const {
      lineasTexto,
      descuentoTexto,
      envioTexto,
      envioLinea,
      faltaEnvioTexto,
      total,
      propina,
      modalidad,
      direccionTexto,
      pagoTexto,
      tiempoMin,
      tiempoMax,
      avisoDemanda,
      programadoTexto,
      clienteTexto,
      comprobanteTexto,
    } = params;

    const descBloque = descuentoTexto ? `\n${descuentoTexto}` : '';
    const dirBloque = direccionTexto ? `\n${direccionTexto}` : '';
    const demandaBloque = avisoDemanda ? `\n\n${avisoDemanda}` : '';

    return (
      `Este es tu resumen:\n` +
      `${lineasTexto}${descBloque}\n` +
      `${envioLinea ?? `Envío: ${envioTexto}`}\n` +
      (faltaEnvioTexto ? `${faltaEnvioTexto}\n` : '') +
      (propina && propina > 0 ? `Propina: S/ ${propina.toFixed(2)}\n` : '') +
      `*Total: S/ ${total.toFixed(2)}*\n\n` +
      `Modalidad: ${modalidad}${dirBloque}\n` +
      (clienteTexto ? `A nombre de: ${clienteTexto}\n` : '') +
      `Pago: ${pagoTexto}${comprobanteTexto ? ` · ${comprobanteTexto}` : ''}\n` +
      (programadoTexto ? `${programadoTexto}\n\n` : `Tiempo estimado: ${tiempoMin} a ${tiempoMax} minutos${demandaBloque}\n\n`) +
      `¿Confirmo tu pedido?`
    );
  },

  pedidoConfirmadoExito: (params: {
    codigo: string;
    tiempoMin: number;
    tiempoMax: number;
    esPagoDigital: boolean;
    datosPago?: string;
    /** Pago dividido: una captura por medio digital, con su monto */
    capturas?: Array<{ medio: string; monto: number }>;
  }): string => {
    const { codigo, tiempoMin, tiempoMax, esPagoDigital, datosPago, capturas } = params;
    // Todo pedido del bot suma al celular de quien escribe (no se promete una cantidad: depende del cobro)
    const puntosBloque = '\n\n⭐ Sumaste puntos en este pedido; los usas en la carta virtual.';
    const datosBloque = `${puntosBloque}${datosPago ? `\n\n${datosPago}` : ''}`;

    if (esPagoDigital && capturas && capturas.length >= 1) {
      const nombre = (m: string) => ({ YAPE: 'Yape', PLIN: 'Plin', TRANSFERENCIA: 'Transferencia' } as Record<string, string>)[m] ?? m;
      const lista = capturas.map((c) => `• ${nombre(c.medio)}: S/ ${c.monto.toFixed(2)}`).join('\n');
      return (
        `Listo. Tu pedido ${codigo} ya está en cocina 👩‍🍳. Te llega de ${tiempoMin} a ${tiempoMax} minutos.\n` +
        `Cuando puedas, mándanos una captura por cada medio digital, indicando de cuál es (opcional):\n${lista}\n` +
        `Una persona del equipo las revisa y te avisa por este chat.` +
        datosBloque
      );
    }

    if (esPagoDigital) {
      return (
        `Listo. Tu pedido ${codigo} ya está en cocina 👩‍🍳. Te llega de ${tiempoMin} a ${tiempoMax} minutos.\n` +
        `Mándanos la captura de tu Yape, Plin o transferencia cuando puedas (opcional). Una persona del equipo la revisa y te avisa por este chat.` +
        datosBloque
      );
    }

    return (
      `Listo. Tu pedido ${codigo} ya está en cocina 👩‍🍳. Te llega de ${tiempoMin} a ${tiempoMax} minutos. ` +
      `Una persona del equipo te escribe por este chat para coordinar el pago.${datosBloque}`
    );
  },

  pedidoConfirmarCancelar: (): string => {
    return '¿Estás seguro de que deseas cancelar tu pedido actual? Se descartarán los productos de tu carrito.';
  },

  pedidoCancelado: (): string => {
    return 'Tu pedido fue cancelado y el carrito fue descartado. ¿En qué te puedo ayudar hoy?';
  },

  pedidoExpiradoInactividad: (): string => {
    return 'Tu pedido anterior expiró por inactividad (más de 30 minutos sin respuesta). Tu carrito fue descartado. ¿En qué te puedo ayudar hoy?';
  },

  pedidoLimiteDiarioAlcanzado: (): string => {
    return 'Has alcanzado el límite de 10 pedidos diarios por WhatsApp. Un asesor te atenderá personalmente.';
  },
};

/**
 * Textos cortos del bot con el menú (decisión del dueño: mensajes breves y pocos).
 * Sin promociones, descuentos, cupones ni puntos. La carta virtual se menciona en el saludo y al confirmar un pedido.
 */
export const TEXTOS_SOLO_MENUS = {
  /** Respuestas fijas cortas (sin IA, decisión del dueño 22/11). */
  comprobante: (): string => 'Sí, emitimos boleta o factura. Si quieres factura, pásanos tu RUC al pagar 💛',
  vuelto: (): string => '¿Con cuánto pagas? Llevamos tu vuelto 💵',
  efectivoDelivery: (): string => 'Sí, puedes pagar en efectivo al repartidor 💵',

  /** Línea breve del saludo que invita a la carta virtual. */
  lineaCartaSaludo: (url: string): string => `💛 Mira nuestra carta virtual con fotos y precios: ${url} ✨`,

  /** Línea breve al confirmar un pedido: seguimiento y carta. */
  lineaCartaConfirmacion: (url: string): string => `Sigue tu pedido y mira la carta en: ${url}`,

  reservaPorPersona: (telefono?: string | null): string => {
    const tel = String(telefono || '').trim();
    return tel
      ? `Para reservar una mesa, llámanos al ${tel} o habla con una persona de nuestro equipo.`
      : 'Para reservar una mesa, habla con una persona de nuestro equipo.';
  },

  cartaDestacados: (url: string): string => `Nuestros favoritos 💛 Toca «Pedir este» para pedirlo. Carta completa: ${url}`,

  cartaSinProductos: (url: string): string => `Nuestra carta está en actualización: ${url}`,

  estadoPedido: (codigo: string, estado: string, pagoEstado: string | null | undefined): string =>
    `Tu pedido *${codigo}* está en estado: *${estado}*${pagoEstado ? ` (Pago: *${pagoEstado}*)` : ''}.`,

  variosPedidosEnCurso: (): string => 'Tienes varios pedidos en curso. ¿De cuál quieres saber?',

  pedirCodigoSinLlave: (): string =>
    'No reconozco tu número en WhatsApp. Abre tu pedido en la carta y toca «Recibir mi pedido por WhatsApp», o escríbenos desde el celular con el que lo hiciste.',

  sinPedidoActivo: (url: string): string => `No tienes un pedido activo con este número. Carta: ${url}`,

  ubicacionRecibida: (codigo: string): string =>
    `Recibí tu ubicación 📍 y ya se la pasé al equipo para tu pedido *${codigo}*.`,

  tiempoEstimado: (min?: number | null, max?: number | null, estado?: string | null): string => {
    if (!min && !max) return '';
    if (['ENTREGADO', 'ANULADO', 'CANCELADO'].includes(String(estado || '').toUpperCase())) return '';
    const rango = min && max && min !== max ? `${min} a ${max}` : `${max || min}`;
    return `\nTiempo estimado: *${rango} min*.`;
  },

  /** Pedido especial (torta personalizada, encargo, evento, fotos): pase directo a una persona. */
  pedidoEspecial: (abierta: boolean, abre?: string | null): string =>
    abierta
      ? '¡Qué lindo antojo! 🎂💛 Eso lo coordina una persona del equipo con todo el cariño. Ya le avisé y te escribe en un momento 🥰'
      : `¡Qué lindo antojo! 🎂💛 Eso lo coordina una persona del equipo. Lo vemos apenas abramos a las ${abre || '12:00'} 🥰`,

  /** Aceptó el asesor tras la oferta. */
  asesorAvisado: (abierta: boolean, abre?: string | null): string =>
    abierta
      ? 'Listo 💛 Ya avisé a una persona del equipo; te escribe en un momento por aquí 🥰'
      : `Listo 💛 Lo vemos apenas abramos a las ${abre || '12:00'} y te escribimos por aquí 🥰`,

  /** Oferta de atención personalizada (petición fuera del flujo). */
  ofertaPersonalizada: (): string =>
    '¡Qué buena consulta! 💛 ¿Quieres una atención más personalizada para esto? Te puedo pasar con un asesor del equipo.',

  /** Oferta de asesor tras dos «no entendí» seguidos. */
  ofertaPersona: (): string => '¿Quieres que te atienda una persona? 💛',

  /** Acuse en medio de un paso del pedido: no repite la pregunta. */

  /** Sin dato confirmado: la IA no inventa. */
  sinDatoAsesor: (): string =>
    'Ay, de eso no tengo el dato confirmado y no quiero inventarte nada 🙈💛 ¿Quieres que te pase con un asesor del equipo para que te ayude?',

  /** Carta por categoría pedida («bebidas frías»). */
  categoriaPedida: (nombre: string, lineas: string[], url: string, saludo: boolean): string =>
    `${saludo ? '¡Hola! 💛 ' : ''}Estas son nuestras ${nombre.toLowerCase()}:\n${lineas.join('\n')}\n\nMira la carta completa con fotos 👉 ${url} ✨`,


  /** Hola repetido sin otra cosa en medio: se muestra el menú, no otro saludo. */
  holaDeNuevo: (nombre: string, lineaPedido: string): string =>
    `¡Hola de nuevo${nombre}! 😊${lineaPedido}\nAquí sigo por si necesitas algo más.`,

  /** Pregunta de precio o disponibilidad de un producto concreto. */
  precioProducto: (p: { nombre: string; precio: number; disponible: boolean; agotadoHasta?: string | null; tamanos?: { nombre: string; precio: number }[] }): string => {
    if (p.disponible === false) return `*${p.nombre}* está agotado${p.agotadoHasta ? ` hasta las ${p.agotadoHasta}` : ' por ahora'} 🙈`;
    const tam = (p.tamanos || []).filter((t) => t && t.nombre);
    if (tam.length > 1) return `*${p.nombre}*:\n${tam.map((t) => `• ${t.nombre} S/ ${Number(t.precio).toFixed(2)}`).join('\n')}`;
    return `*${p.nombre}*: S/ ${Number(p.precio).toFixed(2)}`;
  },

  /** Varios productos que encajan con lo preguntado (o una categoría). */
  listaProductos: (titulo: string, lineas: string[]): string => `${titulo}\n${lineas.join('\n')}`,

  /** Cuando se pregunta si estamos atendiendo / abiertos. */
  estamosAtendiendo: (d?: { abierta?: boolean; abre?: string | null; cierra?: string | null; textoEstado?: string | null; pausaAltaDemanda?: boolean; motivoPausa?: string | null } | null): string => {
    if (d?.pausaAltaDemanda) return `Por ahora no estamos recibiendo pedidos (${d.motivoPausa || 'alta demanda'}) 🙈 Te avisamos en cuanto volvamos.`;
    if (d?.abierta === false) return `Ahora estamos cerrados ☕ Abrimos hoy a las ${d.abre || 'la hora de apertura'}${d.cierra ? ` y atendemos hasta las ${d.cierra}` : ''}.`;
    return `¡Sí, estamos atendiendo! ✅${d?.cierra ? ` Hasta las ${d.cierra}.` : ''} Escribe *pedir* para hacer tu pedido.`;
  },

  /** Solo el horario. */
  soloHorario: (d?: { abierta?: boolean; abre?: string | null; cierra?: string | null; textoEstado?: string | null; pausaAltaDemanda?: boolean; motivoPausa?: string | null } | null): string => {
    const base = d?.textoEstado ? ` Horario: ${d.textoEstado}.` : '';
    if (d?.pausaAltaDemanda) return `Por ahora no estamos recibiendo pedidos (${d.motivoPausa || 'alta demanda'}) 🙈${base}`;
    if (d?.abierta === false) return `Ahora estamos cerrados ☕ Abrimos hoy a las ${d.abre || 'la hora de apertura'}.${base}`;
    return `Estamos abiertos ✅${d?.cierra ? ` Hoy atendemos hasta las ${d.cierra}.` : ''}${base}`;
  },

  /** Solo la ubicación. */
  soloUbicacion: (d?: { direccion?: string | null; referencia?: string | null; enlaceMapa?: string | null; telefono?: string | null } | null): string => {
    const ref = d?.referencia?.trim() ? ` ${d.referencia.trim()}.` : '';
    const mapa = d?.enlaceMapa?.trim() ? `\nCómo llegar 📍 ${d.enlaceMapa.trim()}` : '';
    return `Estamos en ${d?.direccion?.trim() || 'Campoy, San Juan de Lurigancho'}.${ref}${mapa}`;
  },

  /** Delivery: sí hacemos, con condiciones y el estado del local. */
  deliveryRespuesta: (minimo: number | null | undefined, gratis: number | null | undefined, d?: { abierta?: boolean; abre?: string | null } | null, preguntaCosto = false): string => {
    const cerrado = d?.abierta === false ? `Ahora estamos cerrados (abrimos a las ${d.abre || 'la hora de apertura'}). ` : '';
    const min = minimo && minimo > 0 ? `Pedido mínimo S/ ${minimo.toFixed(2)}. ` : '';
    const gr = gratis ? `Envío gratis desde S/ ${gratis.toFixed(2)}. ` : '';
    const cierre = d?.abierta === false ? '' : ' Escribe *pedir* para empezar.';
    if (preguntaCosto) return `${cerrado}El costo del envío depende de tu zona 🛵 Al pedir, envía tu ubicación 📍 y te lo mostramos antes de pagar. ${gr}${min}`.trim() + cierre;
    return `${cerrado}Sí, hacemos delivery 🛵 ${min}${gr}El costo depende de tu zona: al pedir, envía tu ubicación 📍 y te lo mostramos.${cierre}`;
  },

  /** Pago por un medio concreto o la lista de medios activos. */
  pagoMedio: (preguntado: string | null, acepta: boolean, nombre: string | null, activos: string[]): string => {
    const lista = activos.length ? activos.join(', ') : 'Yape, Plin y efectivo';
    if (!preguntado) return `Aceptamos: ${lista}.`;
    if (acepta) return `Sí, aceptamos ${nombre} ✅ Medios disponibles: ${lista}.`;
    return `${preguntado.charAt(0).toUpperCase()}${preguntado.slice(1)} no está disponible 🙈 Aceptamos: ${lista}.`;
  },

  insultoCalma: (): string => 'Lamento que te sientas así 💛 ¿Quieres que te atienda una persona del equipo?',
  insultoDerivado: (): string => 'Entiendo 💛 Ya avisé a una persona del equipo para que te ayude.',

  reservaAvisada: (abierta: boolean, abre?: string | null): string =>
    abierta
      ? 'Anoté tu reserva 💛 Una persona del equipo te la confirma por aquí en un momento 🥰'
      : `Anoté tu reserva 💛 Te la confirmamos apenas abramos a las ${abre || '12:00'} 🥰`,

  reservaCambio: (abierta: boolean, abre?: string | null): string =>
    abierta
      ? 'Listo 💛 Ya avisé a una persona del equipo para cambiar o cancelar tu reserva; te escribe por aquí.'
      : `Listo 💛 Lo vemos apenas abramos a las ${abre || '12:00'} y te escribimos por aquí.`,

  smalltalk: (): string => '¡Muy bien, gracias por preguntar! 😊 ¿En qué te ayudo hoy?',

  acuse: (): string => '¡Con mucho gusto! 🥰 Aquí estoy si necesitas algo más 💛',

  derivadoPorNoEntender: (): string =>
    'Ay, no logré entenderte 🙈 Ya avisé a una persona del equipo para que te ayude con mucho cariño. ¡Te responde en breve! 💛✨',

  menuNoEntiendo: (textoPersonalizado?: string | null): string =>
    textoPersonalizado?.trim() || 'Ay, no te entendí bien 🙈 Elige una opción del menú, por favor 💛',

  /** Línea que invita a la carta virtual cuando el bot no entiende (URL completa, sin acortadores). */
  lineaCartaNoEntiendo: (url: string): string =>
    `\nTambién puedes mirar nuestra carta virtual con fotos, precios y más promociones 👉 ${url} ✨`,
};

export * from './textos-reserva';
export * from './flujos/pago/textos-pago';
export * from './textos-ia';
export * from './flujos/cambios/textos-cambios';


