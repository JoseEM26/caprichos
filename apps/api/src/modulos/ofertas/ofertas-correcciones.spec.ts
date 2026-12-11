jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class { emitirAdmin() {} } }));

import { Test } from '@nestjs/testing';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { OfertasService } from './ofertas.service';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { RedisService } from '../../comun/redis/redis.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { EventosGateway } from '../../comun/socket/eventos.gateway';
import { errorHorarioOferta, estaVigente } from './ofertas.util';
import { promoEnvioGratisVigente } from './envio-gratis-promo';

const hora = (h: string) => new Date(`1970-01-01T${h}:00.000Z`);
// Lima = UTC-5. Viernes 6 nov 2026 y sábado 7 nov.
const lima = (iso: string) => new Date(`${iso}-05:00`);

describe('estaVigente: archivada y ventana nocturna', () => {
  const base = { activo: true, dias: [] as number[], canales: ['CARTA'] };

  it('una oferta archivada nunca es vigente aunque activo=true', () => {
    expect(estaVigente({ ...base, archivada: true }, 'CARTA', lima('2026-11-06T12:00:00'))).toBe(false);
    expect(estaVigente({ ...base, archivada: false }, 'CARTA', lima('2026-11-06T12:00:00'))).toBe(true);
  });

  it('ventana normal 10:00-14:00: borde inclusivo/exclusivo', () => {
    const o = { ...base, hora_desde: hora('10:00'), hora_hasta: hora('14:00') };
    expect(estaVigente(o, 'CARTA', lima('2026-11-06T10:00:00'))).toBe(true);
    expect(estaVigente(o, 'CARTA', lima('2026-11-06T14:00:00'))).toBe(false);
  });

  it('ventana nocturna 22:00-02:00 vale de 22:00 a 24:00 y de 00:00 a 02:00 (exclusiva)', () => {
    const o = { ...base, hora_desde: hora('22:00'), hora_hasta: hora('02:00') };
    expect(estaVigente(o, 'CARTA', lima('2026-11-06T22:00:00'))).toBe(true);
    expect(estaVigente(o, 'CARTA', lima('2026-11-06T23:59:00'))).toBe(true);
    expect(estaVigente(o, 'CARTA', lima('2026-11-07T00:00:00'))).toBe(true);
    expect(estaVigente(o, 'CARTA', lima('2026-11-07T01:59:00'))).toBe(true);
    expect(estaVigente(o, 'CARTA', lima('2026-11-07T02:00:00'))).toBe(false);
    expect(estaVigente(o, 'CARTA', lima('2026-11-06T21:59:00'))).toBe(false);
  });

  it('la madrugada cuenta con el día en que empezó la ventana (solo viernes = 5)', () => {
    const o = { ...base, dias: [5], hora_desde: hora('22:00'), hora_hasta: hora('02:00') };
    expect(estaVigente(o, 'CARTA', lima('2026-11-06T23:00:00'))).toBe(true); // viernes noche
    expect(estaVigente(o, 'CARTA', lima('2026-11-07T01:00:00'))).toBe(true); // sábado madrugada = viernes
    expect(estaVigente(o, 'CARTA', lima('2026-11-06T01:00:00'))).toBe(false); // viernes madrugada = jueves
    expect(estaVigente(o, 'CARTA', lima('2026-11-07T23:00:00'))).toBe(false); // sábado noche
  });

  it('fecha_hasta inclusiva: la madrugada siguiente a la última noche aún vale', () => {
    const o = { ...base, fecha_hasta: '2026-11-06', hora_desde: hora('22:00'), hora_hasta: hora('02:00') };
    expect(estaVigente(o, 'CARTA', lima('2026-11-07T01:00:00'))).toBe(true);
    expect(estaVigente(o, 'CARTA', lima('2026-11-07T23:00:00'))).toBe(false);
  });

  it('errorHorarioOferta: formato inválido e iguales fallan; nocturna y vacío pasan', () => {
    expect(errorHorarioOferta('25:00', '02:00')).not.toBeNull();
    expect(errorHorarioOferta('abc', null)).not.toBeNull();
    expect(errorHorarioOferta('10:00', '10:00')).not.toBeNull();
    expect(errorHorarioOferta('22:00', '02:00')).toBeNull();
    expect(errorHorarioOferta(null, null)).toBeNull();
  });
});

describe('promoEnvioGratisVigente: sigue con las siguientes si la primera no cumple el mínimo', () => {
  const o = (id: bigint, min: number | null) => ({
    id: BigInt(id), nombre: `P${id}`, tipo: 'ENVIO_GRATIS', activo: true, orden: Number(id), dias: [], hora_desde: null, hora_hasta: null,
    fecha_desde: null, fecha_hasta: null, canales: ['CARTA'], limite_usos: null, usos_actuales: 0,
    compra_minima: min === null ? null : new Prisma.Decimal(min),
  });
  const prisma = { oferta: { findMany: jest.fn().mockResolvedValue([o(1n, 50), o(2n, null)]) } } as any;

  it('A (mínimo 50) no cumple con 30 -> aplica B', async () => {
    const p = await promoEnvioGratisVigente(prisma, 'CARTA', lima('2026-11-06T12:00:00'), 'DELIVERY', 30);
    expect(p?.id).toBe('2');
  });
  it('con 60 gana A (primera por orden)', async () => {
    const p = await promoEnvioGratisVigente(prisma, 'CARTA', lima('2026-11-06T12:00:00'), 'DELIVERY', 60);
    expect(p?.id).toBe('1');
  });
});

