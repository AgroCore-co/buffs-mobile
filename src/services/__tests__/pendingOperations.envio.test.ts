jest.mock('../../database/db', () => require('../../test-utils/sqliteDb'));

import { execute, queryAll } from '../../database/db';
import { resetarBanco } from '../../test-utils/sqliteDb';
import {
  enqueue,
  getEstadoEnvio,
  tentarDeNovo,
  removerOperacoesDoRegistro,
  incrementRetry,
} from '../pendingOperationsService';

const opsDe = (recordId: string) =>
  queryAll<any>('SELECT * FROM pending_operations WHERE recordId = ?', [recordId]);

const falhar = async (recordId: string) => {
  const ops = await opsDe(recordId);
  for (const op of ops) for (let i = 0; i < 5; i++) await incrementRetry(op.id, 'erro');
};

beforeEach(() => resetarBanco());

describe('fila: estado de envio', () => {
  it('enqueue grava recordId = payload.id', async () => {
    await enqueue('ordenhas', 'CREATE', { id: 'o1', qtOrdenha: 3 });
    expect(await opsDe('o1')).toHaveLength(1);
  });

  it('enqueue sem id grava recordId nulo', async () => {
    await enqueue('mov_lote', 'CREATE', { idGrupo: 'g' });
    const rows = await queryAll<any>('SELECT recordId FROM pending_operations');
    expect(rows[0].recordId).toBeNull();
  });

  it('sem operação -> enviado', async () => {
    expect(await getEstadoEnvio(['x'])).toEqual({ x: 'enviado' });
  });

  it('lista vazia -> objeto vazio', async () => {
    expect(await getEstadoEnvio([])).toEqual({});
  });

  it('retryCount < 5 -> pendente; >= 5 -> falhou', async () => {
    await enqueue('ordenhas', 'CREATE', { id: 'a' });
    await enqueue('ordenhas', 'CREATE', { id: 'b' });
    await falhar('b');
    expect(await getEstadoEnvio(['a', 'b', 'c'])).toEqual({ a: 'pendente', b: 'falhou', c: 'enviado' });
  });

  it('varias operações: falhou prevalece sobre pendente', async () => {
    await enqueue('ordenhas', 'CREATE', { id: 'a' });
    await enqueue('ordenhas', 'UPDATE', { id: 'a' });
    const ops = await opsDe('a');
    for (let i = 0; i < 5; i++) await incrementRetry(ops[1].id, 'erro');
    expect((await getEstadoEnvio(['a'])).a).toBe('falhou');
  });

  it('tentarDeNovo zera retryCount, status e erro', async () => {
    await enqueue('ordenhas', 'CREATE', { id: 'a' });
    await falhar('a');
    await tentarDeNovo('a');
    const [op] = await opsDe('a');
    expect(op.retryCount).toBe(0);
    expect(op.status).toBe('PENDING');
    expect(op.errorMessage).toBeNull();
    expect((await getEstadoEnvio(['a'])).a).toBe('pendente');
  });

  it('removerOperacoesDoRegistro apaga e devolve a contagem', async () => {
    await enqueue('ordenhas', 'CREATE', { id: 'a' });
    await enqueue('ordenhas', 'UPDATE', { id: 'a' });
    await enqueue('ordenhas', 'CREATE', { id: 'b' });
    expect(await removerOperacoesDoRegistro('a')).toBe(2);
    expect(await opsDe('a')).toHaveLength(0);
    expect(await opsDe('b')).toHaveLength(1);
    expect(await removerOperacoesDoRegistro('zzz')).toBe(0);
  });
});
