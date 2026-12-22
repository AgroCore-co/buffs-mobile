jest.mock('../../database/db', () => require('../../test-utils/sqliteDb'));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn() }));
jest.mock('../../lib/apiClient', () => ({ apiFetch: jest.fn() }));

import { queryAll, queryFirst } from '../../database/db';
import { resetarBanco } from '../../test-utils/sqliteDb';
import { registrarLactacaoApi, apagarOrdenha, getMediaBufala } from '../lactacaoService';
import { upsertBatch, syncService } from '../syncService';
import { apiFetch } from '../../lib/apiClient';

const payload = (dt: string, qt = 5) => ({
  id_bufala: 'b1',
  id_propriedade: 'p1',
  id_ciclo_lactacao: 'c1',
  qt_ordenha: qt,
  periodo: 'M',
  dt_ordenha: dt,
});

const ops = () => queryAll<any>('SELECT * FROM pending_operations ORDER BY createdAt');
const linha = (id: string) => queryFirst<any>('SELECT * FROM ordenhas WHERE id = ?', [id]);
const marcarEnviada = () => queryAll("DELETE FROM pending_operations WHERE operation = 'CREATE'");

beforeEach(() => resetarBanco());

describe('ordenha: gravar e apagar', () => {
  it('registrar grava colunas consultáveis e enfileira CREATE com recordId', async () => {
    const id = await registrarLactacaoApi(payload('2026-12-10T12:00:00.000Z', 7.5));
    const l = await linha(id);
    expect(l.dtOrdenha).toBe('2026-12-10T12:00:00.000Z');
    expect(l.dia).toBe('2026-12-10');
    expect(l.periodo).toBe('M');
    expect(l.qtOrdenha).toBe(7.5);
    expect(l._synced).toBe(0);
    const o = await ops();
    expect(o).toHaveLength(1);
    expect(o[0].operation).toBe('CREATE');
    expect(o[0].recordId).toBe(id);
  });

  it('apagar antes do envio remove linha e operação, sem DELETE na fila', async () => {
    const id = await registrarLactacaoApi(payload('2026-12-10T12:00:00.000Z'));
    await apagarOrdenha(id);
    expect(await linha(id)).toBeNull();
    expect(await ops()).toHaveLength(0);
  });

  it('apagar depois do envio marca deletedAt e enfileira DELETE /ordenhas/:id', async () => {
    const id = await registrarLactacaoApi(payload('2026-12-10T12:00:00.000Z'));
    await marcarEnviada();
    await apagarOrdenha(id);
    const l = await linha(id);
    expect(l.deletedAt).toBeTruthy();
    expect(l._synced).toBe(0);
    const o = await ops();
    expect(o).toHaveLength(1);
    expect(o[0].operation).toBe('DELETE');
    expect(o[0].endpoint).toBe(`/ordenhas/${id}`);
  });

  it('sync não ressuscita ordenha apagada', async () => {
    const id = await registrarLactacaoApi(payload('2026-12-10T12:00:00.000Z'));
    await marcarEnviada();
    await apagarOrdenha(id);
    await upsertBatch('ordenhas', [
      {
        id,
        idPropriedade: 'p1',
        idBufala: 'b1',
        idCicloLactacao: 'c1',
        dtOrdenha: '2026-12-10T12:00:00.000Z',
        qtOrdenha: 5,
        periodo: 'M',
        updatedAt: '2020-01-01T00:00:00.000Z',
        deletedAt: null,
      },
    ]);
    expect((await linha(id)).deletedAt).toBeTruthy();
  });

  it('média usa só as 10 últimas e ignora apagadas', async () => {
    for (let i = 1; i <= 12; i++) {
      const dia = String(i).padStart(2, '0');
      await registrarLactacaoApi(payload(`2026-11-${dia}T12:00:00.000Z`, i <= 2 ? 100 : 10));
    }
    const extra = await registrarLactacaoApi(payload('2026-11-20T12:00:00.000Z', 1000));
    await marcarEnviada();
    await apagarOrdenha(extra);
    const r = await getMediaBufala('c1');
    expect(r.media).toBe(10);
    expect(r.qtdOrdenhas).toBe(12);
    expect((await getMediaBufala('outro'))).toEqual({ media: null, qtdOrdenhas: 0 });
  });

  it('CREATE em envio (SENDING) conta como enviado: soft delete e DELETE na fila', async () => {
    const id = await registrarLactacaoApi(payload('2026-12-10T12:00:00.000Z'));
    await queryAll("UPDATE pending_operations SET status = 'SENDING' WHERE recordId = ?", [id]);
    await apagarOrdenha(id);
    expect((await linha(id)).deletedAt).toBeTruthy();
    const o = await ops();
    expect(o.map((x: any) => x.operation).sort()).toEqual(['CREATE', 'DELETE']);
  });

  it('push pula operação removida depois do getPending e reserva as demais', async () => {
    const a = await registrarLactacaoApi(payload('2026-12-10T12:00:00.000Z'));
    const b = await registrarLactacaoApi(payload('2026-12-11T12:00:00.000Z'));
    (apiFetch as jest.Mock).mockReset().mockImplementation(async () => {
      // enquanto a 1a é enviada, o usuário apaga a 2a (ainda não reservada)
      await apagarOrdenha(b);
      return {};
    });
    await (syncService as any).push();
    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect((apiFetch as jest.Mock).mock.calls[0][1].body).toContain(a);
    expect(await linha(b)).toBeNull();
    expect(await ops()).toHaveLength(0);
  });
});
