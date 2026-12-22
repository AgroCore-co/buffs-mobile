jest.mock('../../database/db', () => require('../../test-utils/sqliteDb'));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn() }));
jest.mock('../../lib/apiClient', () => ({ apiFetch: jest.fn() }));

import { queryAll, execute } from '../../database/db';
import { resetarBanco } from '../../test-utils/sqliteDb';
import { registrarEstoqueApi, getUltimoTanque } from '../lactacaoService';

beforeEach(() => resetarBanco());

const tanque = (quantidade: number) =>
  registrarEstoqueApi({ id_propriedade: 'p1', id_usuario: 'u1', quantidade, dt_registro: '2026-12-17' });

describe('tanque', () => {
  it('último tanque é o mais recente, não a soma', async () => {
    await tanque(100);
    const id2 = await tanque(250);
    await execute(`UPDATE producao_diaria SET createdAt = '2026-12-17T08:00:00.000Z' WHERE quantidade = 100`);
    await execute(`UPDATE producao_diaria SET createdAt = '2026-12-17T09:00:00.000Z' WHERE quantidade = 250`);
    const u = await getUltimoTanque('p1');
    expect(u).toMatchObject({ id: id2, quantidade: 250 });
  });

  it('sem registro devolve null', async () => {
    expect(await getUltimoTanque('p1')).toBeNull();
  });

  it('registrarEstoqueApi devolve o id enfileirado', async () => {
    const id = await tanque(120);
    const ops = await queryAll<any>('SELECT * FROM pending_operations');
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ entity: 'producao_diaria', operation: 'CREATE', recordId: id });
  });
});
