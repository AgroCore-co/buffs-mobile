import i18next from 'i18next';
import ptLactacao from '../../../i18n/locales/pt-BR/lactacao.json';
import { quandoRegistro, textoLinha } from '../textos';
import type { LinhaOrdenha } from '../../../services/ordenhaListaService';

const agora = new Date(2026, 11, 17, 8, 0, 0); // 17/12/2026 08:00 (manhã)

let t: any;
beforeAll(async () => {
  const inst = i18next.createInstance();
  await inst.init({
    lng: 'pt-BR',
    ns: ['lactacao'],
    defaultNS: 'lactacao',
    resources: { 'pt-BR': { lactacao: ptLactacao } },
    interpolation: { escapeValue: false },
  });
  t = inst.getFixedT('pt-BR', 'lactacao');
});

const base: LinhaOrdenha = {
  idCiclo: 'c1', idBufala: 'b1', brinco: 'IZ-104', nome: 'Mimosa', numeroCiclo: 2,
  dtParto: '2026-08-19', dtSecagemPrevista: null, dtSecagemReal: null, emLactacao: true,
  diasLactacao: 120, pertoDeSecar: false, situacao: 'falta', ordenhaDoTurno: null,
  ultimaOrdenha: { id: 'o1', litros: 8.5, dtOrdenha: '2026-12-16T15:00:00', periodo: 'T', ocorrencia: null },
};

describe('textoLinha', () => {
  it('em falta: última ordenha e dias', () => {
    expect(textoLinha(base, agora, t)).toEqual({ abaixo: 'Ontem à tarde: 8,5 L', direita: '120 dias' });
  });
  it('perto de secar', () => {
    const l = { ...base, pertoDeSecar: true, situacao: 'atencao' as const, dtSecagemPrevista: '2026-12-20', diasLactacao: 295 };
    expect(textoLinha(l, agora, t).abaixo).toBe('Secar até 20/12');
  });
  it('feita: litros e hora', () => {
    const l = {
      ...base, situacao: 'feita' as const,
      ordenhaDoTurno: { id: 'o2', litros: 11, dtOrdenha: new Date(2026, 11, 17, 7, 5).toISOString(), periodo: 'M', ocorrencia: null },
    };
    expect(textoLinha(l, agora, t)).toEqual({ abaixo: 'Manhã: 11 L', direita: '11 L · 07:05', litros: '11 L', hora: '07:05' });
  });
  it('seca', () => {
    const l = { ...base, emLactacao: false, situacao: 'seca' as const, diasLactacao: 290, ultimaOrdenha: null };
    expect(textoLinha(l, agora, t).abaixo).toBe('Secou com 290 dias');
  });
  it('seca sem dias conhecidos: só "Secou"', () => {
    const l = { ...base, emLactacao: false, situacao: 'seca' as const, diasLactacao: null, ultimaOrdenha: null };
    expect(textoLinha(l, agora, t).abaixo).toBe('Secou');
  });
  it('sem nenhuma ordenha', () => {
    const l = { ...base, ultimaOrdenha: null };
    expect(textoLinha(l, agora, t).abaixo).toBe('Ainda sem ordenha');
  });
});

describe('quandoRegistro', () => {
  const noite = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();
  it('hoje, ontem e outra data, com a hora', () => {
    expect(quandoRegistro(noite(17, 7), agora, t)).toBe('hoje às 7h');
    expect(quandoRegistro(noite(16, 18), agora, t)).toBe('ontem às 18h');
    expect(quandoRegistro(noite(15, 18, 30), agora, t)).toBe('15/12 às 18h30');
  });
  it('meia-noite local (data sem hora, vinda do servidor) mostra só o dia', () => {
    expect(quandoRegistro(noite(16, 0), agora, t)).toBe('ontem');
    expect(quandoRegistro(noite(17, 0), agora, t)).toBe('hoje');
    expect(quandoRegistro(noite(10, 0), agora, t)).toBe('10/12');
    expect(quandoRegistro('2026-12-16 00:00:00+00', agora, t)).toBe('ontem');
  });
});
