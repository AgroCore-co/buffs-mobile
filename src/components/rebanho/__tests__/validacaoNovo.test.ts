import { NOME_MAX, dataBaixaValida, nomeParaEnvio, pesagemAoNascer, validarNovo } from '../validacaoNovo';

describe('validarNovo', () => {
  const base = { brinco: 'IZ-105', sexo: 'F' as const, origem: 'nasceu' as const, maeId: 'm1' };
  it('aceita nasceu completo', () => expect(validarNovo(base)).toEqual({ ok: true }));
  it('brinco obrigatório e até 10', () => {
    expect(validarNovo({ ...base, brinco: '  ' })).toEqual({ ok: false, erro: 'brinco' });
    expect(validarNovo({ ...base, brinco: 'ABCDEFGHIJK' })).toEqual({ ok: false, erro: 'brinco' });
    expect(validarNovo({ ...base, brinco: 'ABCDEFGHIJ' })).toEqual({ ok: true });
  });
  it('sexo obrigatório', () => expect(validarNovo({ ...base, sexo: null })).toEqual({ ok: false, erro: 'sexo' }));
  it('mãe obrigatória só em nasceu', () => {
    expect(validarNovo({ ...base, maeId: null })).toEqual({ ok: false, erro: 'mae' });
    expect(validarNovo({ ...base, origem: 'comprado', maeId: null })).toEqual({ ok: true });
  });
  it('ordem: brinco, sexo, mãe', () => {
    expect(validarNovo({ brinco: '', sexo: null, origem: 'nasceu' })).toEqual({ ok: false, erro: 'brinco' });
    expect(validarNovo({ brinco: 'A', sexo: null, origem: 'nasceu' })).toEqual({ ok: false, erro: 'sexo' });
  });
});

describe('dataBaixaValida', () => {
  const hoje = new Date('2026-12-20T10:00:00-03:00');
  it('hoje e passado valem', () => {
    expect(dataBaixaValida(new Date('2026-12-20T23:00:00-03:00'), hoje)).toBe(true);
    expect(dataBaixaValida(new Date('2026-12-01T08:00:00-03:00'), hoje)).toBe(true);
  });
  it('amanhã não', () => expect(dataBaixaValida(new Date('2026-12-21T00:30:00-03:00'), hoje)).toBe(false));
});

describe('pesagemAoNascer', () => {
  it('sem peso não grava pesagem (escore sozinho é ignorado)', () => {
    expect(pesagemAoNascer('', null)).toEqual({ ok: true, pesagem: null });
    expect(pesagemAoNascer('  ', 3)).toEqual({ ok: true, pesagem: null });
  });
  it('peso exige escore (o servidor recusa pesagem sem os dois)', () => {
    expect(pesagemAoNascer('35', null)).toEqual({ ok: false, erro: 'escore' });
  });
  it('peso inválido', () => expect(pesagemAoNascer('abc', 3)).toEqual({ ok: false, erro: 'peso' }));
  it('peso e escore viram a pesagem', () =>
    expect(pesagemAoNascer('35,5', 4)).toEqual({ ok: true, pesagem: { peso: 35.5, escore: 4 } }));
});

describe('nomeParaEnvio', () => {
  it('sem nome vai a tag (o servidor exige nome)', () => {
    expect(nomeParaEnvio('', 'IZ-105')).toBe('IZ-105');
    expect(nomeParaEnvio('   ', ' IZ-105 ')).toBe('IZ-105');
  });
  it('com nome vai o nome, até 20 caracteres (varchar(20) no servidor)', () => {
    expect(NOME_MAX).toBe(20);
    expect(nomeParaEnvio(' Mimosa ', 'IZ-105')).toBe('Mimosa');
    expect(nomeParaEnvio('x'.repeat(30), 'IZ-105')).toHaveLength(20);
  });
});
