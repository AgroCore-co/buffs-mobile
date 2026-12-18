// SQLite real (node:sqlite) para testes, com a mesma interface de src/database/db.ts.
// Uso: jest.mock('../../database/db', () => require('../../test-utils/sqliteDb'))
import { CREATE_TABLES_SQL } from '../database/schema';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

let db: any = new DatabaseSync(':memory:');

const converter = (params?: any[]): any[] =>
  (params ?? []).map((p) => (typeof p === 'boolean' ? (p ? 1 : 0) : p === undefined ? null : p));

export async function queryAll<T>(sql: string, params?: any[]): Promise<T[]> {
  return db.prepare(sql).all(...converter(params)) as T[];
}

export async function queryFirst<T>(sql: string, params?: any[]): Promise<T | null> {
  const rows = await queryAll<T>(sql, params);
  return rows[0] ?? null;
}

export async function execute(sql: string, params?: any[]): Promise<void> {
  if (params && params.length > 0) {
    db.prepare(sql).run(...converter(params));
  } else {
    db.exec(sql);
  }
}

export async function isFirstSync(propriedadeId?: string): Promise<boolean> {
  if (propriedadeId) {
    const row = await queryFirst<{ lastSyncedAt: string | null }>(
      'SELECT lastSyncedAt FROM sync_meta WHERE propriedadeId = ? LIMIT 1',
      [propriedadeId],
    );
    return !row || row.lastSyncedAt === null;
  }
  const row = await queryFirst<{ lastSyncedAt: string | null }>(
    'SELECT lastSyncedAt FROM sync_meta LIMIT 1',
  );
  return !row || row.lastSyncedAt === null;
}

/** Fecha o banco atual, abre um novo vazio e cria as tabelas. */
export function resetarBanco(): void {
  try {
    db.close();
  } catch {
    // já fechado
  }
  db = new DatabaseSync(':memory:');
  for (const sql of CREATE_TABLES_SQL) db.exec(sql);
}

/** Fecha e abre um banco novo, sem tabelas (para simular um aparelho antigo). */
export function resetarBancoVazio(): void {
  try {
    db.close();
  } catch {
    // já fechado
  }
  db = new DatabaseSync(':memory:');
}
