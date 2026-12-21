import uuid from 'react-native-uuid';
import { execute, queryAll, queryFirst } from '../database/db';
import type { RegraDose } from '../utils/rebanhoRegras';
import { listarRetornos } from './rebanhoService';

export type TipoLida = 'pesagem' | 'sanitario';

export type SelecaoLida =
  | { modo: 'curral' }
  | {
      modo: 'lista';
      lotes?: string[];
      idadeMeses?: { de?: number; ate?: number };
      sexo?: 'M' | 'F';
      comRetornoHoje?: boolean;
    };

export type ConfigLida = {
  tipo: TipoLida;
  pesagem?: { anotar: 'pesoEscore' | 'peso' | 'escore'; tipoPesagem: string };
  sanitario?: { idMedicao: string; remedio: string; regra: RegraDose };
  junto: boolean;
  selecao: SelecaoLida;
};

export type RegistroFeito = {
  idPesagem?: string;
  idMedicacao?: string;
  dose?: number;
  peso?: number;
  hora: string;
};

export type EstadoLida = {
  id: string;
  config: ConfigLida;
  ids: string[];
  feitos: Record<string, RegistroFeito>;
  naoReceberam: string[];
  deFora: string[];
};

const DIAS_POR_MES = 30.4375;

/** Ids que a seleção pega agora (a lida guarda esta foto ao começar). */
export const idsDaSelecao = async (propriedadeId: string, selecao: SelecaoLida, agora: Date): Promise<string[]> => {
  if (selecao.modo === 'curral') return [];
  const cond = ['b.propriedadeId = ?', 'b.deletedAt IS NULL', 'IFNULL(b.status, 1) <> 0'];
  const params: any[] = [propriedadeId];
  if (selecao.lotes && selecao.lotes.length > 0) {
    cond.push(`b.idGrupo IN (${selecao.lotes.map(() => '?').join(',')})`);
    params.push(...selecao.lotes);
  }
  if (selecao.sexo) {
    cond.push('b.sexo = ?');
    params.push(selecao.sexo);
  }
  const idade = selecao.idadeMeses;
  if (idade && (idade.de != null || idade.ate != null)) {
    cond.push('b.dtNascimento IS NOT NULL');
    const meses = `((julianday(?) - julianday(b.dtNascimento)) / ${DIAS_POR_MES})`;
    if (idade.de != null) {
      cond.push(`${meses} >= ?`);
      params.push(agora.toISOString(), idade.de);
    }
    if (idade.ate != null) {
      cond.push(`${meses} <= ?`);
      params.push(agora.toISOString(), idade.ate);
    }
  }
  const rows = await queryAll<{ id: string }>(
    `SELECT b.id AS id FROM bufalos b WHERE ${cond.join(' AND ')} ORDER BY b.brinco ASC`,
    params,
  );
  let ids = rows.map(r => r.id);
  if (selecao.comRetornoHoje) {
    const comRetorno = new Set(
      (await listarRetornos(propriedadeId, agora))
        .filter(r => r.situacao === 'atrasado' || r.situacao === 'hoje')
        .map(r => r.bufalo.id),
    );
    ids = ids.filter(id => comRetorno.has(id));
  }
  return ids;
};

/** Animais ativos por lote (idGrupo), para a escolha "Um lote". */
export const contarPorLote = async (propriedadeId: string): Promise<Record<string, number>> => {
  const rows = await queryAll<{ idGrupo: string; n: number }>(
    `SELECT idGrupo, COUNT(*) AS n FROM bufalos
     WHERE propriedadeId = ? AND deletedAt IS NULL AND IFNULL(status, 1) <> 0 AND idGrupo IS NOT NULL
     GROUP BY idGrupo`,
    [propriedadeId],
  );
  return Object.fromEntries(rows.map(r => [r.idGrupo, r.n]));
};

const ler = async (id: string): Promise<EstadoLida> => {
  const row = await queryFirst<{ estado: string }>('SELECT estado FROM lidas WHERE id = ?', [id]);
  if (!row) throw new Error('lida_nao_encontrada');
  return JSON.parse(row.estado) as EstadoLida;
};

const gravar = async (e: EstadoLida): Promise<EstadoLida> => {
  await execute('UPDATE lidas SET estado = ? WHERE id = ?', [JSON.stringify(e), e.id]);
  return e;
};

