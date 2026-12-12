import { describe, expect, it } from 'vitest';
import { validarTamanos } from '../editorOpcionesTipos';

const tam = (nombre: string, activo: boolean) => ({ tamanoValorId: nombre, nombre, precio: 10, unidades: 1, activo });

describe('validarTamanos: producto sin tamaño', () => {
  it('permite que todos los tamaños estén ocultos (precio único)', () => {
    expect(validarTamanos([tam('White', false), tam('Pink', false)] as never)).toBeNull();
  });
  it('permite una lista vacía', () => {
    expect(validarTamanos([])).toBeNull();
  });
  it('sigue rechazando precio negativo o nombre repetido', () => {
    expect(validarTamanos([{ ...tam('A', true), precio: -1 }] as never)).toMatch(/precio/i);
    expect(validarTamanos([tam('A', true), tam('a', false)] as never)).toMatch(/repetido/);
  });
});
