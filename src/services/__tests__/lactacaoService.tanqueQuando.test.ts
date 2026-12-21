jest.mock('../../database/db', () => require('../../test-utils/sqliteDb'));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn() }));
jest.mock('../../lib/apiClient', () => ({ apiFetch: jest.fn() }));

import i18next from 'i18next';
import ptLactacao from '../../i18n/locales/pt-BR/lactacao.json';
import { execute } from '../../database/db';
import { resetarBanco } from '../../test-utils/sqliteDb';
import { getProducaoDiariaHistorico, getUltimoTanque } from '../lactacaoService';
import { quandoRegistro } from '../../components/lactacao/textos';
import { normalizarDataHora } from '../../utils/lactacaoRegras';

// Fuso dos testes: America/Sao_Paulo (jest.globalSetup.js).
const agora = new Date(2026, 11, 20, 18, 30); // 20/12/2026 18h30

let t: any;
beforeAll(async () => {
  const inst = i18next.createInstance();
  await inst.init({
    lng: 'pt-BR', ns: ['lactacao'], defaultNS: 'lactacao',
    resources: { 'pt-BR': { lactacao: ptLactacao } }, interpolation: { escapeValue: false },
  });
  t = inst.getFixedT('pt-BR', 'lactacao');
});
beforeEach(() => resetarBanco());

const gravar = (id: string, dtRegistro: string, createdAt: string) =>
  execute(
    `INSERT INTO producao_diaria (id, propriedadeId, quantidade, dtRegistro, observacao, createdAt)
     VALUES (?, 'p1', 100, ?, NULL, ?)`,
    [id, dtRegistro, createdAt],
  );

describe('quando do tanque com as formas reais de data', () => {
  it('"YYYY-MM-DD" é o dia local, sem hora (não vira "ontem às 21h")', async () => {
    await gravar('a', '2026-12-20', '2026-12-20T21:00:00.000Z');
    const u = await getUltimoTanque('p1');
    expect(quandoRegistro(u!.dtRegistro, agora, t)).toBe('hoje');
  });

  it('instante do servidor normalizado (como o pull grava) mostra a hora local', async () => {
    // 18h em São Paulo = 21h UTC, no formato que o servidor manda
    await gravar('b', normalizarDataHora('2026-12-20 21:00:00+00'), '2026-12-20T21:00:00.000Z');
    const u = await getUltimoTanque('p1');
    expect(quandoRegistro(u!.dtRegistro, agora, t)).toBe('hoje às 18h');
  });

  it('dia sem hora do servidor (meia-noite local em UTC) mostra só o dia', async () => {
    await gravar('c', normalizarDataHora('2026-12-19 03:00:00+00'), '2026-12-19T03:00:00.000Z');
    const u = await getUltimoTanque('p1');
    expect(quandoRegistro(u!.dtRegistro, agora, t)).toBe('ontem');
  });
});

describe('histórico do tanque por dia local', () => {
  it('tanque às 22h locais fica no próprio dia, não no dia UTC seguinte', async () => {
    await gravar('d', '2026-12-21T01:00:00.000Z', '2026-12-21T01:00:00.000Z'); // 20/12 22h local
    await gravar('e', '2026-12-19', '2026-12-19T12:00:00.000Z');
    const h = await getProducaoDiariaHistorico('p1');
    expect(h.map((p) => p.dtRegistro)).toEqual(['2026-12-19', '2026-12-20']);
    expect(h[1].label).toBe('20/12');
  });
});
