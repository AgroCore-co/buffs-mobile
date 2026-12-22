jest.mock('../../database/db', () => require('../../test-utils/sqliteDb'));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn() }));
jest.mock('../../lib/apiClient', () => ({ apiFetch: jest.fn() }));

import { execute } from '../../database/db';
import { resetarBanco } from '../../test-utils/sqliteDb';
import { diaLocal, normalizarDataHora } from '../../utils/lactacaoRegras';
import { upsertBatch } from '../syncService';
import {
  contarOrdenha,
  listarFeitasAgora,
  listarOrdenha,
  FiltroOrdenha,
} from '../ordenhaListaService';

const P = 'p1';
const agora = new Date('2026-12-17T07:10:00-03:00');

const bufala = (
  id: string,
  brinco: string,
  nome: string | null,
  extra: { prop?: string; status?: number | null; deletedAt?: string | null } = {},
) =>
  execute(
    `INSERT INTO bufalos (id, propriedadeId, brinco, sexo, status, updatedAt, deletedAt, _synced, _raw)
     VALUES (?, ?, ?, 'F', ?, '2026-01-01', ?, 1, ?)`,
    [
      id,
      extra.prop ?? P,
      brinco,
      extra.status === undefined ? 1 : extra.status,
      extra.deletedAt ?? null,
      JSON.stringify({ idBufalo: id, brinco, nome }),
    ],
  );

const ciclo = (
  id: string,
  idBufala: string,
  status: string,
  raw: Record<string, any>,
  prop = P,
) =>
  execute(
    `INSERT INTO ciclos_lactacao (id, propriedadeId, idBufala, status, updatedAt, deletedAt, _synced, _raw)
     VALUES (?, ?, ?, ?, '2026-01-01', NULL, 1, ?)`,
    [id, prop, idBufala, status, JSON.stringify({ idCicloLactacao: id, idBufala, status, ...raw })],
  );

const ordenha = (
  id: string,
  idCiclo: string,
  idBufala: string,
  dt: string,
  periodo: string,
  qt = 6,
  extra: { deletedAt?: string; ocorrencia?: string } = {},
) =>
  execute(
    `INSERT INTO ordenhas (id, propriedadeId, bufaloId, idCicloLactacao, dtOrdenha, dia, periodo, qtOrdenha, updatedAt, deletedAt, _synced, _raw)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, '2026-12-17', ?, 1, ?)`,
    [
      id,
      P,
      idBufala,
      idCiclo,
      normalizarDataHora(dt),
      diaLocal(dt),
      periodo,
      qt,
      extra.deletedAt ?? null,
      JSON.stringify({ id, dtOrdenha: dt, periodo, qtOrdenha: qt, ocorrencia: extra.ocorrencia ?? '' }),
    ],
  );

/** Fazenda de exemplo. */
async function montarFazenda() {
  // 4 em lactação
  await bufala('b1', 'IZ-101', 'Aurora');
  await bufala('b2', 'IZ-102', 'Bela');
  await bufala('b3', 'IZ-103', 'Celeste');
  await bufala('b4', 'IZ-104', 'Mimosa');
  await ciclo('c1', 'b1', 'Em Lactação', { dtParto: '2026-10-01 03:00:00+00', numeroCiclo: 3, dtSecagemPrevista: '2027-07-01 03:00:00+00' });
  await ciclo('c2', 'b2', 'Em Lactação', { dtParto: '2026-09-01', cicloAtual: 2, dtSecagemPrevista: '2027-06-01' });
  // Celeste: perto de secar (dentro de 30 dias)
  await ciclo('c3', 'b3', 'Em Lactação', { dtParto: '2026-02-01', numero_ciclo: 4, dtSecagemPrevista: '2027-01-05 03:00:00+00' });
  await ciclo('c4', 'b4', 'Em Lactação', { dtParto: '2026-11-01', numeroCiclo: 1, dtSecagemPrevista: '2027-08-01' });
  // Aurora já teve um ciclo seco antigo (voltou a lactar)
  await ciclo('c1-old', 'b1', 'Seca', { dtParto: '2025-01-01', numeroCiclo: 2, dtSecagemReal: '2025-10-01' });

  // 1 seca que já teve outro ciclo (os dois secos)
  await bufala('b5', 'IZ-105', 'Dália');
  await ciclo('c5-old', 'b5', 'Seca', { dtParto: '2024-01-10', numeroCiclo: 1, dtSecagemReal: '2024-11-01' });
  await ciclo('c5', 'b5', 'seco', { dtParto: '2025-12-01 03:00:00+00', numeroCiclo: 2, dtSecagemReal: '2026-10-01 03:00:00+00' });

  // outra propriedade e inativa
  await bufala('bx', 'IZ-104X', 'Mimosinha', { prop: 'p2' });
  await ciclo('cx', 'bx', 'Em Lactação', { dtParto: '2026-10-01' }, 'p2');
  await bufala('b6', 'IZ-106', 'Mimosa Velha', { status: 0 });
  await ciclo('c6', 'b6', 'Em Lactação', { dtParto: '2026-10-01' });
}

