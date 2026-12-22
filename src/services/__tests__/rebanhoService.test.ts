jest.mock('../../database/db', () => require('../../test-utils/sqliteDb'));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn() }));
jest.mock('../../lib/apiClient', () => ({ apiFetch: jest.fn() }));

import { execute } from '../../database/db';
import { resetarBanco } from '../../test-utils/sqliteDb';
import {
  animaisPorIds,
  animalDoChip,
  buscarPorTag,
  contarRetornosHoje,
  getAvisos,
  getFicha,
  listarRebanho,
  listarRemedios,
  listarRetornos,
  prefixoDaFazenda,
  racasMaisUsadas,
  sugestoesDaMae,
} from '../rebanhoService';

const P = 'p1';
const agora = new Date('2026-12-20T10:00:00-03:00');

const bufalo = (
  id: string,
  brinco: string,
  nome: string | null = null,
  x: { status?: number; microchip?: string; sexo?: string } = {},
) =>
  execute(
    `INSERT INTO bufalos (id, propriedadeId, brinco, nome, sexo, status, microchip, updatedAt, _synced, _raw)
     VALUES (?, ?, ?, ?, ?, ?, ?, '2026-01-01', 1, '{}')`,
    [id, P, brinco, nome, x.sexo ?? 'F', x.status ?? 1, x.microchip ?? null],
  );

const pesagem = (id: string, bufaloId: string, dt: string, peso: number, cc: number | null = null) =>
  execute(
    `INSERT INTO pesagens (id, propriedadeId, bufaloId, dtRegistro, peso, condicaoCorporal, updatedAt, _synced, _raw)
     VALUES (?, ?, ?, ?, ?, ?, '2026-01-01', 1, '{}')`,
    [id, P, bufaloId, dt, peso, cc],
  );

const medicamento = (id: string, nome: string, raw: Record<string, any> = {}) =>
  execute(
    `INSERT INTO medicamentos (id, propriedadeId, nome, updatedAt, _synced, _raw) VALUES (?, ?, ?, '2026-01-01', 1, ?)`,
    [id, P, nome, JSON.stringify({ medicacao: nome, ...raw })],
  );

const sanitario = (
  id: string,
  bufaloId: string,
  x: { dtAplicacao?: string; dtRetorno?: string | null; retorno?: number; med?: string; doenca?: string },
) =>
  execute(
    `INSERT INTO eventos_sanitarios (id, propriedadeId, bufaloId, dtAplicacao, dtRetorno, necessitaRetorno, idMedicao,
       dosagem, unidade, updatedAt, _synced, _raw) VALUES (?, ?, ?, ?, ?, ?, ?, 5, 'ml', '2026-01-01', 1, ?)`,
    [
      id, P, bufaloId, x.dtAplicacao ?? '2026-12-01', x.dtRetorno ?? null, x.retorno ?? 0, x.med ?? 'm1',
      JSON.stringify({ doenca: x.doenca ?? 'Mastite' }),
    ],
  );

beforeEach(() => resetarBanco());

