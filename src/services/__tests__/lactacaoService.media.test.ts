jest.mock('../../database/db', () => require('../../test-utils/sqliteDb'));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn() }));
jest.mock('../../lib/apiClient', () => ({ apiFetch: jest.fn() }));

import { execute } from '../../database/db';
import { resetarBanco } from '../../test-utils/sqliteDb';
import { getMediaBufala } from '../lactacaoService';

beforeEach(() => resetarBanco());

const ordenha = (id: string, dtOrdenha: string, qt: number) =>
  execute(
    `INSERT INTO ordenhas (id, propriedadeId, bufaloId, idCicloLactacao, dtOrdenha, qtOrdenha, updatedAt, _synced, _raw)
     VALUES (?, 'p1', 'b1', 'c1', ?, ?, '2026-12-17', 1, '{}')`,
    [id, dtOrdenha, qt],
  );

describe('getMediaBufala', () => {
  it('as 10 últimas são pelo instante, não pela ordem do texto (fusos misturados)', async () => {
    for (let i = 0; i < 10; i++) await ordenha(`a${i}`, '2026-12-17T03:30:00.000Z', 5);
    // 01:00 em -03:00 = 04:00Z: a mais recente, mas vem antes no texto
    await ordenha('novo', '2026-12-17T01:00:00-03:00', 20);
    const { media, qtdOrdenhas } = await getMediaBufala('c1');
    expect(qtdOrdenhas).toBe(11);
    expect(media).toBeCloseTo((20 + 9 * 5) / 10);
  });
});
