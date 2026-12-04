jest.mock('../../../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));
import { IaHerramientasService } from '../ia-herramientas.service';

describe('IA herramientas: precios de promos y tope de la carta', () => {
  it('promocionesDeHoy devuelve solo los precios reales de cada oferta', async () => {
    const ofertasService: any = {
      listarOfertas: jest
        .fn()
        .mockResolvedValueOnce([
          { nombre: 'Combo Familiar', tipo: 'COMBO', vigenteAhora: true, categoriaNombre: 'Pizzas', combosPrecio: [{ tamanoNombre: 'Familiar', precio: 45 }] },
          { nombre: '2x1 Chicha', tipo: 'LLEVA_PAGA', vigenteAhora: true, lleva: 2, paga: 1, productoNombre: 'Chicha Morada' },
          { nombre: 'Dto 10', tipo: 'DESCUENTO', vigenteAhora: true, descuentoTipo: 'PORCENTAJE', descuentoValor: 10 },
        ])
        .mockResolvedValueOnce([]),
    };
    const servicio = new IaHerramientasService({} as any, undefined, ofertasService);

    const { vigentesHoy } = (await servicio.promocionesDeHoy()) as any;
    const [combo, dosxuno, descuento] = vigentesHoy;

    expect(combo.combosPrecio).toEqual([{ tamano: 'Familiar', precio: 45 }]);
    expect(combo.alcance).toBe('Pizzas');
    expect(dosxuno.lleva).toBe(2);
    expect(dosxuno.paga).toBe(1);
    expect(dosxuno).not.toHaveProperty('combosPrecio');
    expect(descuento.descuentoValor).toBe(10);
    expect(descuento).not.toHaveProperty('combosPrecio');
  });

  const cartaCon = (n: number) => [
    {
      nombre: 'Bebidas',
      productos: Array.from({ length: n }, (_, i) => ({ nombre: `Bebida ${i}`, precio: 5 + i, disponible: true })),
    },
  ];

  it('buscarEnCarta corta en 15 productos y avisa que hay más', async () => {
    const catalogo: any = { obtenerCarta: jest.fn().mockResolvedValue(cartaCon(20)) };
    const res: any = await new IaHerramientasService({} as any, catalogo).buscarEnCarta('bebida');

    expect(res.productos).toHaveLength(15);
    expect(res.total).toBe(15);
    expect(res.truncado).toBe(true);
    expect(res.nota).toContain('no inventes precios');
  });

  it('buscarEnCarta sin recorte no marca truncado', async () => {
    const catalogo: any = { obtenerCarta: jest.fn().mockResolvedValue(cartaCon(3)) };
    const res: any = await new IaHerramientasService({} as any, catalogo).buscarEnCarta('bebida');

    expect(res.total).toBe(3);
    expect(res.truncado).toBe(false);
  });
});
