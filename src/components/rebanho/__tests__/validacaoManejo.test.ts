import { diferencaDoUltimo, validarDose, validarPeso } from '../validacaoManejo';

describe('validarPeso', () => {
  it('vazio e inválido', () => {
    expect(validarPeso('', null)).toEqual({ ok: false, erro: 'vazio' });
    expect(validarPeso('  ', null)).toEqual({ ok: false, erro: 'vazio' });
    expect(validarPeso('abc', null)).toEqual({ ok: false, erro: 'invalido' });
    expect(validarPeso('0', null)).toEqual({ ok: false, erro: 'invalido' });
  });
  it('aceita ponto e vírgula', () => {
    expect(validarPeso('526', null)).toEqual({ ok: true, valor: 526, estranho: false });
    expect(validarPeso('526,5', null)).toEqual({ ok: true, valor: 526.5, estranho: false });
  });
  it('estranho quando difere mais de 20% do último', () => {
    expect(validarPeso('526', 400)).toEqual({ ok: true, valor: 526, estranho: true });
    expect(validarPeso('480', 400)).toEqual({ ok: true, valor: 480, estranho: false });
    expect(validarPeso('300', 400)).toEqual({ ok: true, valor: 300, estranho: true });
  });
});

describe('validarDose', () => {
  it('casos', () => {
    expect(validarDose('3,6')).toEqual({ ok: true, valor: 3.6 });
    expect(validarDose('0')).toEqual({ ok: false, erro: 'invalido' });
    expect(validarDose('')).toEqual({ ok: false, erro: 'vazio' });
    expect(validarDose('x')).toEqual({ ok: false, erro: 'invalido' });
  });
});

describe('diferencaDoUltimo', () => {
  it('arredonda a 1 casa e dá null sem último', () => {
    expect(diferencaDoUltimo(526.5, 512)).toBe(14.5);
    expect(diferencaDoUltimo(500, 512)).toBe(-12);
    expect(diferencaDoUltimo(500, null)).toBeNull();
  });
});
