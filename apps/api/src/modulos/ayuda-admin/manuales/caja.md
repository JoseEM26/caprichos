---
modulo: caja
titulo: Pedidos y caja
ruta: /admin/caja
permiso: caja/ver
roles: [ADMIN, CAJERO, SUPERVISOR]
relacionados: [cierre, cocina, comprobantes, repartos, plano, mensajes, propinas, informes, apertura]
sugerencias:
  - Como abro la caja al iniciar mi turno
  - Como cobro un pedido y registro el vuelto
  - Por que un pedido con pago digital no aparece en cocina
  - Como anulo un pedido que el cliente cancelo
  - Como doy una cortesia a un cliente
  - Como cambio la ubicacion de un pedido de delivery
  - Por que no puedo marcar un pedido como listo o entregado
  - El repartidor pidio cambiar la forma de pago, como lo valido
---
# Pedidos y caja

## Para que sirve
Modulo central para la recepcion, seguimiento y cobro de pedidos en salon, para llevar y a domicilio. Conecta la preparacion en [[cocina]], la atencion de comprobantes en [[mensajes]], la entrega por [[repartos]], la emision de [[comprobantes]] y el balance final en [[cierre]].

## Como se hace: Leer la barra Resumen y sus montos
1. La barra Resumen muestra los contadores del dia (pedidos, activos, entregados, anulados, por cobrar) y tres montos: Ventas (pedidos no anulados ni rechazados, con el total neto: ya descontados puntos y cupones; la propina va aparte), Cobrado (los ya pagados) y Por cobrar (los vivos aun sin pagar). Ventas = Cobrado + Por cobrar.
2. Por cobrar coincide con el contador "N por cobrar" y con el "Por cobrar" de cada tarjeta de cuenta y del cobro.
3. Cuando usas un filtro (un contador, estado, canal, modalidad, medio de pago, busqueda o pastilla), los montos suman solo lo que ves y aparece "Filtrado: N pedidos"; al lado, "Dia: S/ X" deja a la vista la cifra del dia completo. Al pulsar "7 por cobrar" ves la suma de esos 7.
4. La barra se actualiza sola cuando entra un pedido, un cobro, una anulacion o un cambio de estado (puede tardar un segundo).

## Como se hace: Ver los pedidos como Lista
1. En Pedidos y caja, arriba a la derecha de la cabecera (junto a Nuevo pedido) esta el interruptor de vistas Tarjetas | Tabla | Lista; en el celular se ve solo con iconos. Elige Lista: tu eleccion queda guardada para tu usuario.
2. La Lista muestra una fila por pedido: codigo y tipo, cuanto tiempo lleva (se pone en rojo desde los 50 minutos), quien lo registro, el estado, el total con su pago y el nombre del cliente. La franja de color de la izquierda indica si es delivery, para llevar o mesa.
3. La Lista no tiene pestanas por tipo de servicio ni un Ordenar por propio: usa el mismo orden por tiempo que Tarjetas y Tabla (por defecto, los mas recientes arriba; se cambia en Filtros > Orden por tiempo y queda un chip para quitarlo).
4. Cada fila trae sus botones: imprimir, Estado (listo, enviar), Pago (confirmar pago o cobrar) y Finalizar (entregar). Solo salen los que tu usuario puede usar. El menu de tres puntos abre Ver detalle de la venta o el pedido completo. En un delivery sin repartidor aparece Elige un repartidor, que te lleva a Repartos.
   - Finalizar (ENTREGAR) entrega el pedido de una vez, sin pedir confirmacion: queda Entregado con su hora. Si ya estaba pagado sale de la lista de activos; si no (por ejemplo una mesa que aun no se cobra), queda Entregado · por cobrar, sigue visible y su boton es Cobrar. En mesa es un solo paso: no hay que marcar antes que lo llevaste. En el detalle, Entregar al cliente y cerrar hace lo mismo. Si una cuenta (pedido original con sus extras) tiene 2 o mas pedidos Listos, aparece ENTREGAR TODO: entrega de una vez esos Listos, cada uno con su hora y con las mismas reglas; los que no se pudieron (por ejemplo, sin cobrar) quedan como aviso con el motivo y no frenan a los demas.
   - Preparacion y listo sin clics extra: al confirmar el pago (CONFIRMAR PAGO o CONFIRMAR PEDIDO) el pedido pasa solo a En preparacion, sin Pasar a preparar; un pedido de mesa tambien nace en preparacion. Un pago en linea aprobado tambien pasa solo a En preparacion. Solo un pedido que quedo en cola sin pasar (si el paso automatico fallo) muestra PREPARAR. Cuando Cocina despeja todas sus areas, el pedido pasa solo a Listo; el boton LISTO queda como respaldo.
   - Aviso de listo al cliente: el pedido pasa a Listo aunque el pago siga pendiente, pero el aviso por WhatsApp no sale hasta que el pago este confirmado (pagado o coordinado). Si el pago se confirma despues, el aviso sale en ese momento, una sola vez. Mesa no recibe aviso de WhatsApp de todos modos.
5. Arriba hay una sola linea delgada con la busqueda y el boton Filtros (con un numero cuando hay filtros activos y un enlace Limpiar). Dentro de Filtros estan, por secciones, las pastillas de estado con sus contadores, Todo el dia o un rango, canal, modalidad, medio de pago, cobro, No entregados, el orden por tiempo y los chips de los filtros activos. Son los mismos filtros de Tarjetas, Tabla y Lista, y se conservan al cambiar de vista. Los contadores de Resumen filtran igual, y la barra Resumen suma esos mismos pedidos.
6. Al pie de la lista hay una sola linea: Mostrando 1-25 de N, Filas por pagina y las flechas. Si el servidor tiene mas pedidos de los cargados, la misma linea dice Cargando... 200/253 (sola, en unos segundos) o, si se corto la carga, un enlace Cargar mas.

