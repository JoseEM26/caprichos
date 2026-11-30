import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { obtenerFechaHoraLima } from './cocina.util';

/**
 * Número del día del pedido en cocina (referencial: no reemplaza el código CP-xxxx ni va a comprobantes).
 *
 * Momento de asignación: la primera vez que el pedido llega a cocina (al crear sus comanda_area),
 * dentro de la misma transacción. El día es el calendario de America/Lima de ese instante.
 * Un pedido ya numerado conserva su número para siempre, también si se anula.
 *
 * Atómico: el contador del día se incrementa con INSERT ... ON CONFLICT DO UPDATE ... RETURNING,
 * que bloquea su fila hasta el commit. Así dos llegadas simultáneas reciben 7 y 8, nunca el mismo
 * número. Si el pedido ya tenía número (otra transacción llegó antes), se lanza error y la
 * transacción completa se revierte, incluido el incremento: no quedan huecos.
 */
export async function asignarNumeroDia(
  tx: Prisma.TransactionClient,
  pedidoId: bigint,
  ahora: Date = new Date(),
): Promise<number> {
  const fecha = obtenerFechaHoraLima(ahora).fechaIso; // YYYY-MM-DD, día Lima

  const filas = await tx.$queryRaw<Array<{ ultimo: number }>>`
    INSERT INTO "contador_diario" ("fecha", "ultimo")
    VALUES (${fecha}::date, 1)
    ON CONFLICT ("fecha") DO UPDATE SET "ultimo" = "contador_diario"."ultimo" + 1
    RETURNING "ultimo"`;
  const numero = Number(filas[0].ultimo);

  const { count } = await tx.pedido.updateMany({
    where: { id: pedidoId, numero_dia: null },
    data: { numero_dia: numero, fecha_dia: new Date(`${fecha}T00:00:00.000Z`) },
  });
  if (count !== 1) {
    throw new ConflictException({
      codigo: 'NUMERO_DIA_YA_ASIGNADO',
      mensaje: 'El pedido ya tiene número del día',
    });
  }
  return numero;
}

/** Estados de un pedido que ya pasó por cocina: si no tiene número del día, se le da el que le tocaba. */
export const ESTADOS_CON_NUMERO_DIA = ['PREPARANDO', 'PREP', 'LISTO', 'EN_CAMINO', 'RUTA', 'ENTREGADO'];

/**
 * Da número del día a un pedido que avanzó sin pasar por la pantalla de cocina (por ejemplo, entregado desde Caja
 * cuando nadie tenía Cocina abierta: el número solo se asignaba al crear la comanda). El día es el de su creación.
 * Idempotente y sin error: si ya tiene número, o lo toma otra transacción a la vez, devuelve null.
 */
export async function asegurarNumeroDia(
  prisma: Pick<PrismaService, 'pedido' | '$transaction'>,
  pedidoId: bigint,
  instante?: Date | null,
): Promise<number | null> {
  const p = await prisma.pedido.findUnique({ where: { id: pedidoId }, select: { numero_dia: true, estado: true, creado_en: true } });
  if (!p || p.numero_dia != null || !ESTADOS_CON_NUMERO_DIA.includes(String(p.estado))) return null;
  try {
    return await prisma.$transaction((tx) => asignarNumeroDia(tx, pedidoId, instante ?? p.creado_en ?? new Date()));
  } catch (e: any) {
    if (e?.response?.codigo === 'NUMERO_DIA_YA_ASIGNADO') return null;
    throw e;
  }
}