const listar = (filtro: FiltroOrdenha, extra: { busca?: string; offset?: number; limite?: number } = {}) =>
  listarOrdenha({ propriedadeId: P, filtro, offset: 0, agora, ...extra });

const brincos = (r: { itens: { brinco: string }[] }) => r.itens.map((l) => l.brinco);

beforeEach(async () => {
  resetarBanco();
  await montarFazenda();
});

describe('listarOrdenha', () => {
  it('falta exclui quem já tem ordenha hoje no turno M', async () => {
    await ordenha('o1', 'c2', 'b2', '2026-12-17T06:30:00-03:00', 'M', 7.5, { ocorrencia: 'Mastite leve' });
    const falta = await listar('falta');
    expect(brincos(falta)).not.toContain('IZ-102');
    expect(falta.itens.every((l) => l.situacao !== 'feita')).toBe(true);

    const feitas = await listar('feitas');
    expect(brincos(feitas)).toEqual(['IZ-102']);
    const l = feitas.itens[0];
    expect(l.situacao).toBe('feita');
    expect(l.ordenhaDoTurno).toEqual({
      id: 'o1',
      litros: 7.5,
      dtOrdenha: normalizarDataHora('2026-12-17T06:30:00-03:00'),
      periodo: 'M',
      ocorrencia: 'Mastite leve',
    });
    expect(l.ultimaOrdenha?.id).toBe('o1');
  });

  it('ordenha de ontem ou da tarde não conta como feita agora', async () => {
    await ordenha('o1', 'c1', 'b1', '2026-12-16T06:30:00-03:00', 'M');
    await ordenha('o2', 'c2', 'b2', '2026-12-17T06:30:00-03:00', 'T');
    await ordenha('o3', 'c4', 'b4', '2026-12-17T06:30:00-03:00', 'M', 5, { deletedAt: '2026-12-17' });
    const falta = await listar('falta');
    expect(brincos(falta)).toEqual(expect.arrayContaining(['IZ-101', 'IZ-102', 'IZ-104']));
    expect((await listar('feitas')).itens).toHaveLength(0);
    const aurora = falta.itens.find((l) => l.brinco === 'IZ-101')!;
    expect(aurora.ordenhaDoTurno).toBeNull();
    expect(aurora.ultimaOrdenha?.id).toBe('o1');
    const mimosa = falta.itens.find((l) => l.brinco === 'IZ-104')!;
    expect(mimosa.ultimaOrdenha).toBeNull();
  });

  it("ordenha vinda do sync com '2026-12-17 03:00:00+00' conta como hoje", async () => {
    await upsertBatch('ordenhas', [
      {
        id: 'os',
        idPropriedade: P,
        idBufala: 'b1',
        idCicloLactacao: 'c1',
        dtOrdenha: '2026-12-17 03:00:00+00',
        qtOrdenha: '8.25',
        periodo: 'M',
        ocorrencia: null,
        updatedAt: '2026-12-17T03:00:00.000Z',
      },
    ]);
    const feitas = await listar('feitas');
    expect(brincos(feitas)).toEqual(['IZ-101']);
    expect(feitas.itens[0].ordenhaDoTurno?.litros).toBe(8.25);
    expect(feitas.itens[0].ordenhaDoTurno?.ocorrencia).toBeNull();
    expect(brincos(await listar('falta'))).not.toContain('IZ-101');
  });

  it('perto de secar vem primeiro em falta', async () => {
    const falta = await listar('falta');
    expect(brincos(falta)).toEqual(['IZ-103', 'IZ-101', 'IZ-102', 'IZ-104']);
    expect(falta.itens[0].pertoDeSecar).toBe(true);
    expect(falta.itens[0].situacao).toBe('atencao');
    expect(falta.itens[1].situacao).toBe('falta');

    const perto = await listar('pertoDeSecar');
    expect(brincos(perto)).toEqual(['IZ-103']);
  });

  it('perto de secar ordena pela secagem prevista mais próxima e inclui atrasadas', async () => {
    await execute(
      `UPDATE ciclos_lactacao SET _raw = json_set(_raw, '$.dtSecagemPrevista', '2026-12-01') WHERE id = 'c4'`,
    );
    const perto = await listar('pertoDeSecar');
    expect(brincos(perto)).toEqual(['IZ-104', 'IZ-103']);
  });

  it('secas lista uma linha por búfala, sem ciclos antigos de quem voltou a lactar', async () => {
    const secas = await listar('secas');
    expect(secas.itens).toHaveLength(1);
    const d = secas.itens[0];
    expect(d.brinco).toBe('IZ-105');
    expect(d.idCiclo).toBe('c5');
    expect(d.numeroCiclo).toBe(2);
    expect(d.emLactacao).toBe(false);
    expect(d.situacao).toBe('seca');
    expect(d.pertoDeSecar).toBe(false);
  });

  it('secas ordena pela secagem mais recente', async () => {
    await bufala('b7', 'IZ-107', 'Estrela');
    await ciclo('c7', 'b7', 'Seca', { dtParto: '2025-01-01', dtSecagemReal: '2026-11-20' });
    expect(brincos(await listar('secas'))).toEqual(['IZ-107', 'IZ-105']);
  });

  it("aceita status 'Seca' e 'seco'", async () => {
    await bufala('b7', 'IZ-107', 'Estrela');
    await ciclo('c7', 'b7', 'Seca', { dtParto: '2025-01-01', dtSecagemReal: '2025-11-20' });
    await bufala('b8', 'IZ-108', 'Flor');
    await ciclo('c8', 'b8', 'seco', { dtParto: '2025-01-01', dtSecagemReal: '2025-11-10' });
    expect(brincos(await listar('secas')).sort()).toEqual(['IZ-105', 'IZ-107', 'IZ-108']);
  });

  it('dias de lactação param na secagem', async () => {
    const [d] = (await listar('secas')).itens;
    // 2025-12-01 -> 2026-10-01 = 304 dias
    expect(d.diasLactacao).toBe(304);
    const aurora = (await listar('falta')).itens.find((l) => l.brinco === 'IZ-101')!;
    // 2026-10-01 -> 2026-12-17 = 77 dias
    expect(aurora.diasLactacao).toBe(77);
    expect(aurora.numeroCiclo).toBe(3);
    expect(aurora.nome).toBe('Aurora');
    expect(aurora.emLactacao).toBe(true);
  });

  it('seca sem secagem real conta até a prevista; sem nenhuma fica sem número', async () => {
    await bufala('b7', 'IZ-107', 'Estrela');
    await ciclo('c7', 'b7', 'Seca', { dtParto: '2026-01-01', dtSecagemPrevista: '2026-11-01' });
    await bufala('b8', 'IZ-108', 'Flor');
    await ciclo('c8', 'b8', 'Seca', { dtParto: '2026-01-01' });
    const secas = (await listar('secas')).itens;
    const estrela = secas.find((l) => l.brinco === 'IZ-107')!;
    const flor = secas.find((l) => l.brinco === 'IZ-108')!;
    // 2026-01-01 -> 2026-11-01 = 304 dias (não até hoje)
    expect(estrela.diasLactacao).toBe(304);
    expect(flor.diasLactacao).toBeNull();
    expect(flor.situacao).toBe('seca');
  });

  it("busca por 'IZ-104', '104' e 'mimo' acha a Mimosa mesmo estando em Feitas", async () => {
    await ordenha('o4', 'c4', 'b4', '2026-12-17T07:00:00-03:00', 'M');
    for (const busca of ['IZ-104', '104', 'mimo', 'MIMO', 'iz104']) {
      const r = await listar('falta', { busca });
      expect(brincos(r)).toEqual(['IZ-104']);
      expect(r.itens[0].situacao).toBe('feita');
    }
  });

  it('busca junta em lactação e secas, ignorando o filtro, e ignora acentos', async () => {
    expect(brincos(await listar('feitas', { busca: 'IZ-10' }))).toEqual([
      'IZ-101',
      'IZ-102',
      'IZ-103',
      'IZ-104',
      'IZ-105',
    ]);
    expect(brincos(await listar('falta', { busca: 'dalia' }))).toEqual(['IZ-105']);
    expect(brincos(await listar('falta', { busca: 'DÁLIA' }))).toEqual(['IZ-105']);
    expect((await listar('falta', { busca: '%' })).itens).toHaveLength(0);
  });

  it('paginação: 45 búfalas → 20, 20, 5 com temMais true, true, false', async () => {
    resetarBanco();
    for (let i = 0; i < 45; i++) {
      const n = String(i).padStart(3, '0');
      await bufala(`b${n}`, `B-${n}`, null);
      await ciclo(`c${n}`, `b${n}`, 'Em Lactação', { dtParto: '2026-10-01' });
    }
    const p1 = await listar('falta', { offset: 0 });
    const p2 = await listar('falta', { offset: 20 });
    const p3 = await listar('falta', { offset: 40 });
    expect([p1.itens.length, p2.itens.length, p3.itens.length]).toEqual([20, 20, 5]);
    expect([p1.temMais, p2.temMais, p3.temMais]).toEqual([true, true, false]);
    const todos = [...brincos(p1), ...brincos(p2), ...brincos(p3)];
    expect(new Set(todos).size).toBe(45);
    expect(todos[0]).toBe('B-000');
    expect(todos[44]).toBe('B-044');
  });

  it('não vaza búfala de outra propriedade nem inativa', async () => {
    const tudo = [
      ...brincos(await listar('falta')),
      ...brincos(await listar('secas')),
      ...brincos(await listar('pertoDeSecar')),
      ...brincos(await listar('falta', { busca: 'mimo' })),
    ];
    expect(tudo).not.toContain('IZ-104X');
    expect(tudo).not.toContain('IZ-106');

    await execute(`UPDATE bufalos SET deletedAt = '2026-12-01' WHERE id = 'b2'`);
    expect(brincos(await listar('falta'))).not.toContain('IZ-102');
  });
});