## Como se hace: Abrir la caja del turno
1. En la barra superior, pulsar el boton Abrir caja.
2. En el campo Monto inicial en soles ya aparece el monto oficial que configura el administrador (Configuracion > Parametros del sistema > Caja > Monto inicial de la caja). Si es el correcto, no se toca.
3. Si hay que abrir con otro monto, se escribe el nuevo monto: no se pide ningun codigo y la auditoria marca que fue distinto del oficial.
4. Pulsar el boton Abrir caja ahora. El estado de la barra superior cambiara a Caja abierta.
Despues: [[caja]]

## Como se hace: Regla de caja abierta
1. Los pedidos entran siempre, por la carta, WhatsApp o el mozo. Aceptar un pedido y mandarlo a cocina no necesitan la caja abierta.
2. Cobrar un pedido y aprobar un pago (Aprobar el pago en Mensajes, confirmar el pago en Pedidos y Marcar coordinado) solo se pueden con la caja de hoy abierta. Con la caja cerrada, el sistema muestra "La caja está cerrada. Abre caja para cobrar y aprobar pagos.".
3. Mientras la caja este cerrada, una franja roja arriba de Pedidos y caja, Caja y cierres y Mensajes lo recuerda, con el boton Abrir caja (lleva a Caja y cierres). Los pedidos sin cobrar muestran la etiqueta Caja cerrada; el estado del pedido no cambia.
4. Cada dia, si el local ya abrio hace 15 minutos y la caja no se ha abierto, la campana avisa "Caja sin abrir" una sola vez para Caja. Los dias cerrados o feriados no avisan. Los minutos se cambian con el parametro caja_aviso_apertura_min.
5. Al cerrar la caja no puede quedar ningun pedido sin terminar: todos deben estar Entregados o Anulados, aunque ya esten pagados (un delivery Listo o En camino bloquea el cierre con PEDIDOS_SIN_TERMINAR). Solo el Administrador puede cerrar con un motivo escrito; ver [[cierre]].

## Como se hace: mover un voucher al pedido correcto
1. Si el comprobante de un cliente quedó ligado a otro de sus pedidos (la regla automática toma el pedido pendiente más reciente), abre el pedido en Confirmar pago o el chat en Mensajes.
2. En la foto del comprobante, pulsa "Reasignar a otro pedido". Solo aparecen los pedidos del mismo cliente que esperan pago digital.
3. Elige el pedido y pulsa "Mover voucher". Confirma con "Sí, mover voucher". Verás de qué pedido a cuál pasa.
4. Solo se mueve la foto: el pago se aprueba aparte. Un voucher que ya aprobó un pago no se puede mover.

## Como se hace: Cobrar un pedido
1. En la lista de pedidos (cada tarjeta muestra grande el nombre del cliente y, al lado, la modalidad con su icono: moto para Delivery, bolsa para Para llevar, mesa o En el local) o desde la pestana Por confirmar o Pago por coordinar, ubicar el pedido y pulsar el boton Cobrar.
2. Seleccionar el medio de pago: Efectivo, Yape, Plin, Tarjeta o Transferencia.
3. Si el medio es efectivo, ingresar el monto recibido en el campo Recibido para que la pantalla calcule el vuelto exacto. Tambien se pueden combinar multiples medios de pago si el cliente divide la cuenta.
4. Pulsar el boton Registrar cobro para finalizar. Cobra de una vez: no sale una segunda ventana de confirmacion. Solo si una impresora esta desconectada, antes aparece Impresora no conectada, con Si, continuar o No.
Antes: [[cocina]]
Despues: [[comprobantes]]
Ver tambien: [[cierre]]

## Como se hace: Armar la comanda en dos pasos (productos y pago)
1. Paso 1 Pedido: elige los productos (la cuadricula muestra miniaturas pequenas; el boton Con imagen / Sin imagen y el buscador siguen igual), anota el celular y el nombre del cliente y, si hace falta, Cupon y la mesa. El pedido del personal no se elige aqui: se elige al inicio, en Nuevo pedido, con Pedido del personal. Continuar queda apagado hasta que haya productos y datos validos, y debajo dice que falta.
2. Paso 2 Pago: en una mesa del local se elige Pagar ahora o Pagar al final. Solo con Pagar ahora se abre el detalle del pago. Para llevar y delivery el pago se pide siempre.
3. Elige el primer metodo (Efectivo, Tarjeta, Yape, Plin o Transferencia). Si es efectivo, escribe con cuanto paga y la pantalla muestra el vuelto. Para pagar con mas de un metodo baja el monto del primero y pulsa Anadir otro metodo: la fila nueva trae el saldo sugerido (hasta 3 metodos; cada fila tiene Quitar). La pantalla siempre dice Falta o Cubierto.
4. Propina (solo si el dueño la encendio para Caja o para el mozo en Configuracion, Propinas): es un monto libre, opcional y aparte del total; no sale en el comprobante ni suma puntos. Se ofrece con cualquier medio. En un pago mixto la propina se reparte entre los medios en proporcion a lo cobrado por cada uno. La propina se acumula en [[propinas]] y en el cierre aparece como linea informativa, aparte de las ventas.
5. Elige el comprobante (simple, boleta o factura; en boleta o factura escribe el DNI o el RUC: el sistema completa el nombre o la razon social, y si no responde lo escribes a mano) y revisa el resumen: total y total a pagar con la propina. Atras vuelve al paso 1 sin perder nada.
6. El boton final es Enviar a cocina con el total (y la propina si hay). Con Pagar ahora desde Caja el pedido sale a cocina con el pago registrado y su comprobante; si hay medios digitales se pide la captura de cada uno. Es opcional: si falta, el pedido se envía igual y queda marcado «Pagado sin captura» con quien lo confirmo. Si el cobro falla (por ejemplo caja cerrada) el pedido igual ya esta en cocina y se puede reintentar desde el aviso.
7. Al escribir el celular de un cliente con cuenta, si ya compro varias veces, aparece Suele pedir con hasta 3 productos que mas ha pedido (2 veces o mas, sin cortesias ni regalos). Pulsa uno para abrir su ventana de opciones y agregarlo al pedido.
   Con el celular (9 digitos) el sistema identifica al cliente: autocompleta el nombre (editable) y llena sus puntos solos. Si el cliente escribe desde el extranjero, escribe el celular con + y su codigo de pais (por ejemplo +52 81 1037 9342, entre 8 y 15 digitos en total): se guarda con su codigo para delivery y los avisos por WhatsApp, pero no tiene cuenta ni puntos (solo queda como contacto del pedido, y no se busca cuenta). Con cuenta activa sale Cliente registrado con sus puntos y puede canjearlos. Si compro antes pero su cuenta no esta activa, sale Cliente sin cuenta con sus puntos y el aviso de que aun no puede canjearlos (necesita cuenta). Si solo hay pedidos previos con ese celular, sale el nombre del ultimo pedido, sin puntos. Si el celular es de una persona del equipo, solo autocompleta el nombre con el aviso Personal del equipo (sin puntos); para crédito o descuento usa Pedido del personal al inicio. Si el celular no tiene nada, escribe el nombre a mano.
   El boton Preferencias (plegado) abre un panel con sus productos mas pedidos de los ultimos 90 dias, sus ultimos 3 pedidos y la fecha de su ultima compra; pulsa un producto para agregarlo. Si no hay historial dice Aun no tiene compras. Es igual en Caja y en el mozo.