describe('OfertasService: correcciones', () => {
  let service: OfertasService;
  let prismaMock: any;

  beforeEach(async () => {
    prismaMock = {
      oferta: { findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), update: jest.fn(), create: jest.fn() },
      producto: { findMany: jest.fn().mockResolvedValue([]), update: jest.fn() },
      reglaAcumulacion: { upsert: jest.fn() },
      parametro: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn().mockImplementation(async (cb: any) => cb(prismaMock)),
    };
    const module = await Test.createTestingModule({
      providers: [
        OfertasService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: RedisService, useValue: { obtenerCliente: () => ({}) } },
        { provide: AuditoriaService, useValue: { registrar: jest.fn() } },
        { provide: EventosGateway, useValue: { emitirAdmin: jest.fn() } },
      ],
    }).compile();
    service = module.get(OfertasService);
  });

  it('no activa una oferta archivada (409) y no escribe', async () => {
    prismaMock.oferta.findUnique.mockResolvedValue({ archivada: true });
    await expect(service.cambiarEstadoOferta('1', true)).rejects.toBeInstanceOf(ConflictException);
    expect(prismaMock.oferta.update).not.toHaveBeenCalled();
  });

  it('PATCH parcial sin tipo: descuentoValor 150 sobre un descuento PORCENTAJE guardado se rechaza', async () => {
    prismaMock.oferta.findUnique.mockResolvedValue({ id: 1n, tipo: 'DESCUENTO', nombre: 'X', descuento_tipo: 'PORCENTAJE' });
    await expect(service.actualizarOferta('1', { descuentoValor: 150 } as any)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('PATCH que solo cambia el tipo a PORCENTAJE con un valor guardado de 150 se rechaza', async () => {
    prismaMock.oferta.findUnique.mockResolvedValue({
      id: 1n, tipo: 'DESCUENTO', nombre: 'X', descuento_tipo: 'MONTO', descuento_valor: new Prisma.Decimal(150),
    });
    await expect(service.actualizarOferta('1', { descuentoTipo: 'PORCENTAJE' } as any)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('actualizar con desde == hasta se rechaza (HORARIO_INVALIDO)', async () => {
    prismaMock.oferta.findUnique.mockResolvedValue({ id: 1n, tipo: 'DESCUENTO', nombre: 'X', descuento_tipo: 'MONTO' });
    await expect(service.actualizarOferta('1', { horaDesde: '10:00', horaHasta: '10:00' } as any)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('porcentaje guardado > 100 nunca descuenta más del 100 % (defensa en el cálculo)', async () => {
    prismaMock.reglaAcumulacion.upsert.mockResolvedValue({ id: 1, cupon_con_descuento: false });
    prismaMock.oferta.findMany.mockResolvedValueOnce([
      { id: 1n, tipo: 'DESCUENTO', nombre: 'Mal', descuento_tipo: 'PORCENTAJE', descuento_valor: new Prisma.Decimal(150), alcance_producto_id: null,
        compra_minima: null, dias: [], hora_desde: null, hora_hasta: null, fecha_desde: null, fecha_hasta: null, canales: ['CARTA'],
        limite_usos: null, usos_actuales: 0, activo: true },
    ]);
    const r = await service.calcularDescuentosParaPedido({
      subtotal: 10, lineas: [{ productoId: 20n, cantidad: 1, subtotal: 10, precioUnitario: 10 }], canal: 'CARTA',
    });
    expect(r.descuentoTotal).toBe(10);
  });

  it('promo + cupón acumulados no pasan de las líneas elegibles (combo S/40 no cuenta)', async () => {
    prismaMock.reglaAcumulacion.upsert.mockResolvedValue({ id: 1, cupon_con_descuento: true });
    prismaMock.oferta.findMany
      .mockResolvedValueOnce([
        { id: 1n, tipo: 'DESCUENTO', nombre: 'S/50 toda la carta', descuento_tipo: 'MONTO', descuento_valor: new Prisma.Decimal(50), alcance_producto_id: null,
          compra_minima: null, dias: [], hora_desde: null, hora_hasta: null, fecha_desde: null, fecha_hasta: null, canales: ['CARTA'],
          limite_usos: null, usos_actuales: 0, activo: true },
      ])
      .mockResolvedValueOnce([{ alcance_producto_id: 10n }]); // 10 es el producto del combo
    jest.spyOn(service, 'validarCuponParaCarta').mockResolvedValue({
      cupon: { id: '5', emitidoId: null, codigoBase: 'X20', tipo: 'MONTO', valor: 20, descuentoCalculado: 20, canales: [], mediosPago: [], envioGratis: false },
    } as any);
    const r = await service.calcularDescuentosParaPedido({
      subtotal: 50, cuponCodigo: 'X20', canal: 'CARTA',
      lineas: [
        { productoId: 10n, cantidad: 1, subtotal: 40, precioUnitario: 40 },
        { productoId: 20n, cantidad: 1, subtotal: 10, precioUnitario: 10 },
      ],
    });
    expect(r.descuentoTotal).toBe(10);
  });
});
