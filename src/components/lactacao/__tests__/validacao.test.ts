import { validarOrdenha } from '../validacao';

describe('validarOrdenha', () => {
  it('aceita vírgula', () => {
    expect(validarOrdenha('8,5', '')).toEqual({ ok: true, litros: 8.5 });
  });
  it('zero', () => {
    expect(validarOrdenha('0', '')).toEqual({ ok: false, erro: 'zero' });
  });
  it('texto', () => {
    expect(validarOrdenha('abc', '')).toEqual({ ok: false, erro: 'numeroInvalido' });
  });
  it('duas vírgulas', () => {
    expect(validarOrdenha('12,5,3', '')).toEqual({ ok: false, erro: 'numeroInvalido' });
  });
  it('ocorrência com 51 caracteres', () => {
    expect(validarOrdenha('8', 'a'.repeat(51))).toEqual({ ok: false, erro: 'ocorrenciaLonga' });
  });
  it('ocorrência com 50 caracteres', () => {
    expect(validarOrdenha('8', 'a'.repeat(50))).toEqual({ ok: true, litros: 8 });
  });
});