8. Desde el celular del mozo es igual, pero el mozo no cierra el cobro: con Pagar ahora el pedido sale a cocina y queda Pagado por mozo, por verificar, a su nombre. Caja revisa la foto o recibe el efectivo en el cierre y puede rechazar el cobro del mozo (con motivo). El pedido sigue por cobrar hasta que Caja lo confirme.
Antes: [[plano]]
Despues: [[cocina]]
Ver tambien: [[comprobantes]]

## Como se hace: Aplicar un cupon en un pedido nuevo
1. En Nuevo pedido (de Caja o del mozo), pulsar Cupon, escribir el codigo y pulsar Aplicar. El sistema lo valida con las mismas reglas de la carta (vigencia, horario, compra minima, usos y acumulacion con promociones) y muestra el descuento en el resumen.
2. Si no sirve, aparece el motivo en claro: no existe, vencido, ya canjeado, compra minima no alcanzada, sin usos disponibles o ya hay una promocion con mayor descuento. Solo valida: el cupon se gasta al registrar el pedido y no se puede usar dos veces.
3. Si se cambian los productos despues de aplicarlo, el cupon se quita y hay que aplicarlo otra vez. Quitar lo deja sin descuento. Pueden hacerlo Administrador, Cajero, Mozo y Supervisor.

## Como se hace: Pedido del personal con descuento
1. En Nuevo pedido, en la primera pantalla (Nuevo pedido · ¿Qué vas a hacer?), elige Pedido del personal (seccion Para el equipo) y busca al trabajador. Para cambiar de trabajador usa Cambiar. El resumen muestra la linea Descuento del personal (25 % por defecto, o el porcentaje de su ficha) y el total ya con ese descuento.
2. El descuento aplica igual si el trabajador Paga ahora o si se Carga a su credito: el Pago exacto, el con cuanto paga y el vuelto se calculan sobre el total con descuento.
3. No se descuentan combos, promociones, docenas, productos sin beneficios ni lineas que ya tienen otro descuento o cupon. Si el sistema no puede calcularlo en pantalla, avisa que se confirma al guardar y aplica el real.

## Como se hace: Adjuntar la foto del comprobante al cobrar
1. Al elegir Yape, Plin o Transferencia aparece la seccion Comprobante del pago digital. Tomar la foto del voucher con la camara o subir el archivo; la imagen se reduce en el navegador y se guarda como archivo privado, como prueba.
2. Al terminar la subida, la pantalla muestra la lectura de la IA: semaforo, motivos y datos extraidos (monto, operacion, billetera, titular y fecha) comparados con el total. La lectura es informativa y la decision es de la persona de caja, pero una foto que la IA marca como ILEGIBLE no cuenta como comprobante: la pantalla avisa "No se lee: sube otra foto o confirma sin comprobante" (con el motivo).
3. Con la foto guardada, el boton Registrar cobro queda activo. Pulsalo: cobra de una vez, sin otra ventana.
4. Excepcion: si de verdad no hay foto, o la foto no se lee, pulsar No hay foto: registrar sin voucher. Escribir el motivo (minimo 5 letras); no se pide codigo. La excepcion queda auditada con el motivo y quien la registro. El mozo no tiene esta excepcion: si no hay foto legible, la deja pendiente y Caja decide.
5. Pago coordinado: en Pedidos por coordinar, Marcar coordinado con Yape, Plin o Transferencia pide la misma foto (o la excepcion con motivo). Efectivo y tarjeta se marcan sin foto. Sí, marcar confirma la accion.
6. La seccion Comprobantes muestra todas las fotos asociadas a la cuenta (de mozo, caja, WhatsApp o la carta), con su lectura. Pulsa la foto para verla en grande.
7. Si el mozo ya subio la foto del voucher de una mesa, el cobro la muestra al abrir Registrar cobro: se cobra con esa foto (con su semaforo) sin subir otra. Si no sirve, pulsa Subir otra foto.
8. Cobro de mesa enviado por el mozo: la campana avisa "Voucher del mozo por revisar" o "Pago en efectivo del mozo" y el enlace abre el pedido directamente. El mozo no cierra el cobro: lo deja Pagado por mozo, por verificar, y Caja revisa la foto (o recibe el efectivo en el cierre), lo confirma o lo rechaza con motivo.
Antes: [[cocina]]
Despues: [[comprobantes]]
Ver tambien: [[cierre]]

## Como se hace: Controlar pedidos con pago digital y pase a cocina
1. Cuando un cliente solicita un pedido pagando con billetera digital (Yape o Plin) desde la carta web o el chatbot, el pedido entra con estado de pago pendiente de validacion.
2. Por regla estricta del negocio, ningun pedido con pago digital sin validar aparece en las pantallas de [[cocina]], protegiendo la produccion contra pedidos no confirmados.
3. En la pestana Por confirmar o desde la bandeja de [[mensajes]], revisar la tarjeta de lectura de IA del voucher y verificar los datos bancarios.
4. Al pulsar Aprobar el pago en [[mensajes]] o al completarse el cobro del voucher en [[plano]], el pedido queda validado y se dispara automaticamente la comanda hacia [[cocina]].
5. Si el pago es rechazado, el pedido no llega a cocina y se notifica al cliente para que subsane el pago.
Antes: [[mensajes]]
Despues: [[cocina]]
Ver tambien: [[cierre]]

