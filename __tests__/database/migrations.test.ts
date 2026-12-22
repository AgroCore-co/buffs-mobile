import { open } from '@op-engineering/op-sqlite';
import { runMigrations } from '../../src/database/migrations';
import { CREATE_TABLES_SQL } from '../../src/database/schema';

const mockExecute = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.resetModules();
  (open as jest.Mock).mockReturnValue({ execute: mockExecute });
});

describe('runMigrations', () => {
  it('instalação limpa (user_version 0) recria tudo e vai para a versão atual', async () => {
    mockExecute
      .mockResolvedValueOnce({ rows: [{ user_version: 0 }] })
      .mockResolvedValue({ rows: [] });

    await runMigrations();

    expect(mockExecute).toHaveBeenCalledWith('PRAGMA user_version');
    CREATE_TABLES_SQL.forEach((sql) => {
      expect(mockExecute).toHaveBeenCalledWith(sql);
    });
    expect(mockExecute).toHaveBeenCalledWith('PRAGMA user_version = 16');
  });

  it('migração incremental (v12) nunca apaga tabelas', async () => {
    mockExecute
      .mockResolvedValueOnce({ rows: [{ user_version: 12 }] })
      .mockResolvedValue({ rows: [] });

    await runMigrations();

    const sqls = mockExecute.mock.calls.map((c) => String(c[0]));
    expect(sqls.some((s) => s.includes('DROP TABLE'))).toBe(false);
    expect(sqls.some((s) => s.includes('ALTER TABLE ordenhas ADD COLUMN'))).toBe(true);
    expect(mockExecute).toHaveBeenCalledWith('PRAGMA user_version = 16');
  });

  it('não faz nada quando já está na versão atual', async () => {
    mockExecute.mockResolvedValueOnce({ rows: [{ user_version: 16 }] });

    await runMigrations();

    expect(mockExecute).toHaveBeenCalledTimes(1);
  });
});