describe('listarRebanho', () => {
  it('pagina de 20 em 20 com temMais', async () => {
    for (let i = 1; i <= 25; i++) await bufalo(`b${i}`, `IZ-${String(i).padStart(3, '0')}`);
    const p1 = await listarRebanho({ propriedadeId: P, busca: '', filtros: {}, offset: 0 });
    expect(p1.itens).toHaveLength(20);
    expect(p1.temMais).toBe(true);
    expect(p1.total).toBe(25);
    const p2 = await listarRebanho({ propriedadeId: P, busca: '', filtros: {}, offset: 20 });
    expect(p2.itens).toHaveLength(5);
    expect(p2.temMais).toBe(false);
  });

  it('busca por nome sem acento e sem diferenciar caixa, e por brinco', async () => {
    await bufalo('b1', 'IZ-1', 'Conceição');
    await bufalo('b2', 'IZ-2', 'Mimosa');
    const r = await listarRebanho({ propriedadeId: P, busca: 'conceicao', filtros: {}, offset: 0 });
    expect(r.itens.map(i => i.id)).toEqual(['b1']);
    const r2 = await listarRebanho({ propriedadeId: P, busca: 'iz-2', filtros: {}, offset: 0 });
    expect(r2.itens.map(i => i.id)).toEqual(['b2']);
  });

  it('inativo fica fora da lista padrão e aparece com status=false; traz o último peso', async () => {
    await bufalo('b1', 'IZ-1');
    await bufalo('b2', 'IZ-2', null, { status: 0 });
    await pesagem('p1', 'b1', '2026-10-01', 400);
    await pesagem('p2', 'b1', '2026-11-05T12:00:00.000Z', 420);
    const ativos = await listarRebanho({ propriedadeId: P, busca: '', filtros: {}, offset: 0 });
    expect(ativos.itens.map(i => i.id)).toEqual(['b1']);
    expect(ativos.itens[0].ultimoPeso).toBe(420);
    const inativos = await listarRebanho({ propriedadeId: P, busca: '', filtros: { status: false }, offset: 0 });
    expect(inativos.itens.map(i => [i.id, i.ativo])).toEqual([['b2', false]]);
  });

  it('com datas do servidor ("... 03:00:00+00") vindas do sync, o último peso é o mais novo', async () => {
    const { upsertBatch } = require('../syncService');
    await bufalo('b1', 'IZ-1');
    await upsertBatch('pesagens', [
      { id: 'p1', idBufalo: 'b1', idPropriedade: P, peso: 400, condicaoCorporal: 3, dtRegistro: '2026-11-10 03:00:00+00' },
      { id: 'p2', idBufalo: 'b1', idPropriedade: P, peso: 500, condicaoCorporal: 3, dtRegistro: '2026-12-10 03:00:00+00' },
      { id: 'p3', idBufalo: 'b1', idPropriedade: P, peso: 300, condicaoCorporal: 4, dtRegistro: '2026-10-10 03:00:00+00' },
    ]);
    const r = await listarRebanho({ propriedadeId: P, busca: '', filtros: {}, offset: 0 });
    expect(r.itens[0].ultimoPeso).toBe(500);
    const f = await getFicha('b1', agora);
    expect(f.animal.ultimoPeso).toBe(500);
    expect(f.ultimoEscore).toBe(3);
  });
});

describe('buscarPorTag', () => {
  it('104 acha IZ-104 e B-104; microchip exato acha', async () => {
    await bufalo('b1', 'IZ-104');
    await bufalo('b2', 'B-104');
    await bufalo('b3', 'IZ-105', null, { microchip: '985000111' });
    await bufalo('b4', 'IZ-106', null, { status: 0 });
    const r = await buscarPorTag(P, '104');
    expect(r.map(i => i.id).sort()).toEqual(['b1', 'b2']);
    expect((await buscarPorTag(P, '985000111')).map(i => i.id)).toEqual(['b3']);
    expect(await buscarPorTag(P, '106')).toEqual([]);
  });
});

describe('animalDoChip', () => {
  it('acha pelo chip, também inativo, e só na fazenda', async () => {
    await bufalo('b1', 'IZ-104', null, { microchip: '04A2B3' });
    await bufalo('b2', 'IZ-105', null, { microchip: '04FFFF', status: 0 });
    expect((await animalDoChip(P, '04a2b3'))?.id).toBe('b1');
    expect(await animalDoChip(P, '04FFFF')).toMatchObject({ id: 'b2', ativo: false });
    expect(await animalDoChip(P, '04')).toBeNull();
    expect(await animalDoChip('outra', '04A2B3')).toBeNull();
  });
});

describe('prefixoDaFazenda e animaisPorIds', () => {
  it('prefixo mais comum só das tags ativas', async () => {
    await bufalo('b1', 'IZ-104');
    await bufalo('b2', 'IZ-105');
    await bufalo('b3', 'B-1', null, { status: 0 });
    await bufalo('b4', 'B-2', null, { status: 0 });
    await bufalo('b5', 'B-3', null, { status: 0 });
    expect(await prefixoDaFazenda(P)).toBe('IZ');
  });

  it('carrega as linhas pedidas, inclusive inativas, e ignora ids vazios', async () => {
    await bufalo('b1', 'IZ-104', 'Estrela');
    await bufalo('b2', 'IZ-105', null, { status: 0 });
    await bufalo('b3', 'IZ-106');
    const r = await animaisPorIds(['b2', 'b1']);
    expect(r.map(a => [a.id, a.ativo])).toEqual([['b1', true], ['b2', false]]);
    expect(await animaisPorIds([])).toEqual([]);
  });
});