## Como se hace: Resolver una alerta VERIFICAR COBRO (delivery)
1. En Pedidos aparece la banda VERIFICAR COBRO cuando un repartidor cobro con tarjeta, o con Yape, Plin o transferencia sin captura legible. Cada fila dice quien, cuanto y desde hace cuanto.
2. Confirmar: escribe el numero de lote u operacion del POS o de la captura. Corregir medio: elige el medio real. Rechazar: ese cobro no existio y el monto vuelve a efectivo que el repartidor debe entregar.
3. El monto cuenta en el cierre en su medio y se muestra aparte como Por verificar. No se exige como efectivo al repartidor mientras la alerta esta abierta.
4. No puedes cerrar la caja con alertas sin resolver ni verificar tu propio cobro. Si el pedido se anula, la alerta se cierra sola.
5. Anular un cobro: la devolucion sale por el mismo medio con que pago el cliente; otro medio solo lo autoriza el administrador.

## Como se hace: Anular un pedido o un cobro
1. Solo Caja o el Administrador anulan pedidos (ni cocina, ni mozo, ni supervisor). Abrir el pedido que se desea anular y pulsar el boton Anular pedido (o Anular cobro si ya fue cobrado).
2. Seleccionar uno de los motivos rapidos (Cliente no recibio, Pedido duplicado, El cliente desistio, Error al digitar, Falta un insumo, No contesta) o escribir el motivo con al menos 5 caracteres.
3. Pulsar el boton Continuar. No se pide ningun codigo de supervisor.
4. Si el control de almacen esta encendido y el pedido ya gasto insumos, aparece "Se llego a preparar?". Elegir "Si": los ingredientes quedan como merma (es lo normal si no eliges). Elegir "No, nunca se preparo": los ingredientes vuelven al stock de Cocina. Con el control apagado esta pregunta no aparece.
5. En la ventana de confirmacion con la pregunta ¿Confirmas anular el pedido?, pulsar Si, anular.
6. Si el cobro es de una caja que ya se cerro, solo el Administrador puede anularlo: pulsar "Anular de todos modos (caja cerrada)" y escribir un motivo de al menos 10 caracteres. El pedido vuelve a por cobrar y, si el cobro fue en efectivo, se registra un egreso de ajuste en la caja de hoy (que debe estar abierta). La caja cerrada no cambia.
7. Si el pedido ya estaba pagado, la ventana pregunta que pasa con el dinero. Si se pago en linea con Culqi, la primera opcion es "Devolver por Culqi (a la tarjeta/Yape del cliente) - recomendado": el pedido se anula y Culqi devuelve el dinero al cliente. Tambien puedes elegir devolver en Efectivo, Yape, Plin, Transferencia o Tarjeta (en efectivo sale de la caja de hoy, que debe estar abierta; Culqi no interviene).
8. El reembolso real por Culqi lo hace el Administrador. Si anula Caja, el pedido se anula y la devolucion queda "Pendiente de aprobacion del admin": el administrador la ve en la campanita y la aprueba con "Aprobar y devolver por Culqi" en Pedidos, Cancelados por no recibir. Si Culqi falla, el pedido queda anulado y la devolucion pendiente: el administrador pulsa "Reintentar devolucion por Culqi". Cada devolucion muestra su estado y los ultimos caracteres del reembolso.
9. Un pedido con devolucion por Culqi no se puede revertir (el dinero ya salio o esta por salir): hay que crear un pedido nuevo.
Ver tambien: [[historial]]

## Como se hace: Crear un pedido directo en mesa o mostrador
1. Pulsar el boton + Pedido en mesa ubicado en la cabecera.
2. Seleccionar la mesa en base al [[plano]] o indicar la modalidad Para llevar.
3. Elegir los productos y opciones del catalogo.
4. Indicar los datos del cliente y comprobante si lo solicita.
5. Pulsar Enviar a cocina o Cobrar directamente.
Antes: [[plano]]
Despues: [[cocina]]

## Como se hace: Revisar los pedidos no entregados (delivery)
1. Pulsar la pestana No entregados en la barra de pestanas. El contador indica cuantos pedidos de delivery no llegaron al cliente.
2. Por reprogramar: el repartidor se retiro por espera agotada y el pedido sigue sin repartidor. Cada fila muestra el codigo, el cliente, el telefono (pulsarlo llama), el total, el motivo, la hora del retiro y el estado de la pregunta: Esperando respuesta del cliente, Dijo que si quiere reprogramar, Dijo que no, Sin respuesta o Sin pregunta registrada.
3. Cuando el cliente dijo que si, aparece el boton Reprogramar / Reenviar a reparto. Pulsarlo, revisar el aviso y confirmar con Si, confirmar. El pedido vuelve a Para elegir con la marca Reprogramado y se avisa al cliente por WhatsApp. Ese boton solo lo ve quien puede liquidar en Repartos.
4. Cancelados por no recibir: pedidos anulados porque el cliente no quiso reprogramar, no respondio o llego al limite de reprogramaciones. El motivo queda visible. Si el pedido ya estaba pagado, aparece la marca Revisar devolucion: el sistema no devuelve dinero solo, hay que devolverlo al cliente desde caja.
5. Cualquier cambio en estos pedidos (un SI, un NO o un reenvio) actualiza la pestana sin recargar la pagina.
Ver tambien: [[repartos]]

