import { execute, queryAll, queryFirst } from '../database/db';
import { enqueue, removerOperacoesDoRegistro } from './pendingOperationsService';
import { zootecService } from './zootecnicoService';
import { sanitarioService } from './sanitarioService';
import { diaLocal, meioDiaLocal } from '../utils/lactacaoRegras';
import { motivoBaixa } from '../utils/rebanhoRegras';

export interface NovaPesagem {
  propriedadeId: string;
  bufaloId: string;
  peso: number | null;
  escore: number | null;
  tipoPesagem: string;
  extras?: { corPelagem?: string; formatoChifre?: string; porteCorporal?: string };
  quando: Date;
}

export interface NovaMedicacao {
  propriedadeId: string;
  bufaloId: string;
  idMedicao: string;
  dosagem: number;
  unidade: string;
  doenca?: string;
  /** Dia do retorno (YYYY-MM-DD); vai ao servidor como o meio-dia local desse dia. */
  dtRetorno?: string | null;
  quando: Date;
}

export type MotivoBaixa = 'Morte' | 'Venda' | 'Abate' | 'Descarte';

/** BEGIN/COMMIT em volta de `fn`; qualquer erro desfaz tudo (linhas e fila). Não aninhar. */
async function emTransacao<T>(fn: () => Promise<T>): Promise<T> {
  await execute('BEGIN');
  try {
    const r = await fn();
    await execute('COMMIT');
    return r;
  } catch (e) {
    await execute('ROLLBACK').catch(() => undefined);
    throw e;
  }
}

// Inserts sem transação própria: zootecService.add / sanitarioService.add gravam as colunas da v14
// e enfileiram o CREATE. As chaves vão no formato que o push espera (shapePesagemCreate / shapeSanitarioCreate).
async function inserirPesagem(p: NovaPesagem): Promise<string> {
  // O servidor (CreateDadoZootecnicoDto) exige peso e condição corporal; um CREATE recusado trava a fila.
  if (p.peso == null || p.escore == null) throw new Error('Pesagem precisa de peso e escore');
  const r = await zootecService.add(p.bufaloId, {
    idPropriedade: p.propriedadeId,
    peso: p.peso,
    condicaoCorporal: p.escore,
    tipoPesagem: p.tipoPesagem,
    dtRegistro: p.quando.toISOString(),
    ...p.extras,
  });
  return r.id;
}

async function inserirMedicacao(p: NovaMedicacao): Promise<string> {
  // Data pura vira meio-dia local: o servidor guarda em UTC e meia-noite voltaria um dia antes no pull.
  const dtRetorno = p.dtRetorno ? (/^\d{4}-\d{2}-\d{2}$/.test(p.dtRetorno) ? meioDiaLocal(p.dtRetorno) : p.dtRetorno) : null;
  const r = await sanitarioService.add({
    idBufalo: p.bufaloId,
    idPropriedade: p.propriedadeId,
    idMedicao: p.idMedicao,
    dtAplicacao: p.quando.toISOString(),
    dosagem: p.dosagem,
    unidade_medida: p.unidade,
    doenca: p.doenca,
    necessita_retorno: dtRetorno != null,
    dtRetorno,
  });
  return r.id;
}

/** Grava necessitaRetorno local (coluna + _raw) e bumpa updatedAt. */
async function gravarRetornoLocal(idRegistro: string, necessita: boolean): Promise<void> {
  const atual = await queryFirst<{ _raw: string }>('SELECT _raw FROM eventos_sanitarios WHERE id = ?', [idRegistro]);
  if (!atual) throw new Error(`Registro sanitário ${idRegistro} não encontrado`);
  const now = new Date().toISOString();
  const raw = { ...JSON.parse(atual._raw), necessita_retorno: necessita, necessitaRetorno: necessita, updatedAt: now };
  await execute(
    'UPDATE eventos_sanitarios SET necessitaRetorno = ?, _raw = ?, _synced = 0, updatedAt = ? WHERE id = ?',
    [necessita ? 1 : 0, JSON.stringify(raw), now, idRegistro],
  );
}

/** Fecha o retorno de um registro antigo: local e PATCH só com necessita_retorno. */
async function zerarRetorno(idRegistro: string): Promise<void> {
  await gravarRetornoLocal(idRegistro, false);
  await enqueue('eventos_sanitarios', 'UPDATE', { id: idRegistro, necessita_retorno: false });
}

export const registrarPesagem = (p: NovaPesagem): Promise<string> => emTransacao(() => inserirPesagem(p));

export const registrarMedicacao = (p: NovaMedicacao): Promise<string> => emTransacao(() => inserirMedicacao(p));

export const registrarJunto = (p: {
  pesagem: NovaPesagem;
  medicacao: NovaMedicacao;
}): Promise<{ idPesagem: string; idMedicacao: string }> =>
  emTransacao(async () => {
    const quando = p.pesagem.quando;
    const idPesagem = await inserirPesagem(p.pesagem);
    const idMedicacao = await inserirMedicacao({ ...p.medicacao, quando });
    return { idPesagem, idMedicacao };
  });