describe('getAvisos', () => {
  it('pesagem de 61 dias e sem pesagem dão pesagemAntiga; 59 dias não', async () => {
    await bufalo('b1', 'IZ-1');
    await bufalo('b2', 'IZ-2');
    await bufalo('b3', 'IZ-3');
    await pesagem('p1', 'b1', '2026-10-20', 400);
    await pesagem('p3', 'b3', '2026-10-22', 400);
    expect((await getAvisos('b1', agora)).map(a => a.tipo)).toContain('pesagemAntiga');
    expect((await getAvisos('b2', agora)).map(a => a.tipo)).toContain('pesagemAntiga');
    expect((await getAvisos('b3', agora)).map(a => a.tipo)).not.toContain('pesagemAntiga');
  });

  it('lactação, prenha, tratamento e inativo', async () => {
    await bufalo('b1', 'IZ-1');
    await bufalo('b2', 'IZ-2', null, { status: 0 });
    await execute(
      `INSERT INTO ciclos_lactacao (id, propriedadeId, idBufala, status, updatedAt, _synced, _raw)
       VALUES ('c1', ?, 'b1', 'Em Lactação', '2026-01-01', 1, '{}')`,
      [P],
    );
    await execute(
      `INSERT INTO reproducoes (id, propriedadeId, bufaloId, updatedAt, _synced, _raw)
       VALUES ('r1', ?, 'b1', '2026-01-01', 1, '{"status":"Confirmada"}')`,
      [P],
    );
    await medicamento('m1', 'Ivermectina');
    await sanitario('s1', 'b1', { retorno: 1, dtRetorno: '2026-12-25', doenca: 'Mastite' });
    const tipos = await getAvisos('b1', agora);
    expect(tipos.map(a => a.tipo)).toEqual(expect.arrayContaining(['lactacao', 'prenha', 'tratamento']));
    expect(tipos.find(a => a.tipo === 'tratamento')?.texto).toBe('Mastite');
    expect((await getAvisos('b2', agora)).map(a => a.tipo)).toContain('inativo');
  });

  it('reprodução concluída não é prenha', async () => {
    await bufalo('b1', 'IZ-1');
    await execute(
      `INSERT INTO reproducoes (id, propriedadeId, bufaloId, updatedAt, _synced, _raw)
       VALUES ('r1', ?, 'b1', '2026-01-01', 1, '{"status":"Concluída"}')`,
      [P],
    );
    expect((await getAvisos('b1', agora)).map(a => a.tipo)).not.toContain('prenha');
  });
});

describe('retornos e ficha', () => {
  beforeEach(async () => {
    await bufalo('b1', 'IZ-1');
    await bufalo('b2', 'IZ-2');
    await bufalo('b3', 'IZ-3');
    await bufalo('b4', 'IZ-4', null, { status: 0 });
    await medicamento('m1', 'Ivermectina');
    await sanitario('s1', 'b1', { retorno: 1, dtRetorno: '2026-12-15' });
    await sanitario('s2', 'b2', { retorno: 1, dtRetorno: '2026-12-20T15:00:00.000Z' });
    await sanitario('s3', 'b3', { retorno: 1, dtRetorno: '2026-12-24' });
    await sanitario('s4', 'b1', { retorno: 1, dtRetorno: '2026-12-31' });
    await sanitario('s5', 'b2', { retorno: 0, dtRetorno: '2026-12-16' });
    await sanitario('s6', 'b4', { retorno: 1, dtRetorno: '2026-12-16' });
  });

  it('separa atrasado, hoje e próximo; ignora necessitaRetorno=0, depois de 7 dias e inativo', async () => {
    const r = await listarRetornos(P, agora);
    expect(r.map(x => [x.idRegistro, x.situacao])).toEqual([
      ['s1', 'atrasado'],
      ['s2', 'hoje'],
      ['s3', 'proximo'],
    ]);
    expect(r[0].remedio).toBe('Ivermectina');
    expect(r[0].bufalo.brinco).toBe('IZ-1');
  });

  it('contarRetornosHoje = atrasados + hoje', async () => {
    expect(await contarRetornosHoje(P, agora)).toBe(2);
  });

  it('ficha traz escore, último remédio e retorno mais próximo', async () => {
    await pesagem('p1', 'b1', '2026-11-01', 400, 3);
    await pesagem('p2', 'b1', '2026-12-01', 410, 4);
    const f = await getFicha('b1', agora);
    expect(f.ultimoEscore).toBe(4);
    expect(f.ultimoRemedio?.nome).toBe('Ivermectina');
    expect(f.retorno).toEqual({ id: 's1', dt: '2026-12-15', situacao: 'atrasado' });
    expect(f.animal.ultimoPeso).toBe(410);
  });
});

