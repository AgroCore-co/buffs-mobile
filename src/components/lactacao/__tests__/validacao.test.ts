import { validarOrdenha, validarTanque, validarColeta } from '../validacao';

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

describe('validarTanque', () => {
  it('410 ok', () => {
    expect(validarTanque('410', '')).toEqual({ ok: true, litros: 410 });
  });
  it('4,5,0 inválido', () => {
    expect(validarTanque('4,5,0', '')).toEqual({ ok: false, erro: 'numeroInvalido' });
  });
  it('zero', () => {
    expect(validarTanque('0', '')).toEqual({ ok: false, erro: 'zero' });
  });
  it('observação com 51 caracteres', () => {
    expect(validarTanque('410', 'a'.repeat(51))).toEqual({ ok: false, erro: 'obsLonga' });
  });
});

describe('validarColeta', () => {
  const base = { texto: '400', idIndustria: 'i1', passou: true, obs: '' };
  it('ok', () => {
    expect(validarColeta(base)).toEqual({ ok: true, litros: 400, idIndustria: 'i1', passou: true });
  });
  it('não passou também é ok', () => {
    expect(validarColeta({ ...base, passou: false })).toMatchObject({ ok: true, passou: false });
  });
  it('sem laticínio', () => {
    expect(validarColeta({ ...base, idIndustria: null })).toEqual({ ok: false, erro: 'semLaticinio' });
  });
  it('sem teste', () => {
    expect(validarColeta({ ...base, passou: null })).toEqual({ ok: false, erro: 'semTeste' });
  });
  it('número inválido', () => {
    expect(validarColeta({ ...base, texto: 'x' })).toEqual({ ok: false, erro: 'numeroInvalido' });
  });
  it('observação com 51 caracteres', () => {
    expect(validarColeta({ ...base, obs: 'a'.repeat(51) })).toEqual({ ok: false, erro: 'obsLonga' });
  });
});