describe('contarOrdenha', () => {
  it('contarOrdenha bate com os tamanhos das listas', async () => {
    await ordenha('o1', 'c2', 'b2', '2026-12-17T06:30:00-03:00', 'M');
    await ordenha('o3', 'c3', 'b3', '2026-12-17T06:40:00-03:00', 'M');
    const c = await contarOrdenha(P, agora);
    const tam = async (f: FiltroOrdenha) => (await listar(f, { limite: 100 })).itens.length;
    expect(c).toEqual({
      falta: await tam('falta'),
      feitas: await tam('feitas'),
      pertoDeSecar: await tam('pertoDeSecar'),
      secas: await tam('secas'),
      emLactacao: 4,
    });
    expect(c).toEqual({ falta: 2, feitas: 2, pertoDeSecar: 1, secas: 1, emLactacao: 4 });
  });
});

describe('listarFeitasAgora', () => {
  it('traz as 3 ordenhas mais recentes do turno, mais recente primeiro', async () => {
    await ordenha('o1', 'c1', 'b1', '2026-12-17T05:00:00-03:00', 'M');
    await ordenha('o2', 'c2', 'b2', '2026-12-17 09:30:00+00', 'M'); // 06:30 local
    await ordenha('o3', 'c3', 'b3', '2026-12-17T06:00:00-03:00', 'M');
    await ordenha('o4', 'c4', 'b4', '2026-12-17T07:05:00-03:00', 'M');
    const r = await listarFeitasAgora(P, agora);
    expect(r.map((l) => l.brinco)).toEqual(['IZ-104', 'IZ-102', 'IZ-103']);
  });
});
