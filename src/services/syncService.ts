import NetInfo from '@react-native-community/netinfo';
import { apiFetch } from '../lib/apiClient';
import { execute, queryFirst } from '../database/db';
import { ENTITY_PK_MAP, ENTITY_API_PK_MAP, SYNC_ENTITY_PATH, getEntityExtras } from '../database/schema';
import { getPending, markSynced, incrementRetry, reservarOperacao, liberarOperacoesEmEnvio } from './pendingOperationsService';
import { normalizarDataHora } from '../utils/lactacaoRegras';

async function isConnected(): Promise<boolean> {
  const state = await NetInfo.fetch();
  return !!(state.isConnected && state.isInternetReachable);
}

export async function upsertBatch(entity: string, records: any[]): Promise<void> {
  const pk = ENTITY_PK_MAP[entity];

  for (const record of records) {
    const deletedAt = record.deletedAt ?? record.deleted_at ?? null;
    const updatedAt = record.updatedAt ?? record.updated_at ?? new Date().toISOString();

    if (deletedAt) {
      await execute(
        `UPDATE ${entity} SET deletedAt = ?, updatedAt = ? WHERE ${pk} = ?`,
        [deletedAt, updatedAt, record[pk]]
      );
      continue;
    }

    const extras = getEntityExtras(entity, record);
    const colNames = [pk, 'updatedAt', 'deletedAt', '_synced', '_raw', ...Object.keys(extras)];
    const colVals = [
      record[pk],
      updatedAt,
      null,
      1,
      JSON.stringify(record),
      ...Object.values(extras),
    ];
    const placeholders = colVals.map(() => '?').join(', ');
    const updateSet = [
      'updatedAt = excluded.updatedAt',
      '_raw = excluded._raw',
      '_synced = 1',
      ...Object.keys(extras).map(k => `${k} = excluded.${k}`),
    ].join(', ');

    await execute(
      `INSERT INTO ${entity} (${colNames.join(', ')}) VALUES (${placeholders})
       ON CONFLICT(${pk}) DO UPDATE SET ${updateSet}
       WHERE _synced = 1 OR excluded.updatedAt > ${entity}.updatedAt`,
      colVals
    );
  }
}

const CORE_ENTITIES = ['bufalos', 'ciclos_lactacao', 'reproducoes'];

class SyncService {
  private running = false;

  async sync(propriedadeId: string): Promise<void> {
    if (this.running || !(await isConnected())) return;
    this.running = true;
    try {
      await this.push();
      await this.pull(propriedadeId);
    } finally {
      this.running = false;
    }
  }

  // Syncs somente entidades core (bufalos, ciclos_lactacao, reproducoes) + push.
  // Usado na tela de sync inicial para liberar o app rapidamente.
  async syncCore(
    propriedadeId: string,
    onProgress?: (done: number, total: number) => void,
  ): Promise<void> {
    if (this.running || !(await isConnected())) return;
    this.running = true;
    try {
      await this.push();
      const total = CORE_ENTITIES.length;
      for (let i = 0; i < total; i++) {
        await this.pullEntity(CORE_ENTITIES[i], propriedadeId);
        onProgress?.(i + 1, total);
      }
    } finally {
      this.running = false;
    }
  }

  async push(): Promise<void> {
    // sobras de um envio interrompido (app fechado no meio) voltam para a fila
    await liberarOperacoesEmEnvio();
    const pending = await getPending();
    for (const op of pending) {
      // reserva a operação; se sumiu da fila (ex.: ordenha apagada antes do envio), pula
      if ((await reservarOperacao(op.id)) === false) continue;
      try {
        try {
          await apiFetch(op.endpoint, { method: op.method, body: op.payload });
        } catch (err: any) {
          // DELETE de algo que o servidor não tem (nunca chegou lá): já está apagado.
          const ehDelete = op.operation === 'DELETE' || String(op.method).toUpperCase() === 'DELETE';
          if (!(ehDelete && err?.status === 404)) throw err;
        }
        await markSynced(op.id);
        const pk = ENTITY_PK_MAP[op.entity];
        if (pk) {
          const localId = JSON.parse(op.payload)[pk] ?? JSON.parse(op.payload).id;
          if (localId) {
            await execute(`UPDATE ${op.entity} SET _synced = 1 WHERE ${pk} = ? OR id = ?`, [localId, localId]);
          }
        }
      } catch (err: any) {
        const errMsg = err?.message ?? String(err);
        console.error(
          `[sync] push falhou — entity: ${op.entity}, op: ${op.operation}, endpoint: ${op.endpoint}\n` +
          `Payload: ${op.payload}\nErro: ${errMsg}`
        );
        await incrementRetry(op.id, errMsg);
        // CREATE failure may leave dependent ops (CREATE B, UPDATE A) without a server-side id.
        // Stop the queue so order is preserved on the next retry.
        if (op.operation === 'CREATE') break;
      }
    }
  }