## Como se hace: Ver y reimprimir las etiquetas de un pedido
1. Abrir el pedido y pulsar la pestana Etiquetas. Aparece una tarjeta por cada etiqueta: la general, una por area y una por cada vaso de bebida, con su vista previa.
2. Cada tarjeta muestra su estado: En cola (esperando la impresora), Imprimiendo, Impresa con la hora, Fallida con el motivo o Vencida (no se imprimio a tiempo o el pedido fue anulado).
3. Arriba se resume: cuantas etiquetas hay, cuantas estan impresas, en cola, fallidas o vencidas.
4. Para volver a imprimir una sola etiqueta, pulsar Reimprimir en su tarjeta y confirmar con Si. Para todas, usar Reimprimir todas y confirmar. Una etiqueta que ya esta en cola no se duplica. El boton Reimprimir de un pedido muestra para cada opcion a que computadora e impresora va y si esta conectada; lo que hoy no se puede imprimir sale apagado con el motivo, hay Vista previa y un aviso Seguro? antes de enviar. Pulsar dos veces lo mismo en menos de 15 segundos avisa que ya se envio.
5. Si lo que se va a reimprimir es mas de una hoja (varios vasos, stickers de area, comandas o ticket), primero sale la lista "Cuales reimprimes?": una fila por hoja, cada vaso aparte (por ejemplo Frappe moca 1 de 2), agrupadas por tipo, con el boton Ver para su vista previa. No viene nada marcado: marca solo lo que necesitas (o Marcar grupo) y el boton dice Imprimir N, con el numero exacto de hojas. Si es una sola hoja, solo pide confirmar con Si. En una cuenta con pedido extra, cada boleta (Pedido original o Extra) tiene su propio boton y su propia lista, y el titulo dice cual es. Lo mismo ocurre con Reimprimir en la Cola de impresion. Todo queda en el historial de acciones con las piezas que se pidieron.

## Como se hace: Revisar la impresora cuando no sale la etiqueta
1. Si al aceptar un pedido aparece el aviso Impresora de Caja sin conexion (campana) o la franja roja arriba de Pedidos y caja, la PC de la etiquetera no esta respondiendo. Revisar que este encendida, con el programa de impresion abierto y con sesion iniciada.
2. La franja desaparece sola cuando la impresora vuelve a conectarse. Al reconectar, las etiquetas en cola se imprimen en su orden.
3. Si las etiquetas llevan mas tiempo del configurado sin salir, los administradores reciben un aviso por WhatsApp (una vez por cada grupo de etiquetas pendientes).
4. Las etiquetas de pedidos anulados, o que llevaron demasiado tiempo en cola, quedan como Vencida y no salen solas. Si hacen falta, se reimprimen desde la pestana Etiquetas.
Ver tambien: [[cocina]]

## Como se hace: Agregar un servicio o producto libre (topping, helado extra, texto en el brownie)
Es una linea extra con una descripcion y un monto que escribes tu, para lo que no esta en la carta porque se pide poco. Suma al total del pedido, se cobra con el medio con que pague el cliente y sale en la boleta, factura o nota de venta (con IGV como el resto). No es propina, no lleva descuentos ni promociones y no descuenta stock. Solo Caja, mozo, Supervisor y Administrador lo agregan; la carta virtual y el bot no.
1. Al armar el pedido (Nuevo pedido, paso Pedido): pulsa + Servicio o producto, bajo la lista de productos. Escribe la Descripcion (hasta 120 letras), el Monto (mayor a 0 y hasta S/ 500, con 2 decimales) y, si quieres, elige "Para que producto?". Pulsa Agregar. La linea aparece como "Servicio/producto libre" y el total sube; la x la quita antes de enviar.
2. En un pedido ya creado y sin cobrar: abre el pedido y pulsa Servicio (Agregar servicio o producto). El total, el plan de pago y el comprobante pendiente se recalculan solos.
3. En un pedido ya cobrado: el mismo boton abre un pedido extra enlazado al original con ese cargo, con su propio pago y su propia boleta. Revisa el pago y pulsa Registrar extra.
4. Cocina: si elegiste un producto, el texto sale en su comanda y en su sticker (por ejemplo "+ Texto: Feliz cumple Ana"). Si lo dejaste suelto, sale como linea propia en la comanda y en el primer sticker de area.
5. Se ve detallado: en el detalle del pedido la linea sale destacada con "Servicio/producto libre · agregado por [nombre] a las HH:MM". En el cierre, la seccion "Servicios y productos libres" lista cada uno con su pedido, monto, medio de pago y quien lo agrego, mas el total del turno. En Analisis y Ventas aparece agrupado como "Servicio o producto libre", nunca como un producto de la carta.
6. Suma puntos como cualquier venta. Todo queda auditado: quien, cuando, el pedido, la descripcion y el monto.
Ver tambien: [[cierre]] [[mis-pedidos]]

## Como se hace: Leer un pedido programado o un encargo (para cuando es)
Un pedido programado es el que el cliente quiere para otro dia u otra hora (por ejemplo una torta). No entra a cocina hasta su hora de aviso.
Al programar, el pedido guarda el medio de pago que elegiste en el paso de pago (Yape, Plin, etc.) como previsto, con pago pendiente: no se cobra ni se marca pagado hasta el día del cobro.
1. En la tarjeta, la fila de la lista y la tabla ves la franja "PROGRAMADO · para manana 17/11 · 5:00 p. m." con el icono de calendario, mas "faltan 1 d 7 h". Si es para hoy y falta menos de 2 horas se pone ambar con reloj; si ya paso la hora se pone roja con "vencido hace ...".
2. Abajo de la franja dice el pago: "Pagado completo S/ 29.00" o "Adelanto S/ 10.00 · Saldo S/ 19.00". Un servicio o producto libre (la torta con su texto, por ejemplo) sale en su propio bloque "SERVICIO / ENCARGO" con la descripcion completa, aparte de los productos de la carta.
3. Pulsa Ver detalle: arriba esta el bloque grande PARA CUANDO (fecha larga, hora, cuenta regresiva, modalidad, cliente y pago) con el boton Reprogramar mientras siga programado; y el bloque Servicio / encargo con el texto en letra grande (puedes seleccionarlo y copiarlo), el monto y quien lo agrego.
4. Orden: los programados para hoy van en su lugar normal. Los de otros dias van al final, bajo "Programados para otros dias (N)" (plegable, por fecha pactada). No cuentan como pedidos activos ni por cobrar del dia, no frenan el cierre de caja y no corren tiempo de espera. Si estan pagados (o tienen adelanto), ese dinero ya entro a la caja del dia en que se cobro.
5. Si el parametro Clientes pueden programar pedidos con el local cerrado (Configuracion > Parametros del sistema > Pedidos programados) esta en Si, tambien llegan programados que el propio cliente hizo desde la carta virtual o por WhatsApp (canal Carta o WhatsApp). Son para llevar o delivery y para una hora dentro del horario. Se ven igual que los de Caja: PARA CUANDO arriba, filtro Programados / encargos, y pasan solos a cocina a su hora de aviso. Si el cliente eligio Pagar al recibir, cobralo al entregar o recoger. Si eligio Dejarlo pagado, abre el voucher que subio (Yape, Plin o transferencia) y validalo el dia de la atencion, con la caja de ese dia abierta: nada se cobra ni se registra en caja al crear el pedido.
Ver tambien: [[cierre]] [[mis-pedidos]]

