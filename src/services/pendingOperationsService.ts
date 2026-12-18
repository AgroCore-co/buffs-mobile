import uuid from 'react-native-uuid';
import { execute, queryAll, queryFirst } from '../database/db';
import { resolvePushEndpoint } from './sync/pushEndpoints';

export type OperationType = 'CREATE' | 'UPDATE' | 'DELETE';

export interface PendingOperation {
  id: string;
  entity: string;
  operation: OperationType;
  endpoint: string;
  method: string;
  payload: string;
  status: 'PENDING' | 'FAILED';
  retryCount: number;
  errorMessage: string | null;
  createdAt: string;
}

export async function enqueue(entity: string, operation: OperationType, payload: object): Promise<void> {
  const { endpoint, method, body } = resolvePushEndpoint(entity, operation, payload);
  await execute(
    `INSERT INTO pending_operations
      (id, entity, operation, endpoint, method, payload, status, retryCount, createdAt, recordId)
     VALUES (?, ?, ?, ?, ?, ?, 'PENDING', 0, ?, ?)`,
    [
      String(uuid.v4()),
      entity,
      operation,
      endpoint,
      method,
      JSON.stringify(body ?? payload),
      new Date().toISOString(),
      (payload as { id?: string | null }).id ?? null,
    ]
  );
}

export async function getPending(): Promise<PendingOperation[]> {
  return queryAll<PendingOperation>(
    'SELECT * FROM pending_operations WHERE retryCount < ? ORDER BY createdAt ASC',
    [5]
  );
}

export async function markSynced(id: string): Promise<void> {
  await execute('DELETE FROM pending_operations WHERE id = ?', [id]);
}

export async function incrementRetry(id: string, errorMessage?: string): Promise<void> {
  await execute(
    `UPDATE pending_operations
     SET retryCount = retryCount + 1,
         errorMessage = ?,
         status = CASE WHEN retryCount + 1 >= 5 THEN 'FAILED' ELSE 'PENDING' END
     WHERE id = ?`,
    [errorMessage ?? null, id]
  );
}

/** Reserva a operação para envio. false = ela já saiu da fila (ex.: apagada antes do envio). */
export async function reservarOperacao(id: string): Promise<boolean> {
  const linhas = await queryAll<{ id: string }>(
    "UPDATE pending_operations SET status = 'SENDING' WHERE id = ? RETURNING id",
    [id]
  );
  return linhas.length > 0;
}

/** Operações que ficaram em SENDING por um envio interrompido voltam para a fila. */
export async function liberarOperacoesEmEnvio(): Promise<void> {
  await execute("UPDATE pending_operations SET status = 'PENDING' WHERE status = 'SENDING'");
}

export async function getFailedOperations(): Promise<PendingOperation[]> {
  return queryAll<PendingOperation>(
    'SELECT * FROM pending_operations WHERE retryCount >= 5 ORDER BY createdAt ASC'
  );
}

export async function getPendingCount(): Promise<number> {
  const row = await queryFirst<{ count: number }>(
    "SELECT COUNT(*) as count FROM pending_operations WHERE retryCount < 5"
  );
  return row?.count ?? 0;
}

export async function getFailedCount(): Promise<number> {
  const row = await queryFirst<{ count: number }>(
    "SELECT COUNT(*) as count FROM pending_operations WHERE retryCount >= 5"
  );
  return row?.count ?? 0;
}

export type EstadoEnvio = 'pendente' | 'enviado' | 'falhou';

export async function getEstadoEnvio(recordIds: string[]): Promise<Record<string, EstadoEnvio>> {
  const resultado: Record<string, EstadoEnvio> = {};
  for (const id of recordIds) resultado[id] = 'enviado';
  if (recordIds.length === 0) return resultado;

  const marcas = recordIds.map(() => '?').join(', ');
  const linhas = await queryAll<{ recordId: string; falhou: number }>(
    `SELECT recordId, MAX(CASE WHEN retryCount >= 5 THEN 1 ELSE 0 END) AS falhou
     FROM pending_operations WHERE recordId IN (${marcas}) GROUP BY recordId`,
    recordIds
  );
  for (const l of linhas) resultado[l.recordId] = l.falhou ? 'falhou' : 'pendente';
  return resultado;
}

export async function tentarDeNovo(recordId: string): Promise<void> {
  await execute(
    "UPDATE pending_operations SET retryCount = 0, status = 'PENDING', errorMessage = NULL WHERE recordId = ?",
    [recordId]
  );
}

export async function removerOperacoesDoRegistro(recordId: string): Promise<number> {
  const row = await queryFirst<{ count: number }>(
    'SELECT COUNT(*) as count FROM pending_operations WHERE recordId = ?',
    [recordId]
  );
  await execute('DELETE FROM pending_operations WHERE recordId = ?', [recordId]);
  return row?.count ?? 0;
}

// Backward-compat object export for SyncContext / SyncService that use object form
export const pendingOperationsService = {
  enqueue,
  getPending,
  markSynced,
  incrementRetry,
  getPendingCount,
  getFailedCount,
  getFailedOperations,
  getEstadoEnvio,
  tentarDeNovo,
  removerOperacoesDoRegistro,
  reservarOperacao,
  liberarOperacoesEmEnvio,
};