describe('listarRemedios', () => {
  it('ordena por usos desc, depois nome, e lê a regra do _raw', async () => {
    await bufalo('b1', 'IZ-1');
    await medicamento('m1', 'Zeta');
    await medicamento('m2', 'Alfa');
    await medicamento('m3', 'Beta', { doseQuantidade: 1, doseCadaKg: 50, doseUnidade: 'ml' });
    await sanitario('s1', 'b1', { med: 'm1' });
    await sanitario('s2', 'b1', { med: 'm1' });
    await sanitario('s3', 'b1', { med: 'm3' });
    const r = await listarRemedios(P);
    expect(r.map(x => [x.nome, x.usos])).toEqual([['Zeta', 2], ['Beta', 1], ['Alfa', 0]]);
    expect(r[1].regra).toEqual({ tipo: 'porPeso', quantidade: 1, cadaKg: 50, unidade: 'ml' });
    expect(r[0].regra).toBeNull();
  });
});

describe('racasMaisUsadas', () => {
  it('ordena por quantidade de animais da propriedade e limita', async () => {
    const comRaca = (id: string, raca: string | null, prop = P) =>
      execute(
        `INSERT INTO bufalos (id, propriedadeId, brinco, sexo, status, idRaca, updatedAt, _synced, _raw)
         VALUES (?, ?, ?, 'F', 1, ?, '2026-01-01', 1, '{}')`,
        [id, prop, id, raca],
      );
    await comRaca('a1', 'r1'); await comRaca('a2', 'r2'); await comRaca('a3', 'r2'); await comRaca('a4', 'r2');
    await comRaca('a5', 'r3'); await comRaca('a6', 'r3'); await comRaca('a7', 'r4'); await comRaca('a8', null);
    await comRaca('o1', 'r1', 'outra'); await comRaca('o2', 'r1', 'outra');
    expect(await racasMaisUsadas(P, 3)).toEqual(['r2', 'r3', 'r1']);
  });
});

describe('sugestoesDaMae', () => {
  const repro = (id: string, mae: string, raw: Record<string, any>) =>
    execute(
      `INSERT INTO reproducoes (id, propriedadeId, bufaloId, updatedAt, _synced, _raw) VALUES (?, ?, ?, '2026-01-01', 1, ?)`,
      [id, P, mae, JSON.stringify(raw)],
    );

  it('pai da última reprodução com macho e raça da mãe', async () => {
    await execute(
      `INSERT INTO bufalos (id, propriedadeId, brinco, sexo, status, idRaca, updatedAt, _synced, _raw)
       VALUES ('mae', ?, 'IZ-001', 'F', 1, 'r9', '2026-01-01', 1, '{}')`, [P]);
    await bufalo('pai1', 'IZ-900', null, { sexo: 'M' });
    await bufalo('pai2', 'IZ-901', null, { sexo: 'M' });
    await repro('x1', 'mae', { idBufala: 'mae', idBufalo: 'pai1', dtEvento: '2026-03-10' });
    await repro('x2', 'mae', { idBufala: 'mae', idBufalo: 'pai2', dtEvento: '2026-09-01T12:00:00.000Z' });
    await repro('x3', 'mae', { idBufala: 'mae', idBufalo: null, dtEvento: '2026-11-01' });
    expect(await sugestoesDaMae('mae')).toEqual({ idRaca: 'r9', pai: { id: 'pai2', brinco: 'IZ-901' } });
  });

  it('sem reprodução: pai nulo', async () => {
    await bufalo('m2', 'IZ-002');
    expect(await sugestoesDaMae('m2')).toEqual({ idRaca: null, pai: null });
  });
});
