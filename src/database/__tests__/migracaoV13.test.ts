jest.mock('../db', () => require('../../test-utils/sqliteDb'));

import { runMigrations } from '../migrations';
import { getEntityExtras } from '../schema';
import { queryAll, queryFirst, execute } from '../db';
import { resetarBancoVazio } from '../../test-utils/sqliteDb';

const colunas = async (tabela: string) =>
  (await queryAll<{ name: string }>(`PRAGMA table_info(${tabela})`)).map((c) => c.name);

beforeEach(() => resetarBancoVazio());

const criarTabelasV12 = async () => {
  await execute(`CREATE TABLE ordenhas (
    id TEXT PRIMARY KEY, propriedadeId TEXT, bufaloId TEXT, idCicloLactacao TEXT,
    updatedAt TEXT NOT NULL, deletedAt TEXT, _synced INTEGER NOT NULL DEFAULT 0, _raw TEXT NOT NULL)`);
  await execute(`CREATE TABLE pending_operations (
    id TEXT PRIMARY KEY, entity TEXT NOT NULL, operation TEXT NOT NULL, endpoint TEXT NOT NULL,
    method TEXT NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'PENDING',
    retryCount INTEGER NOT NULL DEFAULT 0, errorMessage TEXT, createdAt TEXT NOT NULL)`);
  // tabelas que a v14 também altera (já existiam na v12)
  for (const t of ['pesagens', 'eventos_sanitarios', 'bufalos']) {
    await execute(`CREATE TABLE ${t} (id TEXT PRIMARY KEY, propriedadeId TEXT, bufaloId TEXT,
      updatedAt TEXT NOT NULL, deletedAt TEXT, _synced INTEGER NOT NULL DEFAULT 0, _raw TEXT NOT NULL)`);
  }
  await execute('PRAGMA user_version = 12');
};

