jest.mock('../db', () => require('../../test-utils/sqliteDb'));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn() }));
jest.mock('../../lib/apiClient', () => ({ apiFetch: jest.fn() }));
jest.mock('../../services/pendingOperationsService');
jest.mock('@react-native-async-storage/async-storage', () => ({ setItem: jest.fn(), getItem: jest.fn() }));

import { runMigrations } from '../migrations';
import { queryAll, queryFirst, execute } from '../db';
import { resetarBancoVazio } from '../../test-utils/sqliteDb';
import { upsertBatch } from '../../services/syncService';

const colunas = async (tabela: string) =>
  (await queryAll<{ name: string }>(`PRAGMA table_info(${tabela})`)).map((c) => c.name);
const versao = async () => (await queryFirst<any>('PRAGMA user_version'))?.user_version;

beforeEach(() => resetarBancoVazio());

const base = (extra = '') =>
  `updatedAt TEXT NOT NULL, deletedAt TEXT, _synced INTEGER NOT NULL DEFAULT 0, _raw TEXT NOT NULL${extra}`;

const criarTabelasV13 = async () => {
  await execute(`CREATE TABLE pesagens (id TEXT PRIMARY KEY, propriedadeId TEXT, bufaloId TEXT, ${base()})`);
  await execute(`CREATE TABLE eventos_sanitarios (id TEXT PRIMARY KEY, propriedadeId TEXT, bufaloId TEXT, tipo TEXT, ${base()})`);
  await execute(`CREATE TABLE bufalos (id TEXT PRIMARY KEY, propriedadeId TEXT, brinco TEXT, ${base()})`);
  await execute(`CREATE TABLE ordenhas (id TEXT PRIMARY KEY, idCicloLactacao TEXT, propriedadeId TEXT, dtOrdenha TEXT, dia TEXT, periodo TEXT, qtOrdenha REAL, ${base()})`);
  await execute('PRAGMA user_version = 13');
};

const inserir = (tabela: string, id: string, raw: any) =>
  execute(`INSERT INTO ${tabela} (id, updatedAt, _raw) VALUES (?, '2026-12-17', ?)`, [
    id,
    typeof raw === 'string' ? raw : JSON.stringify(raw),
  ]);

