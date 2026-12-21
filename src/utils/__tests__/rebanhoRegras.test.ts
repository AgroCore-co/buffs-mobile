import {
  calcularDose,
  textoConta,
  prefixoMaisComum,
  casarTag,
  idadeTexto,
  diasDesde,
  pesagemAntiga,
  situacaoRetorno,
  diaDoRetorno,
  primeiroDiaRetorno,
  motivoBaixa,
  DETALHE_BAIXA_MAX,
  RegraDose,
} from '../rebanhoRegras';

const porPeso: RegraDose = { tipo: 'porPeso', quantidade: 1, cadaKg: 50, unidade: 'ml' };
const faixas: RegraDose = {
  tipo: 'faixas',
  unidade: 'ml',
  faixas: [
    { de: 100, ate: 150, quantidade: 3 },
    { de: 151, ate: 200, quantidade: 4 },
  ],
};
const agora = new Date(2026, 11, 20, 15, 0, 0);

describe('dose', () => {
  it('porPeso', () => {
    expect(calcularDose(porPeso, 182)).toBe(3.6);
    expect(calcularDose(porPeso, null)).toBeNull();
  });
  it('min e max', () => {
    expect(calcularDose({ ...porPeso, min: 5 }, 182)).toBe(5);
    expect(calcularDose({ ...porPeso, max: 2 }, 182)).toBe(2);
  });
  it('fixa ignora peso', () => {
    const r: RegraDose = { tipo: 'fixa', quantidade: 2, unidade: 'ml' };
    expect(calcularDose(r, null)).toBe(2);
    expect(calcularDose(r, 500)).toBe(2);
  });
  it('faixas', () => {
    expect(calcularDose(faixas, 150)).toBe(3);
    expect(calcularDose(faixas, 151)).toBe(4);
    expect(calcularDose(faixas, 90)).toBeNull();
    expect(calcularDose(faixas, null)).toBeNull();
  });
  it('textoConta', () => {
    expect(textoConta(porPeso, 182)).toBe('182 ÷ 50 × 1 = 3,6 ml');
    expect(textoConta(faixas, 150)).toBe('3 ml');
  });
});

describe('tags', () => {
  it('prefixoMaisComum', () => {
    expect(prefixoMaisComum(['IZ-1', 'IZ-2', 'B-3'])).toBe('IZ');
    expect(prefixoMaisComum(['B-1', 'A-2'])).toBe('A');
    expect(prefixoMaisComum([])).toBe('');
  });
  it('casarTag', () => {
    expect(casarTag('104', 'IZ', ['IZ-104', 'B-104', 'IZ-1040'])).toEqual(['IZ-104', 'B-104']);
    expect(casarTag('IZ-104', 'IZ', ['IZ-104', 'B-104'])).toEqual(['IZ-104']);
    expect(casarTag('iz 104', 'IZ', ['IZ-104', 'B-104'])).toEqual(['IZ-104']);
    expect(casarTag('0104', 'IZ', ['IZ-104'])).toEqual(['IZ-104']);
    expect(casarTag('104A', 'IZ', ['IZ-104A', 'IZ-104'])).toEqual(['IZ-104A']);
  });
});

describe('datas', () => {
  it('idadeTexto', () => {
    expect(idadeTexto(null, agora)).toBeNull();
    expect(idadeTexto('lixo', agora)).toBeNull();
    expect(idadeTexto('2026-12-10', agora)).toBe('10 dias');
    expect(idadeTexto('2026-11-20', agora)).toBe('1 mês');
    expect(idadeTexto('2026-10-20', agora)).toBe('2 meses');
    expect(idadeTexto('2025-12-21', agora)).toBe('11 meses');
    expect(idadeTexto('2025-12-20', agora)).toBe('1 ano');
    expect(idadeTexto('2020-12-20', agora)).toBe('6 anos');
  });
  it('diasDesde e pesagemAntiga', () => {
    expect(diasDesde(null, agora)).toBeNull();
    expect(diasDesde('2026-12-10', agora)).toBe(10);
    expect(pesagemAntiga(null)).toBe(true);
    expect(pesagemAntiga(59)).toBe(false);
    expect(pesagemAntiga(60)).toBe(true);
  });
  it('situacaoRetorno', () => {
    expect(situacaoRetorno('2026-12-19', agora)).toBe('atrasado');
    expect(situacaoRetorno('2026-12-20', agora)).toBe('hoje');
    expect(situacaoRetorno('2026-12-21', agora)).toBe('proximo');
    expect(situacaoRetorno('2026-12-27', agora)).toBe('proximo');
    expect(situacaoRetorno('2026-12-28', agora)).toBe('depois');
  });
  it('situacaoRetorno com o instante do meio-dia local (como o app grava e o servidor devolve)', () => {
    const meioDia = (d: number) => new Date(2026, 11, d, 12, 0, 0).toISOString();
    expect(situacaoRetorno(meioDia(19), agora)).toBe('atrasado');
    expect(situacaoRetorno(meioDia(20), agora)).toBe('hoje');
    expect(situacaoRetorno(meioDia(21), agora)).toBe('proximo');
    expect(situacaoRetorno(meioDia(27), agora)).toBe('proximo');
    expect(situacaoRetorno(meioDia(28), agora)).toBe('depois');
    // formato do servidor (timestamptz em UTC), já normalizado pelos extras
    const servidor = new Date(2026, 11, 21, 12, 0, 0).toISOString().replace('T', ' ').replace(/\.000Z$/, '+00');
    expect(situacaoRetorno(servidor, agora)).toBe('proximo');
  });
});

describe('dia do retorno', () => {
  it('primeiroDiaRetorno é amanhã (o servidor exige retorno depois da aplicação)', () => {
    expect(primeiroDiaRetorno(agora)).toBe('2026-12-21');
    expect(primeiroDiaRetorno(new Date(2026, 11, 31, 23, 30))).toBe('2027-01-01');
  });
  it('diaDoRetorno nunca fica antes de amanhã', () => {
    // picker confirmado sem mexer devolve "agora"
    expect(diaDoRetorno(agora.toISOString(), agora)).toBe('2026-12-21');
    expect(diaDoRetorno(new Date(2026, 11, 10, 0, 0).toISOString(), agora)).toBe('2026-12-21');
    // às 23:30, hoje ainda vira amanhã
    const noite = new Date(2026, 11, 20, 23, 30);
    expect(diaDoRetorno(new Date(2026, 11, 20, 0, 0).toISOString(), noite)).toBe('2026-12-21');
    expect(diaDoRetorno(new Date(2026, 11, 27, 0, 0).toISOString(), agora)).toBe('2026-12-27');
  });
});

describe('motivoBaixa', () => {
  it('junta e corta', () => {
    expect(motivoBaixa('Morte', 'picada de cobra')).toBe('Morte — picada de cobra');
    expect(motivoBaixa('Venda', 'x'.repeat(400))).toHaveLength(100);
  });
  it('cabe em motivo_inativo varchar(100) e o detalhe máximo cabe inteiro no motivo mais longo', () => {
    expect(DETALHE_BAIXA_MAX).toBe(89);
    const m = motivoBaixa('Descarte', 'y'.repeat(DETALHE_BAIXA_MAX));
    expect(m).toHaveLength(100);
    expect(m.endsWith('y'.repeat(DETALHE_BAIXA_MAX))).toBe(true);
  });
});
