import { NOME_MAX, ajustarMaturidade, chaveCategoria, dataBaixaValida, erroDoParente, maturidadesDoSexo, nomeParaEnvio, pesagemAoNascer, validarNovo } from '../validacaoNovo';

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

describe('maturidade conforme o sexo', () => {
  it('fêmea não é touro e macho não é vaca', () => {
    expect(maturidadesDoSexo('F')).toEqual(['B', 'N', 'V']);
    expect(maturidadesDoSexo('M')).toEqual(['B', 'N', 'T']);
  });
  it('trocar o sexo só muda o adulto', () => {
    expect(ajustarMaturidade('T', 'F')).toBe('V');
    expect(ajustarMaturidade('V', 'M')).toBe('T');
    expect(ajustarMaturidade('N', 'M')).toBe('N');
  });
  it('nome da categoria no gênero certo', () => {
    expect(chaveCategoria('B', 'F')).toBe('v2.bezerra');
    expect(chaveCategoria('N', 'M')).toBe('v2.novilho');
    expect(chaveCategoria('N', 'F')).toBe('maturity.N');
  });
});

describe('chip lido para mãe ou pai', () => {
  it('só aceita animal ativo do sexo certo', () => {
    expect(erroDoParente({ sexo: 'F', ativo: true }, 'F')).toBeNull();
    expect(erroDoParente({ sexo: 'M', ativo: true }, 'M')).toBeNull();
    expect(erroDoParente({ sexo: 'M', ativo: true }, 'F')).toBe('chipNaoFemea');
    expect(erroDoParente({ sexo: 'F', ativo: true }, 'M')).toBe('chipNaoMacho');
    expect(erroDoParente({ sexo: 'F', ativo: false }, 'F')).toBe('chipSemAnimal');
    expect(erroDoParente(null, 'F')).toBe('chipSemAnimal');
  });
});
