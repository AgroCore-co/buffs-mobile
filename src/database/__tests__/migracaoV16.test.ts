jest.mock('../db', () => require('../../test-utils/sqliteDb'));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn() }));
jest.mock('../../lib/apiClient', () => ({ apiFetch: jest.fn() }));

import { runMigrations } from '../migrations';
import { getEntityExtras } from '../schema';
import { queryAll, execute } from '../db';
import { resetarBancoVazio } from '../../test-utils/sqliteDb';

it('v16 acerta o dia das ordenhas sem hora e não mexe nas que têm hora', async () => {
  await resetarBancoVazio();
  await runMigrations();
  await execute('PRAGMA user_version = 15');
  for (const [id, dt, dia] of [
    ['semHora', '2026-12-07T00:00:00+00:00', '2026-12-06'],
    ['noite', '2026-12-21T01:38:20.3+00:00', '2026-12-20'],
  ]) {
    await execute(
      `INSERT INTO ordenhas (id, updatedAt, _raw, dtOrdenha, dia) VALUES (?, '2026-12-17', '{}', ?, ?)`,
      [id, dt, dia],
    );
  }
  await runMigrations();
  expect(await queryAll('SELECT id, dia FROM ordenhas ORDER BY id')).toEqual([
    { id: 'noite', dia: '2026-12-20' },
    { id: 'semHora', dia: '2026-12-07' },
  ]);
  // o que chega depois pelo sync já entra certo
  expect(getEntityExtras('ordenhas', { dtOrdenha: '2026-12-07 00:00:00+00' }).dia).toBe('2026-12-07');
});
