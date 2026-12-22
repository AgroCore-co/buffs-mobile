jest.mock('../../database/db', () => require('../../test-utils/sqliteDb'));
jest.mock('../../lib/apiClient', () => ({ apiFetch: jest.fn() }));
const mockGuardado = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k: string) => mockGuardado.get(k) ?? null),
  setItem: jest.fn(async (k: string, v: string) => { mockGuardado.set(k, v); }),
}));

import { execute } from '../../database/db';
import { apiFetch } from '../../lib/apiClient';
import { resetarBanco } from '../../test-utils/sqliteDb';
import { ondeEsta } from '../ondeEstaService';

const api = apiFetch as jest.Mock;
const lote = (id: string, nome: string, comMapa = true) =>
  execute(`INSERT INTO lotes (id, propriedadeId, idGrupo, updatedAt, _synced, _raw) VALUES (?, 'p', 'g', '2026-01-01', 1, ?)`, [
    id,
    JSON.stringify({ nomeLote: nome, geoMapa: comMapa ? { coordinates: [[[-48, -24], [-48.1, -24], [-48.1, -24.1], [-48, -24]]] } : null }),
  ]);
const mov = (id: string, idLote: string, dt: string, synced: number) =>
  execute(`INSERT INTO mov_lote (id, propriedadeId, idGrupo, idLoteAtual, dtEntrada, updatedAt, _synced, _raw) VALUES (?, 'p', 'g', ?, ?, '2026-01-01', ?, '{}')`, [id, idLote, dt, synced]);
const servidor = (id_lote: string) => api.mockResolvedValue({ localizacao_atual: { id_lote, desde: '2026-12-10' } });

beforeEach(async () => {
  await resetarBanco();
  mockGuardado.clear();
  api.mockReset();
  api.mockRejectedValue(new Error('sem rede'));
  await lote('a', 'Inicio 10');
  await lote('b', 'Inicio 2');
  await lote('c', 'Sem desenho', false);
});

describe('ondeEsta', () => {
  it('sem movimentação conhecida não adivinha o piquete', async () => {
    const r = await ondeEsta('g');
    expect(r.atual).toBeNull();
    expect(r.piquetes.map(p => p.nome)).toEqual(['Inicio 2', 'Inicio 10']);
    expect(r.piquetes[0].coords[0]).toEqual([-24, -48]);
  });

  it('usa o servidor e lembra quando fica sem internet', async () => {
    servidor('b');
    expect((await ondeEsta('g')).atual).toEqual({ id: 'b', nome: 'Inicio 2', desde: '2026-12-10' });
    api.mockRejectedValue(new Error('sem rede'));
    expect((await ondeEsta('g')).atual?.id).toBe('b');
  });

  it('movimentação feita no celular e não enviada vale mais que o servidor', async () => {
    servidor('b');
    await mov('m1', 'a', '2026-12-20T10:00:00.000Z', 0);
    expect((await ondeEsta('g')).atual?.id).toBe('a');
  });
});