describe('migração v13', () => {
  it('instalação limpa cria ordenhas com dia/periodo/qtOrdenha, coletas e recordId', async () => {
    await runMigrations();
    const ord = await colunas('ordenhas');
    expect(ord).toEqual(expect.arrayContaining(['dtOrdenha', 'dia', 'periodo', 'qtOrdenha']));
    expect(await colunas('coletas')).toEqual(
      expect.arrayContaining(['id', 'propriedadeId', 'idIndustria', 'quantidade', 'resultadoTeste', 'observacao', 'dtColeta', 'dia', 'createdAt']),
    );
    expect(await colunas('pending_operations')).toContain('recordId');
    expect((await queryFirst<any>('PRAGMA user_version'))?.user_version).toBe(16);
  });

  it('v12 → v13 não apaga dados e preenche colunas', async () => {
    await criarTabelasV12();
    const raw = JSON.stringify({ dtOrdenha: '2026-12-17 03:00:00+00', periodo: 'M', qtOrdenha: '8.500' });
    await execute(`INSERT INTO ordenhas (id, updatedAt, _raw) VALUES ('o1', '2026-12-17', ?)`, [raw]);
    await execute(`INSERT INTO ordenhas (id, updatedAt, _raw) VALUES ('o2', '2026-12-17', '{}')`);
    await execute(`INSERT INTO ordenhas (id, updatedAt, _raw) VALUES ('o3', '2026-12-17', ?)`, [
      JSON.stringify({ dtOrdenha: 'lixo', periodo: 'T', qtOrdenha: 'abc' }),
    ]);
    await execute(`INSERT INTO ordenhas (id, updatedAt, _raw) VALUES ('o4', '2026-12-17', 'nao-json')`);
    await execute(
      `INSERT INTO pending_operations (id, entity, operation, endpoint, method, payload, createdAt)
       VALUES ('p1','ordenhas','CREATE','/x','POST', ?, '2026-12-17')`,
      [JSON.stringify({ id: 'o1' })],
    );
    await execute(
      `INSERT INTO pending_operations (id, entity, operation, endpoint, method, payload, createdAt)
       VALUES ('p2','ordenhas','CREATE','/x','POST', 'quebrado', '2026-12-17')`,
    );

    await runMigrations();

    const o1 = await queryFirst<any>(`SELECT * FROM ordenhas WHERE id = 'o1'`);
    expect(o1.dia).toBe('2026-12-17');
    expect(o1.periodo).toBe('M');
    expect(o1.qtOrdenha).toBe(8.5);
    expect(o1.dtOrdenha).toBe('2026-12-17T03:00:00+00:00');
    const o2 = await queryFirst<any>(`SELECT * FROM ordenhas WHERE id = 'o2'`);
    expect([o2.dtOrdenha, o2.dia, o2.periodo, o2.qtOrdenha]).toEqual([null, null, null, null]);
    const o3 = await queryFirst<any>(`SELECT * FROM ordenhas WHERE id = 'o3'`);
    expect([o3.dia, o3.qtOrdenha]).toEqual([null, null]);
    expect(o3.periodo).toBe('T');
    expect((await queryAll(`SELECT id FROM ordenhas`)).length).toBe(4);
    expect((await queryFirst<any>(`SELECT recordId FROM pending_operations WHERE id='p1'`)).recordId).toBe('o1');
    expect((await queryFirst<any>(`SELECT recordId FROM pending_operations WHERE id='p2'`)).recordId).toBeNull();
    expect((await queryFirst<any>('PRAGMA user_version'))?.user_version).toBe(16);
    expect(await colunas('coletas')).toContain('dia');
  });

  it('reexecuta com segurança após falha no meio da v13', async () => {
    await criarTabelasV12();
    await execute('ALTER TABLE ordenhas ADD COLUMN dtOrdenha TEXT');
    await execute('ALTER TABLE ordenhas ADD COLUMN dia TEXT');
    await execute('ALTER TABLE pending_operations ADD COLUMN recordId TEXT');
    const raw = JSON.stringify({ dtOrdenha: '2026-12-17 03:00:00+00', periodo: 'M', qtOrdenha: '8.500' });
    await execute(`INSERT INTO ordenhas (id, updatedAt, _raw) VALUES ('o1', '2026-12-17', ?)`, [raw]);

    await runMigrations();

    const o1 = await queryFirst<any>(`SELECT * FROM ordenhas WHERE id = 'o1'`);
    expect([o1.dia, o1.periodo, o1.qtOrdenha]).toEqual(['2026-12-17', 'M', 8.5]);
    expect((await queryFirst<any>('PRAGMA user_version'))?.user_version).toBe(16);
    await runMigrations();
  });

  it('falha no meio do preenchimento desfaz tudo, fica em v12 e roda de novo depois', async () => {
    await criarTabelasV12();
    const raw = JSON.stringify({ dtOrdenha: '2026-12-17 03:00:00+00', periodo: 'M', qtOrdenha: '8.500' });
    await execute(`INSERT INTO ordenhas (id, updatedAt, _raw) VALUES ('o1', '2026-12-17', ?)`, [raw]);
    await execute(`INSERT INTO ordenhas (id, updatedAt, _raw) VALUES ('o2', '2026-12-17', ?)`, [raw]);

    const db = require('../../test-utils/sqliteDb');
    const original = db.execute;
    let updates = 0;
    const spy = jest.spyOn(db, 'execute').mockImplementation(async (...args: any[]) => {
      const sql = String(args[0]);
      if (sql.startsWith('UPDATE ordenhas') && ++updates === 2) throw new Error('falhou');
      return original(...args);
    });
    await expect(runMigrations()).rejects.toThrow('falhou');
    spy.mockRestore();

    const o1 = await queryFirst<any>(`SELECT * FROM ordenhas WHERE id = 'o1'`);
    expect(o1.dia).toBeNull(); // desfeito
    expect((await queryFirst<any>('PRAGMA user_version'))?.user_version).toBe(12);

    await runMigrations();
    const linhas = await queryAll<any>(`SELECT dia FROM ordenhas ORDER BY id`);
    expect(linhas.map((l) => l.dia)).toEqual(['2026-12-17', '2026-12-17']);
    expect((await queryFirst<any>('PRAGMA user_version'))?.user_version).toBe(16);
  });

  it('preenche mais linhas que um bloco de leitura', async () => {
    await criarTabelasV12();
    const raw = JSON.stringify({ dtOrdenha: '2026-12-17 03:00:00+00', periodo: 'T', qtOrdenha: 5 });
    for (let i = 0; i < 1203; i++) {
      await execute(`INSERT INTO ordenhas (id, updatedAt, _raw) VALUES (?, '2026-12-17', ?)`, [`o${i}`, raw]);
    }
    await runMigrations();
    const r = await queryFirst<any>(`SELECT COUNT(*) AS n FROM ordenhas WHERE dia = '2026-12-17' AND qtOrdenha = 5`);
    expect(r.n).toBe(1203);
  });

  it('getEntityExtras ordenhas devolve dia e qtOrdenha numérico', () => {
    const e = getEntityExtras('ordenhas', {
      idBufala: 'b1', dtOrdenha: '2026-12-17 03:00:00+00', periodo: 'M', qtOrdenha: '8.500',
    });
    expect(e.dia).toBe('2026-12-17');
    expect(e.qtOrdenha).toBe(8.5);
    expect(e.periodo).toBe('M');
    expect(e.dtOrdenha).toBe('2026-12-17T03:00:00+00:00');
  });
});