  private async pullIndustrias(propriedadeId: string): Promise<void> {
    try {
      const records: any[] = await apiFetch(`/laticinios/propriedade/${propriedadeId}`);
      if (!Array.isArray(records) || records.length === 0) return;
      const normalized = records.map((r: any) => ({
        ...r,
        id: r.id_industria ?? r.idIndustria ?? r.id,
        propriedadeId,
        updatedAt: new Date().toISOString(),
      }));
      await upsertBatch('industrias', normalized);
    } catch (err) {
      console.warn('[sync] pullIndustrias falhou:', err);
    }
  }

  private async pullEntity(entity: string, propriedadeId: string): Promise<void> {
    if (entity === 'industrias') {
      return this.pullIndustrias(propriedadeId);
    }
    // material_genetico usa o endpoint flat /sync/material-genetico (incremental, offline-first)
    // — o caso especial paginado foi removido após a criação do endpoint flat no backend.
    try {
      const syncPropId = entity === 'racas' ? 'global' : propriedadeId;
      const meta = await queryFirst<{ lastSyncedAt: string | null }>(
        'SELECT lastSyncedAt FROM sync_meta WHERE entity = ? AND propriedadeId = ?',
        [entity, syncPropId]
      );

      const path = SYNC_ENTITY_PATH[entity];
      const qs = new URLSearchParams();
      if (entity !== 'racas') {
        qs.append('propriedadeId', propriedadeId);
      }
      if (meta?.lastSyncedAt) qs.append('updated_at', meta.lastSyncedAt);

      const response = await apiFetch(`/sync/${path}?${qs.toString()}`);

      const data = Array.isArray(response) ? response : response.data || [];
      const syncedAt = response.synced_at || response.meta?.synced_at || new Date().toISOString();

      // Garante que cada registro tem campo 'id', mesmo que a API retorne só o PK original
      const apiPk = ENTITY_API_PK_MAP[entity];
      const normalizedData = data.map((record: any) => ({
        ...record,
        id: record.id ?? (apiPk ? record[apiPk] : null),
      }));

      await upsertBatch(entity, normalizedData);

      await execute(
        `INSERT OR REPLACE INTO sync_meta (entity, propriedadeId, lastSyncedAt) VALUES (?, ?, ?)`,
        [entity, syncPropId, syncedAt]
      );
    } catch (err) {
      console.warn(`[sync] pullEntity falhou para "${entity}":`, err);
    }
  }

  /**
   * Busca os últimos N registros de produção diária do servidor e os mescla na
   * tabela local. Chamado após o push para que registros recém-enviados offline
   * apareçam corretamente (com o id definitivo do servidor).
   */
  private async pullProducaoDiaria(propriedadeId: string, limit = 10): Promise<void> {
    try {
      const response = await apiFetch(
        `/producao-diaria/propriedade/${propriedadeId}?limit=${limit}&page=1`,
      );
      const records: any[] = response?.data ?? (Array.isArray(response) ? response : []);
      if (!records.length) return;

      for (const r of records) {
        const id = r.id_estoque ?? r.id;
        if (!id) continue;
        const quantidade = parseFloat(r.quantidade ?? '0');
        // dt_registro pode vir como "2026-05-25 03:00:00+00": guarda o instante inteiro
        // (normalizado). Cortar em 10 caracteres dava o dia UTC, não o dia local.
        const dtRegistro = normalizarDataHora(String(r.dt_registro ?? r.dtRegistro ?? ''));
        const createdAt  = r.created_at ?? r.createdAt ?? new Date().toISOString();

        await execute(
          `INSERT INTO producao_diaria (id, propriedadeId, quantidade, dtRegistro, observacao, createdAt)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             quantidade  = excluded.quantidade,
             dtRegistro  = excluded.dtRegistro,
             observacao  = excluded.observacao`,
          [id, propriedadeId, quantidade, dtRegistro, r.observacao ?? null, createdAt],
        );
      }
    } catch (err) {
      console.warn('[sync] pullProducaoDiaria falhou:', err);
    }
  }

  private async pull(propriedadeId: string): Promise<void> {
    const entities = Object.keys(ENTITY_PK_MAP);
    await Promise.allSettled([
      ...entities.map(e => this.pullEntity(e, propriedadeId)),
      this.pullProducaoDiaria(propriedadeId),
    ]);
  }
}

export const syncService = new SyncService();