## Como se hace: Dar una cortesia (producto a costo S/ 0)
Una cortesia es una venta a costo 0: no suma ingresos, no sale en comprobantes (SUNAT y PDF) ni da puntos, y no cuenta como merma. Descuenta stock como una venta y queda registrada con su motivo y su valor de lista.
1. Dentro de un pedido que aun no esta cobrado ni tiene descuento: abre el pedido, en la linea del producto pulsa Dar como cortesia. Tambien se puede al armar el pedido en el local (+ Pedido en mesa), en la linea del pedido.
2. En la ventana "Dar como cortesia: [producto]" elige el Motivo (obligatorio): Compensacion por error o demora, Cumpleanos o cliente frecuente, Degustacion o promocion, Reclamo del cliente u Otro. Con Otro la Nota es obligatoria; en los demas es opcional (hasta 300 letras).
3. Pulsa Dar cortesia. La linea queda en S/ 0 con la etiqueta "Cortesia · vale S/ N". Quitar cortesia (solo mientras se arma el pedido) la devuelve a su precio.
4. Por separado: si el pedido ya esta cobrado, tiene descuento o es una cortesia aparte, pulsa Registrar cortesia (cabecera de Pedidos y caja). Se abre un asistente de 3 pasos, con Siguiente y Atras:
   - Paso 1, "Que regalas?": escribe en "Escribe para buscar un producto" o filtra por las categorias (chips); los agotados salen marcados Agotado y se ve "Quedan N". Elige el producto y, si lo pide, el Tamano o el Sabor, y la Cantidad (minimo 1). Avisos: "Elige el producto.", "Elige el tamano del producto.", "Elige el sabor que se regala.", "La cantidad minima es 1.".
   - Paso 2, "Por que?": elige el Motivo (obligatorio) y la Nota (obligatoria si es Otro).
   - Paso 3, "A que pedido corresponde?": el pedido de referencia es obligatorio. Al hacer clic en el campo aparecen los 12 pedidos mas recientes; filtra escribiendo "Busca por codigo (CP-...), cliente o mesa". Cada fila muestra codigo, quien, estado y total; el icono del ojito abre el detalle del pedido para confirmar que es el correcto. Si no hay: "No encontramos pedidos con ese dato.". Debajo aparece el Resumen (Regalas, Motivo, Pedido). Pulsa Registrar cortesia.
5. Quien la da (por separado): solo Caja, Mozo y Administrador (permiso cortesias/dar_separada), directo y sin ningun codigo; queda registrado quien la dio. El Supervisor y los demas roles no registran cortesias por separado: si la cortesia es de un pedido, la dan en su linea (paso 1), que sigue disponible para Caja, Supervisor, Mozo y Administrador.
6. No se pueden marcar como cortesia las lineas de combos o promociones.
7. Informe: en Informes, reporte Cortesias (por motivo, por producto y por quien la dio, con valor de lista).
Ver tambien: [[informes]]

## Como se hace: Cambiar la ubicacion de un pedido de delivery
1. Abre el pedido de delivery. En la seccion de ubicacion pulsa Cambiar ubicacion, mueve el pin o busca la direccion (o usa Usar ubicacion de WhatsApp si el cliente la envio en las ultimas 24 h). Funciona igual en un pedido que llego sin ubicacion.
2. Revisa la comparacion Antes y Despues: zona, Envio, Diferencia y Total. Pulsa Cambiar y confirma "Si, cambiar".
3. Si el pedido ya estaba pagado y el envio cambio, queda un Saldo por cobrar (cobrar mas) o una Devolucion pendiente (devolver). Pulsa Cobrar saldo o Marcar como devuelta, elige el medio (si no es efectivo, el Codigo de operacion). En efectivo necesitas la caja abierta ("Abre la caja para mover efectivo").
4. El repartidor tambien puede proponer la ubicacion real: veras la propuesta con mapas, la distancia al punto actual, la diferencia de envio y los botones Aprobar o Rechazar. Si es el cliente quien envio otra ubicacion por WhatsApp, la tarjeta dice "El cliente envio otra ubicacion: usarla?" con los botones Usar o Descartar.
5. Una devolucion pendiente por cambio de ubicacion no afecta el cierre mientras no se marque como devuelta.
6. La insignia Direccion editada aparece en Caja, Repartos y Mis pedidos cuando el punto se cambio; el historial muestra quien lo cambio. No se cambia en pedidos Entregados ni Anulados.
Ver tambien: [[repartos]]