describe('migração v14', () => {
  it('instalação limpa já cria colunas, índices e lidas', async () => {
    await runMigrations();
    expect(await colunas('pesagens')).toEqual(expect.arrayContaining(['dtRegistro', 'peso', 'condicaoCorporal']));
    expect(await colunas('eventos_sanitarios')).toEqual(
      expect.arrayContaining(['dtAplicacao', 'dtRetorno', 'necessitaRetorno', 'idMedicao', 'dosagem', 'unidade']),
    );
    expect(await colunas('bufalos')).toEqual(expect.arrayContaining(['nome', 'dtNascimento', 'idGrupo']));
    expect(await colunas('lidas')).toEqual(['id', 'propriedadeId', 'estado', 'criadaEm', 'encerradaEm']);
    const idx = (await queryAll<any>(`SELECT name FROM sqlite_master WHERE type='index'`)).map((i) => i.name);
    expect(idx).toEqual(expect.arrayContaining(['idx_pesagens_bufalo_dt', 'idx_sanit_retorno']));
    expect(await versao()).toBe(16);
  });

  it('migra de v13 para v14 sem perder linhas', async () => {
    await criarTabelasV13();
    await inserir('pesagens', 'p1', { peso: 450 });
    await inserir('pesagens', 'p2', 'nao-json');
    await inserir('eventos_sanitarios', 's1', {});
    await inserir('bufalos', 'b1', { nome: 'Mimosa' });
    await runMigrations();
    expect((await queryAll(`SELECT id FROM pesagens`)).length).toBe(2);
    expect((await queryAll(`SELECT id FROM eventos_sanitarios`)).length).toBe(1);
    expect((await queryAll(`SELECT id FROM bufalos`)).length).toBe(1);
    expect((await queryFirst<any>(`SELECT * FROM pesagens WHERE id='p2'`)).peso).toBeNull();
    expect((await queryFirst<any>(`SELECT nome FROM bufalos WHERE id='b1'`)).nome).toBe('Mimosa');
    expect(await versao()).toBe(16);
  });

  it('preenche peso/dtRegistro/condicaoCorporal a partir de _raw (camelCase e snake_case)', async () => {
    await criarTabelasV13();
    await inserir('pesagens', 'p1', { peso: '450.5', dtRegistro: '2026-12-10', condicaoCorporal: 3 });
    await inserir('pesagens', 'p2', { peso: 400, dt_registro: '2026-12-11', condicao_corporal: '4' });
    await runMigrations();
    const p1 = await queryFirst<any>(`SELECT * FROM pesagens WHERE id='p1'`);
    expect([p1.peso, p1.dtRegistro, p1.condicaoCorporal]).toEqual([450.5, '2026-12-10', 3]);
    const p2 = await queryFirst<any>(`SELECT * FROM pesagens WHERE id='p2'`);
    expect([p2.peso, p2.dtRegistro, p2.condicaoCorporal]).toEqual([400, '2026-12-11', 4]);
  });

  it('preenche dtRetorno/necessitaRetorno/idMedicao a partir de _raw', async () => {
    await criarTabelasV13();
    await inserir('eventos_sanitarios', 's1', {
      dtAplicacao: '2026-12-01', dtRetorno: '2026-12-20', necessitaRetorno: true, idMedicao: 'm1', dosagem: '2.5', unidade: 'ml',
    });
    await inserir('eventos_sanitarios', 's2', {
      dt_aplicacao: '2026-12-02', dt_retorno: '2026-12-21', necessita_retorno: false, id_medicao: 'm2', unidade_medida: 'mg',
    });
    await inserir('eventos_sanitarios', 's3', { necessita_retorno: 'true', idMedicacao: 'm3' });
    await runMigrations();
    const s1 = await queryFirst<any>(`SELECT * FROM eventos_sanitarios WHERE id='s1'`);
    expect([s1.dtAplicacao, s1.dtRetorno, s1.necessitaRetorno, s1.idMedicao, s1.dosagem, s1.unidade])
      .toEqual(['2026-12-01', '2026-12-20', 1, 'm1', 2.5, 'ml']);
    const s2 = await queryFirst<any>(`SELECT * FROM eventos_sanitarios WHERE id='s2'`);
    expect([s2.dtRetorno, s2.necessitaRetorno, s2.idMedicao, s2.unidade]).toEqual(['2026-12-21', 0, 'm2', 'mg']);
    const s3 = await queryFirst<any>(`SELECT * FROM eventos_sanitarios WHERE id='s3'`);
    expect([s3.necessitaRetorno, s3.idMedicao]).toEqual([1, 'm3']);
  });

  it('preenche nome/dtNascimento/idGrupo dos búfalos', async () => {
    await criarTabelasV13();
    await inserir('bufalos', 'b1', { nome: 'Mimosa', dt_nascimento: '2022-01-05', id_grupo: 'g1' });
    await runMigrations();
    const b = await queryFirst<any>(`SELECT * FROM bufalos WHERE id='b1'`);
    expect([b.nome, b.dtNascimento, b.idGrupo]).toEqual(['Mimosa', '2022-01-05', 'g1']);
  });

  it('roda duas vezes sem erro e reexecuta com colunas já criadas', async () => {
    await criarTabelasV13();
    await execute('ALTER TABLE pesagens ADD COLUMN peso REAL');
    await inserir('pesagens', 'p1', { peso: 10 });
    await runMigrations();
    await runMigrations();
    await execute('PRAGMA user_version = 13');
    await runMigrations();
    expect((await queryFirst<any>(`SELECT peso FROM pesagens`)).peso).toBe(10);
    expect(await versao()).toBe(16);
  });

  it('falha no meio desfaz tudo e deixa user_version em 13', async () => {
    await criarTabelasV13();
    await inserir('pesagens', 'p1', { peso: 10 });
    await inserir('pesagens', 'p2', { peso: 20 });
    const db = require('../../test-utils/sqliteDb');
    const original = db.execute;
    let updates = 0;
    const spy = jest.spyOn(db, 'execute').mockImplementation(async (...args: any[]) => {
      if (String(args[0]).startsWith('UPDATE pesagens') && ++updates === 2) throw new Error('falhou');
      return original(...args);
    });
    await expect(runMigrations()).rejects.toThrow('falhou');
    spy.mockRestore();
    expect((await queryFirst<any>(`SELECT peso FROM pesagens WHERE id='p1'`)).peso).toBeNull();
    expect(await versao()).toBe(13);
    await runMigrations();
    expect((await queryAll<any>(`SELECT peso FROM pesagens ORDER BY id`)).map((r) => r.peso)).toEqual([10, 20]);
    expect(await versao()).toBe(16);
  });

  it('upsertBatch de pesagem vinda do sync preenche as colunas', async () => {
    await runMigrations();
    await upsertBatch('pesagens', [
      { id: 'p9', idBufalo: 'b1', idPropriedade: 'pr1', peso: 480, dt_registro: '2026-12-15', condicao_corporal: 2 },
    ]);
    const p = await queryFirst<any>(`SELECT * FROM pesagens WHERE id='p9'`);
    expect([p.bufaloId, p.peso, p.dtRegistro, p.condicaoCorporal]).toEqual(['b1', 480, '2026-12-15', 2]);
  });
});

describe('búfalo local mantém as colunas da v14', () => {
  const { createBufalo, updateBufalo, moverBufaloDeGrupo } = require('../../services/bufaloService');
  const linha = () => queryFirst<any>(`SELECT nome, dtNascimento, idGrupo FROM bufalos WHERE id='bx'`);

  it('criar offline preenche nome/dtNascimento/idGrupo (snake_case)', async () => {
    await runMigrations();
    await createBufalo({ id: 'bx', brinco: '1', sexo: 'F', nome: 'Mimosa', dt_nascimento: '2022-01-05', id_grupo: 'g1', id_propriedade: 'p1' });
    expect(await linha()).toEqual({ nome: 'Mimosa', dtNascimento: '2022-01-05', idGrupo: 'g1' });
  });

  it('editar nome e nascimento atualiza as colunas', async () => {
    await runMigrations();
    await createBufalo({ id: 'bx', brinco: '1', sexo: 'F', nome: 'Mimosa', dtNascimento: '2022-01-05', idGrupo: 'g1' });
    await updateBufalo('bx', { nome: 'Estrela', dt_nascimento: '2021-03-02' });
    expect(await linha()).toEqual({ nome: 'Estrela', dtNascimento: '2021-03-02', idGrupo: 'g1' });
  });

  it('mover de grupo atualiza idGrupo', async () => {
    await runMigrations();
    await createBufalo({ id: 'bx', brinco: '1', sexo: 'F', idGrupo: 'g1' });
    await moverBufaloDeGrupo('bx', 'g2');
    expect((await linha()).idGrupo).toBe('g2');
  });
});
