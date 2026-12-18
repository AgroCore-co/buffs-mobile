import uuid from 'react-native-uuid';
import { queryAll, execute } from '../database/db';
import { enqueue } from './pendingOperationsService';
import { diaLocal } from '../utils/lactacaoRegras';
// Só tipos: apagado em tempo de execução, evita import circular com lactacaoService.
import type { Industria, ColetaRegistroPayload } from './lactacaoService';

export type UsoLaticinio = {
  idIndustria: string;
  usos90d: number;
  ultimaColeta: string | null;
};

const JANELA_USO_DIAS = 90;
const MAX_VISIVEIS = 3;

export const registrarColetaApi = async (payload: ColetaRegistroPayload): Promise<string> => {
  const id = uuid.v4() as string;
  const now = new Date().toISOString();

  await execute(
    `INSERT INTO coletas
       (id, propriedadeId, idIndustria, quantidade, resultadoTeste, observacao, dtColeta, dia, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      String(payload.idPropriedade),
      payload.idIndustria,
      payload.quantidade,
      payload.resultadoTeste ? 1 : 0,
      payload.observacao ?? null,
      payload.dtColeta,
      diaLocal(payload.dtColeta),
      now,
    ],
  );

  await enqueue('retiradas', 'CREATE', { ...payload, id });
  return id;
};

export const getColetasDoDia = async (
  propriedadeId: string,
  dia: string,
): Promise<{ id: string; nomeIndustria: string; quantidade: number; resultadoTeste: boolean }[]> => {
  if (!propriedadeId) return [];
  const rows = await queryAll<{
    id: string;
    nomeIndustria: string;
    quantidade: number;
    resultadoTeste: number;
  }>(
    `SELECT c.id AS id, COALESCE(i.nome, '') AS nomeIndustria, c.quantidade AS quantidade,
            c.resultadoTeste AS resultadoTeste
     FROM coletas c
     LEFT JOIN industrias i ON i.id = c.idIndustria
     WHERE c.propriedadeId = ? AND c.dia = ?
     ORDER BY c.createdAt ASC, c.rowid ASC`,
    [propriedadeId, dia],
  );
  return rows.map((r) => ({ ...r, resultadoTeste: !!r.resultadoTeste }));
};

export const getUsoLaticinios = async (
  propriedadeId: string,
  agora: Date,
): Promise<UsoLaticinio[]> => {
  if (!propriedadeId) return [];
  const corte = diaLocal(new Date(agora.getTime() - JANELA_USO_DIAS * 86400000));
  return queryAll<UsoLaticinio>(
    `SELECT idIndustria,
            SUM(CASE WHEN dia >= ? THEN 1 ELSE 0 END) AS usos90d,
            MAX(dtColeta) AS ultimaColeta
     FROM coletas WHERE propriedadeId = ? GROUP BY idIndustria`,
    [corte, propriedadeId],
  );
};

export const escolherLaticiniosVisiveis = (
  industrias: Industria[],
  usos: UsoLaticinio[],
): { visiveis: Industria[]; marcado: string | null; verTodos: boolean; esconderEscolha: boolean } => {
  if (industrias.length === 1) {
    return {
      visiveis: industrias,
      marcado: industrias[0].id_industria,
      verTodos: false,
      esconderEscolha: true,
    };
  }

  const uso = new Map(usos.map((u) => [u.idIndustria, u]));
  const ordenadas = [...industrias].sort((a, b) => {
    const ua = uso.get(a.id_industria);
    const ub = uso.get(b.id_industria);
    const d = (ub?.usos90d ?? 0) - (ua?.usos90d ?? 0);
    if (d !== 0) return d;
    const ra = ua?.ultimaColeta ?? '';
    const rb = ub?.ultimaColeta ?? '';
    if (ra !== rb) return ra < rb ? 1 : -1;
    return a.nome.localeCompare(b.nome, 'pt-BR');
  });

  const visiveis = ordenadas.slice(0, MAX_VISIVEIS);
  let marcado: string | null = null;
  let recente = '';
  for (const i of visiveis) {
    const ult = uso.get(i.id_industria)?.ultimaColeta;
    if (ult && ult > recente) {
      recente = ult;
      marcado = i.id_industria;
    }
  }

  return {
    visiveis,
    marcado,
    verTodos: industrias.length > MAX_VISIVEIS,
    esconderEscolha: false,
  };
};