// Fila única: cada gravação lê e escreve o JSON inteiro, então duas ao mesmo tempo perderiam marcas.
let fila: Promise<unknown> = Promise.resolve();
const emFila = <T>(op: () => Promise<T>): Promise<T> => {
  const r = fila.then(op, op);
  fila = r.catch(() => undefined);
  return r;
};

const sem = (lista: string[], id: string) => lista.filter(x => x !== id);

export const lidaAberta = async (propriedadeId: string): Promise<EstadoLida | null> => {
  const row = await queryFirst<{ estado: string }>(
    'SELECT estado FROM lidas WHERE propriedadeId = ? AND encerradaEm IS NULL ORDER BY criadaEm DESC LIMIT 1',
    [propriedadeId],
  );
  return row ? (JSON.parse(row.estado) as EstadoLida) : null;
};

export const iniciarLida = (propriedadeId: string, config: ConfigLida, agora: Date): Promise<EstadoLida> =>
  emFila(async () => {
  if (await lidaAberta(propriedadeId)) throw new Error('lida_aberta');
  const estado: EstadoLida = {
    id: String(uuid.v4()),
    config,
    ids: await idsDaSelecao(propriedadeId, config.selecao, agora),
    feitos: {},
    naoReceberam: [],
    deFora: [],
  };
  await execute('INSERT INTO lidas (id, propriedadeId, estado, criadaEm, encerradaEm) VALUES (?, ?, ?, ?, NULL)', [
    estado.id,
    propriedadeId,
    JSON.stringify(estado),
    agora.toISOString(),
  ]);
  return estado;
  });

export const marcarFeito = (id: string, bufaloId: string, r: RegistroFeito): Promise<EstadoLida> =>
  emFila(async () => {
  const e = await ler(id);
  e.feitos[bufaloId] = r;
  e.naoReceberam = sem(e.naoReceberam, bufaloId);
  if (e.config.selecao.modo === 'lista' && !e.ids.includes(bufaloId) && !e.deFora.includes(bufaloId)) {
    e.deFora.push(bufaloId);
  }
  return gravar(e);
  });

export const desmarcarFeito = (id: string, bufaloId: string): Promise<EstadoLida> =>
  emFila(async () => {
  const e = await ler(id);
  delete e.feitos[bufaloId];
  e.deFora = sem(e.deFora, bufaloId);
  return gravar(e);
  });

export const marcarNaoRecebeu = (id: string, bufaloId: string): Promise<EstadoLida> =>
  emFila(async () => {
  const e = await ler(id);
  delete e.feitos[bufaloId];
  if (!e.naoReceberam.includes(bufaloId)) e.naoReceberam.push(bufaloId);
  return gravar(e);
  });

/** Desfaz "não vai receber": o animal volta para quem falta. */
export const desmarcarNaoRecebeu = (id: string, bufaloId: string): Promise<EstadoLida> =>
  emFila(async () => {
  const e = await ler(id);
  e.naoReceberam = sem(e.naoReceberam, bufaloId);
  return gravar(e);
  });

/**
 * "Junto" em que o animal fica sem o remédio (não vai receber, ou fechou a folha e salvou só o peso):
 * a pesagem vale sozinha. Na lida de pesagem o animal está feito; na de sanitário, não recebeu.
 */
export const desfechoSemRemedio = (tipo: TipoLida): 'feito' | 'naoRecebeu' =>
  tipo === 'pesagem' ? 'feito' : 'naoRecebeu';

export const faltam = (e: EstadoLida): string[] =>
  e.config.selecao.modo === 'curral' ? [] : e.ids.filter(i => !e.feitos[i] && !e.naoReceberam.includes(i));

export const encerrarLida = (
  id: string,
  agora: Date,
): Promise<{ feitos: number; naoReceberam: string[]; naoPassaram: string[]; totalAplicado: number; unidade: string | null }> =>
  emFila(async () => {
  const e = await ler(id);
  const naoPassaram = faltam(e);
  const lista = Object.values(e.feitos);
  await execute('UPDATE lidas SET encerradaEm = ? WHERE id = ?', [agora.toISOString(), id]);
  return {
    feitos: lista.length,
    naoReceberam: e.naoReceberam,
    naoPassaram,
    totalAplicado: lista.reduce((s, f) => s + (f.dose ?? 0), 0),
    unidade: e.config.sanitario?.regra.unidade ?? null,
  };
  });
