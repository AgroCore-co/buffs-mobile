jest.mock('../db', () => require('../../test-utils/sqliteDb'));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn() }));
jest.mock('../../lib/apiClient', () => ({ apiFetch: jest.fn() }));
jest.mock('../../services/pendingOperationsService');
jest.mock('@react-native-async-storage/async-storage', () => ({ setItem: jest.fn(), getItem: jest.fn() }));

import { runMigrations } from '../migrations';
import { getEntityExtras } from '../schema';
import { queryAll, queryFirst, execute } from '../db';
import { resetarBancoVazio } from '../../test-utils/sqliteDb';
import { upsertBatch } from '../../services/syncService';

const versao = async () => (await queryFirst<any>('PRAGMA user_version'))?.user_version;

beforeEach(() => resetarBancoVazio());

/** Banco na v14: colunas criadas mas com as datas do servidor copiadas cruas ("... 03:00:00+00"). */
const criarBancoV14 = async () => {
  await runMigrations();
  await execute('PRAGMA user_version = 14');
};

const inserirCru = async (tabela: string, id: string, raw: any, colunas: Record<string, any>) => {
  const nomes = Object.keys(colunas);
  await execute(
    `INSERT INTO ${tabela} (id, updatedAt, _raw${nomes.map((n) => `, ${n}`).join('')})
     VALUES (?, '2026-12-17', ?${nomes.map(() => ', ?').join('')})`,
    [id, JSON.stringify(raw), ...Object.values(colunas)],
  );
};

describe('datas do servidor (timestamptz "YYYY-MM-DD HH:MM:SS+00")', () => {
  it('os extras gravam um valor que o julianday entende, sem mudar datas puras', async () => {
    await runMigrations();
    const p = getEntityExtras('pesagens', { dtRegistro: '2026-12-10 03:00:00+00', peso: 1, condicaoCorporal: 3 });
    const s = getEntityExtras('eventos_sanitarios', {
      dtAplicacao: '2026-12-01 03:00:00+00', dtRetorno: '2026-12-20 15:00:00+00',
    });
    const b = getEntityExtras('bufalos', { dtNascimento: '2022-01-05 03:00:00+00' });
    const puro = getEntityExtras('bufalos', { dtNascimento: '2022-01-05' });
    expect(p.dtRegistro).toBe('2026-12-10T03:00:00+00:00');
    expect(s.dtAplicacao).toBe('2026-12-01T03:00:00+00:00');
    expect(s.dtRetorno).toBe('2026-12-20T15:00:00+00:00');
    expect(b.dtNascimento).toBe('2022-01-05T03:00:00+00:00');
    expect(puro.dtNascimento).toBe('2022-01-05');
    for (const v of [p.dtRegistro, s.dtAplicacao, s.dtRetorno, b.dtNascimento, puro.dtNascimento]) {
      expect((await queryFirst<any>('SELECT julianday(?) AS j', [v])).j).not.toBeNull();
    }
  });

  it('upsertBatch do sync grava a data normalizada', async () => {
    await runMigrations();
    await upsertBatch('pesagens', [
      { id: 'p9', idBufalo: 'b1', idPropriedade: 'pr1', peso: 480, dtRegistro: '2026-12-15 03:00:00+00', condicaoCorporal: 2 },
    ]);
    const p = await queryFirst<any>(`SELECT dtRegistro, julianday(dtRegistro) AS j FROM pesagens WHERE id='p9'`);
    expect(p.dtRegistro).toBe('2026-12-15T03:00:00+00:00');
    expect(p.j).not.toBeNull();
  });
});

describe('migração v15', () => {
  it('reprocessa a partir de _raw as datas cruas da v14 e vai para a versão atual', async () => {
    await criarBancoV14();
    await inserirCru('pesagens', 'p1', { dtRegistro: '2026-12-10 03:00:00+00', peso: 300, condicaoCorporal: 3 },
      { dtRegistro: '2026-12-10 03:00:00+00', peso: 300 });
    await inserirCru('pesagens', 'p2', { dt_registro: '2026-12-11' }, { dtRegistro: '2026-12-11' });
    await inserirCru('eventos_sanitarios', 's1',
      { dtAplicacao: '2026-12-01 03:00:00+00', dtRetorno: '2026-12-20 03:00:00+00', necessitaRetorno: true },
      { dtAplicacao: '2026-12-01 03:00:00+00', dtRetorno: '2026-12-20 03:00:00+00' });
    await inserirCru('bufalos', 'b1', { nome: 'Mimosa', dtNascimento: '2022-01-05 03:00:00+00' },
      { dtNascimento: '2022-01-05 03:00:00+00' });
    await inserirCru('bufalos', 'b2', 'nao-json', {});
    await runMigrations();
    expect(await versao()).toBe(16);
    const p1 = await queryFirst<any>(`SELECT dtRegistro, peso, condicaoCorporal FROM pesagens WHERE id='p1'`);
    expect(p1).toEqual({ dtRegistro: '2026-12-10T03:00:00+00:00', peso: 300, condicaoCorporal: 3 });
    expect((await queryFirst<any>(`SELECT dtRegistro FROM pesagens WHERE id='p2'`)).dtRegistro).toBe('2026-12-11');
    const s1 = await queryFirst<any>(`SELECT dtAplicacao, dtRetorno, necessitaRetorno FROM eventos_sanitarios WHERE id='s1'`);
    expect(s1).toEqual({ dtAplicacao: '2026-12-01T03:00:00+00:00', dtRetorno: '2026-12-20T03:00:00+00:00', necessitaRetorno: 1 });
    const b1 = await queryFirst<any>(`SELECT nome, dtNascimento FROM bufalos WHERE id='b1'`);
    expect(b1).toEqual({ nome: 'Mimosa', dtNascimento: '2022-01-05T03:00:00+00:00' });
    expect((await queryAll(`SELECT id FROM bufalos`)).length).toBe(2);
  });

  it('roda de novo sem erro (idempotente)', async () => {
    await criarBancoV14();
    await inserirCru('pesagens', 'p1', { dtRegistro: '2026-12-10 03:00:00+00', peso: 300 }, {});
    await runMigrations();
    await execute('PRAGMA user_version = 14');
    await runMigrations();
    expect((await queryFirst<any>(`SELECT dtRegistro FROM pesagens`)).dtRegistro).toBe('2026-12-10T03:00:00+00:00');
    expect(await versao()).toBe(16);
  });

  it('falha no meio desfaz tudo e deixa user_version em 14', async () => {
    await criarBancoV14();
    await inserirCru('pesagens', 'p1', { dtRegistro: '2026-12-10 03:00:00+00' }, { dtRegistro: 'cru1' });
    await inserirCru('pesagens', 'p2', { dtRegistro: '2026-12-11 03:00:00+00' }, { dtRegistro: 'cru2' });
    const db = require('../../test-utils/sqliteDb');
    const original = db.execute;
    let updates = 0;
    const spy = jest.spyOn(db, 'execute').mockImplementation(async (...args: any[]) => {
      if (String(args[0]).startsWith('UPDATE pesagens') && ++updates === 2) throw new Error('falhou');
      return original(...args);
    });
    await expect(runMigrations()).rejects.toThrow('falhou');
    spy.mockRestore();
    expect((await queryFirst<any>(`SELECT dtRegistro FROM pesagens WHERE id='p1'`)).dtRegistro).toBe('cru1');
    expect(await versao()).toBe(14);
    await runMigrations();
    expect(await versao()).toBe(16);
  });
});
