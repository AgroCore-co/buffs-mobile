jest.mock('../../database/db', () => require('../../test-utils/sqliteDb'));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn() }));
jest.mock('../../lib/apiClient', () => ({ apiFetch: jest.fn() }));

import { execute, queryFirst } from '../../database/db';
import { resetarBanco } from '../../test-utils/sqliteDb';
import { getEntityExtras } from '../../database/schema';
import { desfazerRegistro } from '../manejoService';
import { pesagemAnterior } from '../rebanhoService';
import sanitarioService from '../sanitarioService';
import zootecService from '../zootecnicoService';

const pesagem = (id: string, dt: string, peso: string) =>
  execute(
    `INSERT INTO pesagens (id, bufaloId, dtRegistro, peso, updatedAt, _synced, _raw) VALUES (?, 'b', ?, ?, '2026-01-01', 1, ?)`,
    [id, dt.replace(' ', 'T').replace('+00', '+00:00'), Number(peso), JSON.stringify({ id, peso, dtRegistro: dt })],
  );

const remedio = async (raw: any) => {
  const x = getEntityExtras('eventos_sanitarios', raw);
  await execute(
    `INSERT INTO eventos_sanitarios (id, bufaloId, idMedicao, necessitaRetorno, updatedAt, _synced, _raw) VALUES (?, 'b', ?, ?, '2026-01-01', 1, ?)`,
    [raw.id, x.idMedicao, x.necessitaRetorno, JSON.stringify(raw)],
  );
};
const enviado = async () => JSON.parse((await queryFirst<any>(`SELECT payload FROM pending_operations WHERE operation = 'UPDATE'`)).payload);

beforeEach(async () => {
  await resetarBanco();
  for (const [id, nome] of [['m1', 'Ivermectina'], ['m2', 'Aftosa']]) {
    await execute(`INSERT INTO medicamentos (id, nome, updatedAt, _synced, _raw) VALUES (?, ?, '2026-01-01', 1, ?)`, [id, nome, JSON.stringify({ id, medicacao: nome })]);
  }
});

it('pesagemAnterior acha a pesagem logo antes, com a data como veio do servidor', async () => {
  await pesagem('p1', '2026-05-08 00:00:00+00', '607.42');
  await pesagem('p2', '2026-07-31 00:00:00+00', '607.88');
  await pesagem('p3', '2026-10-29 00:00:00+00', '596.36');
  expect((await pesagemAnterior('b', '2026-10-29 00:00:00+00'))?.peso).toBe(607.88);
  expect(await pesagemAnterior('b', '2026-05-08 00:00:00+00')).toBeNull();
});

it('registro apagado some do histórico e vai para a fila', async () => {
  await pesagem('p1', '2026-05-08 00:00:00+00', '607.42');
  await pesagem('p2', '2026-07-31 00:00:00+00', '607.88');
  await desfazerRegistro('pesagens', 'p2');
  const h = await zootecService.getHistorico('b');
  expect(h.data.map((d: any) => d.id)).toEqual(['p1']);
  expect(h.meta.total).toBe(1);
  expect((await queryFirst<any>(`SELECT operation FROM pending_operations`)).operation).toBe('DELETE');
});

it('trocar o remédio troca o nome mostrado', async () => {
  await remedio({ id: 's1', idMedicao: 'm1', dosagem: '1.00', medicacoe: { medicacao: 'Ivermectina' } });
  await sanitarioService.update('s1', { idMedicao: 'm2', dosagem: 2 });
  expect((await sanitarioService.getHistorico('b')).data[0].nome_medicamento).toBe('Aftosa');
});

it('tirar o retorno vale mesmo com o nome antigo do campo gravado', async () => {
  await remedio({ id: 's1', idMedicao: 'm1', necessita_retorno: true, necessitaRetorno: true, unidade_medida: 'dose' });
  await sanitarioService.update('s1', { necessitaRetorno: false, unidadeMedida: 'mL' });
  const p = await enviado();
  expect(p.necessita_retorno ?? p.necessitaRetorno).toBe(false);
  expect(p.unidade_medida ?? p.unidadeMedida).toBe('mL');
  expect((await queryFirst<any>(`SELECT necessitaRetorno AS n FROM eventos_sanitarios`)).n).toBe(0);
});