export const cumprirRetorno = (p: { idRegistroAntigo: string; nova: NovaMedicacao }): Promise<string> =>
  emTransacao(async () => {
    const id = await inserirMedicacao(p.nova);
    await zerarRetorno(p.idRegistroAntigo);
    return id;
  });

/** "Curou": fecha o retorno sem novo registro. */
export const encerrarRetorno = (idRegistro: string): Promise<void> => emTransacao(() => zerarRetorno(idRegistro));

/**
 * Desfaz "Aplicado"/"Curou": o UPDATE que fechou o retorno ainda na fila (não SENDING) → sai da fila;
 * já enviado → PATCH necessita_retorno true. Volta necessitaRetorno=1 local nos dois casos.
 */
export const reabrirRetorno = (idRegistroAntigo: string): Promise<void> =>
  emTransacao(async () => {
    // O payload guardado é o corpo do PATCH; o de fechar retorno é exatamente este (ver zerarRetorno).
    const removidas = await queryAll<{ id: string }>(
      `DELETE FROM pending_operations
       WHERE recordId = ? AND entity = 'eventos_sanitarios' AND operation = 'UPDATE'
         AND payload = ? AND status <> 'SENDING'
       RETURNING id`,
      [idRegistroAntigo, JSON.stringify({ necessita_retorno: false })],
    );
    await gravarRetornoLocal(idRegistroAntigo, true);
    if (removidas.length === 0) {
      await enqueue('eventos_sanitarios', 'UPDATE', { id: idRegistroAntigo, necessita_retorno: true });
    }
  });

/** Mesmo padrão de apagarOrdenha: CREATE ainda na fila → some de tudo; já enviado → deletedAt + DELETE. */
export const desfazerRegistro = (entidade: 'pesagens' | 'eventos_sanitarios', id: string): Promise<void> =>
  emTransacao(async () => {
    // Só leva o CREATE que ainda não foi reservado pelo envio (SENDING).
    const removidas = await queryAll<{ id: string }>(
      `DELETE FROM pending_operations
       WHERE recordId = ? AND operation = 'CREATE' AND entity = ? AND status <> 'SENDING'
       RETURNING id`,
      [id, entidade],
    );
    if (removidas.length > 0) {
      await removerOperacoesDoRegistro(id);
      await execute(`DELETE FROM ${entidade} WHERE id = ?`, [id]);
    } else {
      const now = new Date().toISOString();
      await execute(`UPDATE ${entidade} SET deletedAt = ?, updatedAt = ?, _synced = 0 WHERE id = ?`, [now, now, id]);
      await enqueue(entidade, 'DELETE', { id });
    }
  });

async function gravarStatusLocal(bufaloId: string, ativo: boolean, baixa?: { dataBaixa: string; motivoInativo: string }) {
  const atual = await queryFirst<{ _raw: string }>('SELECT _raw FROM bufalos WHERE id = ?', [bufaloId]);
  if (!atual) throw new Error(`Búfalo ${bufaloId} não encontrado`);
  const now = new Date().toISOString();
  const raw = {
    ...JSON.parse(atual._raw),
    status: ativo,
    dataBaixa: baixa?.dataBaixa ?? null,
    motivoInativo: baixa?.motivoInativo ?? null,
    updatedAt: now,
  };
  await execute('UPDATE bufalos SET status = ?, _raw = ?, _synced = 0, updatedAt = ? WHERE id = ?', [
    ativo ? 1 : 0,
    JSON.stringify(raw),
    now,
    bufaloId,
  ]);
}

export const darBaixa = (p: { bufaloId: string; motivo: MotivoBaixa; detalhe: string; data: Date }): Promise<void> =>
  emTransacao(async () => {
    const baixa = { dataBaixa: diaLocal(p.data), motivoInativo: motivoBaixa(p.motivo, p.detalhe) };
    await gravarStatusLocal(p.bufaloId, false, baixa);
    await enqueue('bufalos_status', 'UPDATE', { id: p.bufaloId, acao: 'inativar', ...baixa });
  });

/** Inativar ainda na fila (não SENDING) → sai da fila; já enviado → enfileira reativar. Status 1 nos dois casos. */
export const desfazerBaixa = (bufaloId: string): Promise<void> =>
  emTransacao(async () => {
    const removidas = await queryAll<{ id: string }>(
      `DELETE FROM pending_operations
       WHERE recordId = ? AND entity = 'bufalos_status' AND endpoint = ? AND status <> 'SENDING'
       RETURNING id`,
      [bufaloId, `/bufalos/${bufaloId}/inativar`],
    );
    await gravarStatusLocal(bufaloId, true);
    if (removidas.length === 0) await enqueue('bufalos_status', 'UPDATE', { id: bufaloId, acao: 'reativar' });
  });