## Como se hace: Validar un cambio de forma de pago pedido por el repartidor
1. Cuando un repartidor pide cambiar el pago en la puerta (por ejemplo de efectivo a Yape), aparece el panel Cambios de pago solicitados arriba de la lista de Pedidos y caja, el pedido muestra la insignia Cambio de pago solicitado y llega una notificacion a la campana.
2. Cada solicitud muestra el Medio original contra el Medio nuevo (con "paga con" si hay efectivo), quien lo pidio y las capturas del pedido para validarlas contra el monto de cada medio.
3. Aprobar: el pedido pasa al medio nuevo (el plan de pago se reescribe), la captura queda validada y el repartidor recibe el aviso. El pedido sigue sin cobrarse hasta que registres el cobro como siempre.
4. Rechazar (motivo opcional): el pedido sigue con el medio original, las capturas del intento quedan retiradas en el historial y el repartidor cobra como estaba.
5. Autorizar entrega sin validar (motivo obligatorio, minimo 5 caracteres): el repartidor puede entregar aunque no puedas validar la captura todavia (por ejemplo, la app del banco no abre). El medio nuevo se aplica, la captura queda pendiente de revision y todo queda auditado con tu nombre y el motivo.
6. Mientras la solicitud esta pendiente el repartidor no puede marcar Entregado. Ninguna decision pide codigo: validar un pago no es anular.
7. Efecto en el dinero: el efectivo por rendir del repartidor y el cierre cuentan el medio final. Efectivo a Yape: ese pedido ya no es efectivo por rendir. Yape a efectivo: se suma a lo que el repartidor debe liquidar. Pago mixto: solo la parte en efectivo. El total del pedido nunca cambia.
8. El historial de solicitudes no se edita ni se borra.
Ver tambien: [[repartos]]

## Como se hace: Atender un delivery que espera la ubicacion del cliente
1. Desde la carta el cliente ya no marca el punto en el mapa: escribe su direccion y su referencia. El pedido queda Por confirmar con el aviso "Falta la ubicacion: el cliente debe enviarla por WhatsApp" y el envio como "Envio por confirmar".
2. El mensaje de WhatsApp al cliente ya le pide la ubicacion (clip, Ubicacion, Enviar tu ubicacion actual). Cuando la envia, el pedido se ubica solo: se calcula la zona y el envio, la pantalla se actualiza en vivo y el cliente recibe su confirmacion. No hay que copiar ni pegar nada.
3. Si el cliente no la envia, pulsa Pedir ubicacion por WhatsApp para reenviarle el pedido. Solo funciona dentro de las 24 horas desde su ultimo mensaje; si ya paso ese tiempo el sistema lo dice ("Pasaron mas de 24 h...") y debes llamarlo o esperar que escriba. Tambien puedes pulsar Ubicar en el mapa.
4. Mientras falte la ubicacion no se puede confirmar el pedido y el pago, cobrar ni pasar a cocina: el sistema responde "Para delivery primero ubica la direccion en el mapa (calcula la zona y el envio)." y los botones quedan deshabilitados.
5. Si la ubicacion del cliente cae fuera de la zona de reparto, el pedido queda marcado Fuera de zona, el cliente recibe un aviso y ves la ubicacion como propuesta que solo puedes Descartar; ubica el pedido a mano o habla con el cliente.
Ver tambien: [[repartos]], [[mensajes]]

## Como se hace: Leer las insignias #N del dia y las propinas
1. "#N del dia" en el detalle del pedido es el orden de llegada a cocina de hoy (referencial; reinicia a medianoche de Lima). El codigo CP-xxxx es el que vale. Un pedido sin numero (anterior a esta funcion) muestra un guion.
2. Si el pedido trae propina (la dejo el cliente en la carta o el bot), el cobro muestra "Venta S/ X + propina S/ Y (va aparte, no es venta)". Se cobra la suma; la propina no es ingreso ni sale en comprobantes y se ve en [[propinas]] y en el bloque de propinas del [[cierre]].

## Como se hace: Ver el detalle de una venta y sus comprobantes
1. En la lista de Caja pulsa Ver detalle. Arriba queda fijo el codigo, el estado, si esta pagado y el total. Abajo hay cuatro pestanas (puedes pasar de una a otra con las flechas del teclado): Venta, Cliente, Pagos y Tiempos.
2. Venta: modalidad, mesa o entrega, observaciones, tabla de productos, importes con descuentos y puntos canjeados, y los pedidos extra de la misma cuenta.
3. Cliente: nombre, celular, cuenta y puntos, y el RUC guardado (solo si tienes permiso de ver clientes; sale con asteriscos, el administrador lo ve completo). Debajo estan los comprobantes: nota de venta, boleta y factura, con su numero, fecha, estado (Emitido SUNAT, Pendiente, Rechazado, Revision manual, Simulado o Anulado), documento del cliente y total. El vigente va primero y los anulados despues, con su motivo.
   Si el pedido no tiene un cliente ligado (no sumo puntos) y no esta anulado, aparece el boton "Vincular al cliente": escribe el celular de un cliente que ya tiene cuenta y pulsa Confirmar. Solo se vincula a cuentas existentes y un pedido ya vinculado no se cambia. Si el pedido ya estaba cobrado, sus puntos se suman en ese momento (nunca dos veces); con cupon o descuento del equipo no suman. Requiere el permiso de corregir datos del cliente y queda auditado.
4. En cada boleta o factura puedes pulsar Ver PDF, XML firmado y CDR SUNAT (si ya existen y tienes permiso de Comprobantes). Ver nota de venta térmica abre el ticket en otra pestana.
5. El boton Chat de WhatsApp aparece en el apartado del cliente si el pedido tiene celular: abre su chat en Mensajes si existe y tienes permiso; si no, abre WhatsApp en una pestana nueva.
6. Pagos: medios, efectivo y vuelto, propina, quien cobro y las capturas del pago (aprobada, por verificar o rechazada). Tiempos: la linea de tiempo del pedido.

