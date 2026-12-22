import { lerNumero, formatarLitros } from '../numero';

describe('numero', () => {
  it('lerNumero', () => {
    expect(lerNumero('12,5')).toBe(12.5);
    expect(lerNumero('12.5')).toBe(12.5);
    expect(lerNumero(' 8 ')).toBe(8);
    expect(lerNumero('0')).toBe(0);
    expect(lerNumero('')).toBeNull();
    expect(lerNumero('abc')).toBeNull();
    expect(lerNumero('12,5,3')).toBeNull();
    expect(lerNumero('1.234,5')).toBeNull();
  });
  it('formatarLitros', () => {
    expect(formatarLitros(8.5)).toBe('8,5 L');
    expect(formatarLitros(11)).toBe('11 L');
    expect(formatarLitros(320)).toBe('320 L');
    expect(formatarLitros(8.25)).toBe('8,25 L');
  });
});