## Como se hace: Distinguir lo pagado por Culqi del Yape normal
1. Un pedido que el cliente pago en linea (tarjeta o Yape desde la carta) se cobra solo, sin que Caja haga nada. En la lista, tabla y tarjetas su medio sale como "Yape · Culqi" o "Tarjeta · Culqi", con el icono de pago en linea. El "Yape" sin la palabra Culqi es el que llego al celular del local.
2. En Ver detalle, pestana Pagos, aparece el recuadro "Pagado en linea por Culqi ✓": medio (Yape o Visa ···1111), monto, hora de Lima, numero de operacion de Culqi con el boton Copiar, y el estado (Aprobado, Devuelto parcial o Devuelto). El enlace Ver en Culqi abre el panel de Culqi y copia el numero de operacion para que lo busques ahi. El mozo ve el mismo recuadro en su detalle del pedido.
3. Un pedido pagado por Culqi no lleva voucher ni dice "Falta captura": su prueba es la operacion en CulqiPanel, no el Yape del local.
4. Para ver solo esos pedidos, abre el filtro Medio de pago y marca "Pagado por Culqi". Al pie de la tabla, el total de Culqi sale aparte ("Yape · Culqi", "Tarjeta · Culqi") y no se mezcla con el Yape normal ni con la tarjeta del POS.
5. La lista completa de pagos en linea (con filtros por fecha y estado: Aprobados, Rechazados, Pendientes, Devueltos; total cobrado, numero de operacion y el boton Ver pedido) esta en [[comprobantes]], pestana Pagos en linea. La ven Administrador, Supervisor y Cajero; solo el Administrador devuelve dinero.

## Errores y dudas comunes
- Un pedido con pago digital (Yape o Plin) no aparecera en cocina hasta que su comprobante sea aprobado; si la cocina reclama que no ve el pedido, verifique si el voucher sigue pendiente de aprobacion en el modulo de Mensajes.
- Si el boton Registrar cobro no se activa con Yape o Plin, falta la foto del comprobante: subela, o usa la excepcion con motivo.
- Una foto que la IA marca como ilegible no cuenta como comprobante: pide otra foto al cliente o usa la excepcion con motivo. Una foto marcada como raro se guarda y se cobra; revisela con el cliente si hay dudas.
- Si un cliente escribe por WhatsApp con una imagen y no ves el comprobante en la ficha, revisa el chat en Mensajes: la foto queda guardada aunque aun no exista la cuenta.
- No se puede cerrar la caja al finalizar el dia si existen pedidos pendientes de cobro; deben cobrarse o anularse primero.
- Si no puedes cobrar o aprobar un pago y aparece "La caja está cerrada", abre la caja del dia en Caja y cierres.
- "La solicitud ya fue resuelta" (SOLICITUD_NO_VIGENTE): otra persona de Caja ya la aprobo, rechazo o autorizo; recarga la lista. "Escribe el motivo para autorizar la entrega sin validar": falta el motivo (minimo 5 caracteres). "El pedido ya esta anulado o pagado: no se puede cambiar el cobro": ya no admite el cambio.
- "Cocina aun no marco como listo este pedido: faltan ..." (COCINA_PENDIENTE): Caja no puede pasar un pedido a Listo ni a Entregado mientras alguna area de Cocina no haya pulsado Listo. El aviso dice que areas faltan: pidele a Cocina que pulse Listo y vuelve a intentar. Un pedido sin productos de cocina no tiene este problema. Solo el Administrador ve el boton Forzar como administrador: pide un motivo (minimo 10 letras) y confirmacion Si/No, da por despejadas las comandas pendientes y queda auditado con el motivo y las areas. Ningun otro rol puede forzar.
- "Este pedido aun no esta cobrado. Cobralo en Caja antes de entregarlo" (COBRO_PENDIENTE): Para llevar, Recoger y Delivery con pago digital (Yape, Plin o transferencia) no pasan a Entregado, ni salen a reparto, mientras no esten Pagados (Coordinado o Pendiente cuentan como sin cobrar). El aviso tiene el boton Cobrar, que abre el cobro del pedido. No aplica a Mesa (se cobra al final) ni a los pedidos del personal (se cargan a su credito; si es delivery con credito, solo se cobra el envio), ni al Delivery en efectivo contra entrega (o con tarjeta POS en la puerta) (el repartidor cobra y lo rinde). Si el pedido es Para llevar y Cocina lo despacha completo sin cobrar, se queda en Listo hasta que Caja cobre. Solo el Administrador ve Entregar sin cobrar: pide un motivo (minimo 10 letras) y confirmacion Si/No, el pedido sigue marcado Falta cobrar y queda auditado (PEDIDO_FORZAR_SIN_COBRO). Ningun otro rol puede.
- Si un pedido por delivery no tiene ubicacion en el mapa, no se confirma, no se cobra y no pasa a cocina (409 DELIVERY_SIN_UBICACION): usa Pedir ubicacion por WhatsApp o Ubicar en el mapa.
- Si la impresora de caja no responde, las etiquetas quedan en cola y no se pierden: la franja de Pedidos y caja lo indica. Al reconectar salen solas.

## Quien puede hacerlo
- Pueden ingresar y operar en Pedidos y caja: Administrador y Cajero.
- El Supervisor ve Pedidos y caja y puede dar cortesias dentro de un pedido (no por separado), pero no cambia la ubicacion de pedidos. Si valida los cambios de forma de pago pedidos por el repartidor (pedidos/validar_cambio_cobro), igual que el Cajero y el Administrador, sin codigo. Los demas roles (Cocina, Mozo, Repartidor, Almacen) no tienen acceso a esta pantalla.
- La anulacion de pedidos y cobros ya no pide codigo de supervisor: la hace quien tiene el permiso, con motivo, y queda auditada. Cocina no anula pedidos: avisa a Caja. El mozo anula desde su propia pantalla solo el pedido que el tomo, en cola, preparando o listo y sin cobro ni voucher aprobado; un pedido ya cobrado o entregado sigue necesitando a Caja, al administrador o al supervisor.
- Si todas las lineas de un pedido son cortesia (y no hay envio), el total queda en S/ 0 y el pedido pasa a pagado solo, sin cobro. Tambien se puede dar una cortesia sin pedido (por separado).
- Errores de cortesia: "El pedido ya esta cobrado: registra la cortesia por separado", "El pedido tiene descuento: registra la cortesia por separado", "El pedido ya tiene comprobante", "Esta linea ya es cortesia", "Las lineas de combo o de promocion no se pueden marcar como cortesia", "La cortesia deja el plan de pago por debajo de cero: rehaz el plan de pago".
