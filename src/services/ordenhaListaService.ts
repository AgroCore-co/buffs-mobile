// Lista da aba Lactação: quem falta ordenhar no turno, feitas, perto de secar e secas.
// Filtro, busca, ordem, LIMIT e OFFSET ficam no SQL; em JS só se monta a LinhaOrdenha.
import dayjs from 'dayjs';
import { queryAll, queryFirst } from '../database/db';
import { diaLocal, diasDeLactacao, LIMITE_PAGINA, turnoAtual } from '../utils/lactacaoRegras';

export type FiltroOrdenha = 'falta' | 'feitas' | 'pertoDeSecar' | 'secas';
export type Situacao = 'falta' | 'feita' | 'atencao' | 'seca';

export interface OrdenhaResumo {
  id: string;
  litros: number;
  dtOrdenha: string;
  periodo: string;
  ocorrencia: string | null;
}

export interface LinhaOrdenha {
  idCiclo: string;
  idBufala: string;
  brinco: string;
  nome: string | null;
  numeroCiclo: number | null;
  dtParto: string | null;
  dtSecagemPrevista: string | null;
  dtSecagemReal: string | null;
  emLactacao: boolean;
  diasLactacao: number | null;
  pertoDeSecar: boolean;
  situacao: Situacao;
  ordenhaDoTurno: OrdenhaResumo | null;
  ultimaOrdenha: OrdenhaResumo | null;
}

const DIAS_PERTO_DE_SECAR = 30;

// SQLite não tem unaccent e lower() só conhece ASCII: troca as letras acentuadas do português.
const ACENTOS: [string, string][] = [
  ['á', 'a'], ['à', 'a'], ['â', 'a'], ['ã', 'a'], ['ä', 'a'],
  ['Á', 'a'], ['À', 'a'], ['Â', 'a'], ['Ã', 'a'], ['Ä', 'a'],
  ['é', 'e'], ['è', 'e'], ['ê', 'e'], ['É', 'e'], ['È', 'e'], ['Ê', 'e'],
  ['í', 'i'], ['ì', 'i'], ['î', 'i'], ['Í', 'i'], ['Ì', 'i'], ['Î', 'i'],
  ['ó', 'o'], ['ò', 'o'], ['ô', 'o'], ['õ', 'o'], ['ö', 'o'],
  ['Ó', 'o'], ['Ò', 'o'], ['Ô', 'o'], ['Õ', 'o'], ['Ö', 'o'],
  ['ú', 'u'], ['ù', 'u'], ['û', 'u'], ['ü', 'u'], ['Ú', 'u'], ['Ù', 'u'], ['Û', 'u'], ['Ü', 'u'],
  ['ç', 'c'], ['Ç', 'c'], ['ñ', 'n'], ['Ñ', 'n'],
];

const semAcentoSql = (expr: string): string =>
  `lower(${ACENTOS.reduce((acc, [de, para]) => `replace(${acc}, '${de}', '${para}')`, expr)})`;

const semAcento = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

const escaparLike = (s: string): string => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * CTE `todas`: um registro por ciclo em lactação e um por búfala seca (ciclo seco
 * mais recente, só para quem não tem ciclo em lactação), com a ordenha do turno e
 * a marca de perto de secar.
 */
function cteTodas(propriedadeId: string, agora: Date): { sql: string; params: any[] } {
  const hoje = diaLocal(agora);
  const turno = turnoAtual(agora);
  const limitePerto = dayjs(hoje).add(DIAS_PERTO_DE_SECAR, 'day').format('YYYY-MM-DD');
  const sql = `
    WITH base AS (
      SELECT
        c.id AS idCiclo,
        c.idBufala AS idBufala,
        b.brinco AS brinco,
        json_extract(b._raw, '$.nome') AS nome,
        COALESCE(
          json_extract(c._raw, '$.numeroCiclo'),
          json_extract(c._raw, '$.cicloAtual'),
          json_extract(c._raw, '$.numero_ciclo'),
          json_extract(c._raw, '$.ciclo_atual.numero_ciclo')
        ) AS numeroCiclo,
        COALESCE(
          json_extract(c._raw, '$.dtParto'),
          json_extract(c._raw, '$.ciclo_atual.dt_parto'),
          json_extract(c._raw, '$.cicloAtualDtParto')
        ) AS dtParto,
        json_extract(c._raw, '$.dtSecagemPrevista') AS dtSecagemPrevista,
        json_extract(c._raw, '$.dtSecagemReal') AS dtSecagemReal,
        CASE WHEN c.status = 'Em Lactação' THEN 1 ELSE 0 END AS emLactacao,
        c.updatedAt AS cicloUpdatedAt
      FROM ciclos_lactacao c
      JOIN bufalos b ON b.id = c.idBufala
      WHERE c.propriedadeId = ?
        AND c.deletedAt IS NULL
        AND c.status IN ('Em Lactação', 'Seca', 'seco')
        AND b.propriedadeId = ?
        AND b.deletedAt IS NULL
        AND IFNULL(b.status, 1) <> 0
    ),
    lac AS (SELECT * FROM base WHERE emLactacao = 1),
    sec AS (
      SELECT * FROM (
        SELECT s.*, ROW_NUMBER() OVER (
          PARTITION BY s.idBufala
          ORDER BY substr(COALESCE(s.dtSecagemReal, s.dtSecagemPrevista, ''), 1, 10) DESC,
                   substr(COALESCE(s.dtParto, ''), 1, 10) DESC,
                   s.cicloUpdatedAt DESC,
                   s.idCiclo
        ) AS rn
        FROM base s
        WHERE s.emLactacao = 0 AND s.idBufala NOT IN (SELECT idBufala FROM lac)
      ) WHERE rn = 1
    ),
    todas AS (
      SELECT idCiclo, idBufala, brinco, nome, numeroCiclo, dtParto, dtSecagemPrevista, dtSecagemReal,
        1 AS emLactacao,
        (SELECT o.dtOrdenha FROM ordenhas o
          WHERE o.idCicloLactacao = lac.idCiclo AND o.dia = ? AND o.periodo = ? AND o.deletedAt IS NULL
          ORDER BY julianday(o.dtOrdenha) DESC LIMIT 1) AS dtTurno,
        CASE WHEN dtSecagemPrevista IS NOT NULL AND substr(dtSecagemPrevista, 1, 10) <= ?
             THEN 1 ELSE 0 END AS perto
      FROM lac
      UNION ALL
      SELECT idCiclo, idBufala, brinco, nome, numeroCiclo, dtParto, dtSecagemPrevista, dtSecagemReal,
        0 AS emLactacao, NULL AS dtTurno, 0 AS perto
      FROM sec
    )`;
  return { sql, params: [propriedadeId, propriedadeId, hoje, turno, limitePerto] };
}

interface LinhaSql {
  idCiclo: string;
  idBufala: string;
  brinco: string | null;
  nome: string | null;
  numeroCiclo: number | string | null;
  dtParto: string | null;
  dtSecagemPrevista: string | null;
  dtSecagemReal: string | null;
  emLactacao: number;
  dtTurno: string | null;
  perto: number;
}

interface OrdenhaSql {
  id: string;
  idCiclo: string;
  qtOrdenha: number | null;
  dtOrdenha: string;
  periodo: string | null;
  ocorrencia: string | null;
}

const resumo = (o: OrdenhaSql | undefined): OrdenhaResumo | null =>
  o
    ? {
        id: o.id,
        litros: Number(o.qtOrdenha ?? 0),
        dtOrdenha: o.dtOrdenha,
        periodo: o.periodo ?? '',
        ocorrencia: o.ocorrencia ? String(o.ocorrencia) : null,
      }
    : null;

/** Última ordenha (geral e do turno) de cada ciclo da página. */
async function ordenhasDaPagina(
  idsCiclo: string[],
  agora: Date,
): Promise<{ turno: Map<string, OrdenhaSql>; ultima: Map<string, OrdenhaSql> }> {
  const turno = new Map<string, OrdenhaSql>();
  const ultima = new Map<string, OrdenhaSql>();
  if (idsCiclo.length === 0) return { turno, ultima };
  const marcas = idsCiclo.map(() => '?').join(', ');
  const rows = await queryAll<OrdenhaSql & { doTurno: number; rnTurno: number; rnGeral: number }>(
    `SELECT * FROM (
       SELECT o.id, o.idCicloLactacao AS idCiclo, o.qtOrdenha, o.dtOrdenha, o.periodo,
         json_extract(o._raw, '$.ocorrencia') AS ocorrencia,
         CASE WHEN o.dia = ? AND o.periodo = ? THEN 1 ELSE 0 END AS doTurno,
         ROW_NUMBER() OVER (PARTITION BY o.idCicloLactacao
           ORDER BY julianday(o.dtOrdenha) DESC, o.updatedAt DESC, o.id) AS rnGeral,
         ROW_NUMBER() OVER (PARTITION BY o.idCicloLactacao, (o.dia = ? AND o.periodo = ?)
           ORDER BY julianday(o.dtOrdenha) DESC, o.updatedAt DESC, o.id) AS rnTurno
       FROM ordenhas o
       WHERE o.idCicloLactacao IN (${marcas}) AND o.deletedAt IS NULL
     ) WHERE rnGeral = 1 OR (doTurno = 1 AND rnTurno = 1)`,
    [diaLocal(agora), turnoAtual(agora), diaLocal(agora), turnoAtual(agora), ...idsCiclo],
  );
  for (const r of rows) {
    if (r.rnGeral === 1) ultima.set(r.idCiclo, r);
    if (r.doTurno === 1 && r.rnTurno === 1) turno.set(r.idCiclo, r);
  }
  return { turno, ultima };
}

async function montarLinhas(rows: LinhaSql[], agora: Date): Promise<LinhaOrdenha[]> {
  const { turno, ultima } = await ordenhasDaPagina(rows.map((r) => r.idCiclo), agora);
  return rows.map((r) => {
    const emLactacao = r.emLactacao === 1;
    const pertoDeSecar = emLactacao && r.perto === 1;
    const ordenhaDoTurno = emLactacao ? resumo(turno.get(r.idCiclo)) : null;
    let diasLactacao: number | null = null;
    // Seca: conta até a secagem (real ou, sem ela, a prevista). Sem nenhuma das duas não
    // dá para saber: fica sem número ("Secou"), em vez de crescer todo dia até hoje.
    const fimSeca = emLactacao ? r.dtSecagemReal : r.dtSecagemReal ?? r.dtSecagemPrevista;
    if (r.dtParto && (emLactacao || fimSeca)) {
      const d = diasDeLactacao(r.dtParto, fimSeca ?? null, agora);
      diasLactacao = Number.isFinite(d) ? d : null;
    }
    const numero = r.numeroCiclo == null ? null : Number(r.numeroCiclo);
    const situacao: Situacao = !emLactacao
      ? 'seca'
      : r.dtTurno
        ? 'feita'
        : pertoDeSecar
          ? 'atencao'
          : 'falta';
    return {
      idCiclo: r.idCiclo,
      idBufala: r.idBufala,
      brinco: r.brinco ?? '',
      nome: r.nome ?? null,
      numeroCiclo: numero != null && Number.isFinite(numero) ? numero : null,
      dtParto: r.dtParto,
      dtSecagemPrevista: r.dtSecagemPrevista,
      dtSecagemReal: r.dtSecagemReal,
      emLactacao,
      diasLactacao,
      pertoDeSecar,
      situacao,
      ordenhaDoTurno,
      ultimaOrdenha: resumo(ultima.get(r.idCiclo)),
    };
  });
}

const FILTROS: Record<FiltroOrdenha, { onde: string; ordem: string }> = {
  falta: {
    onde: 'emLactacao = 1 AND dtTurno IS NULL',
    ordem: 'perto DESC, brinco COLLATE NOCASE, idCiclo',
  },
  feitas: {
    onde: 'emLactacao = 1 AND dtTurno IS NOT NULL',
    ordem: 'julianday(dtTurno) DESC, brinco COLLATE NOCASE, idCiclo',
  },
  pertoDeSecar: {
    onde: 'emLactacao = 1 AND perto = 1',
    ordem: 'substr(dtSecagemPrevista, 1, 10), brinco COLLATE NOCASE, idCiclo',
  },
  secas: {
    onde: 'emLactacao = 0',
    ordem:
      "substr(COALESCE(dtSecagemReal, dtSecagemPrevista, ''), 1, 10) DESC, brinco COLLATE NOCASE, idCiclo",
  },
};

export async function listarOrdenha(c: {
  propriedadeId: string;
  filtro: FiltroOrdenha;
  busca?: string;
  offset: number;
  limite?: number;
  agora: Date;
}): Promise<{ itens: LinhaOrdenha[]; temMais: boolean }> {
  if (!c.propriedadeId) return { itens: [], temMais: false };
  const limite = c.limite ?? LIMITE_PAGINA;
  const { sql, params } = cteTodas(c.propriedadeId, c.agora);
  const termo = semAcento((c.busca ?? '').trim());

  let onde: string;
  let ordem: string;
  const paramsOnde: any[] = [];
  if (termo) {
    // Busca ignora o filtro: em lactação e secas juntas.
    const compacto = termo.replace(/[\s-]/g, '');
    const brinco = semAcentoSql("IFNULL(brinco, '')");
    const brincoCompacto = semAcentoSql("replace(replace(IFNULL(brinco, ''), '-', ''), ' ', '')");
    const nome = semAcentoSql("IFNULL(nome, '')");
    onde = `(${brinco} LIKE ? ESCAPE '\\' OR ${nome} LIKE ? ESCAPE '\\'${
      compacto ? ` OR ${brincoCompacto} LIKE ? ESCAPE '\\'` : ''
    })`;
    paramsOnde.push(`%${escaparLike(termo)}%`, `%${escaparLike(termo)}%`);
    if (compacto) paramsOnde.push(`%${escaparLike(compacto)}%`);
    ordem = 'emLactacao DESC, brinco COLLATE NOCASE, idCiclo';
  } else {
    ({ onde, ordem } = FILTROS[c.filtro]);
  }

  const rows = await queryAll<LinhaSql>(
    `${sql}
     SELECT * FROM todas WHERE ${onde} ORDER BY ${ordem} LIMIT ? OFFSET ?`,
    [...params, ...paramsOnde, limite + 1, Math.max(0, c.offset)],
  );
  const temMais = rows.length > limite;
  const itens = await montarLinhas(rows.slice(0, limite), c.agora);
  return { itens, temMais };
}

export async function contarOrdenha(
  propriedadeId: string,
  agora: Date,
): Promise<{ falta: number; feitas: number; pertoDeSecar: number; secas: number; emLactacao: number }> {
  const vazio = { falta: 0, feitas: 0, pertoDeSecar: 0, secas: 0, emLactacao: 0 };
  if (!propriedadeId) return vazio;
  const { sql, params } = cteTodas(propriedadeId, agora);
  const r = await queryFirst<typeof vazio>(
    `${sql}
     SELECT
       IFNULL(SUM(CASE WHEN ${FILTROS.falta.onde} THEN 1 ELSE 0 END), 0) AS falta,
       IFNULL(SUM(CASE WHEN ${FILTROS.feitas.onde} THEN 1 ELSE 0 END), 0) AS feitas,
       IFNULL(SUM(CASE WHEN ${FILTROS.pertoDeSecar.onde} THEN 1 ELSE 0 END), 0) AS pertoDeSecar,
       IFNULL(SUM(CASE WHEN ${FILTROS.secas.onde} THEN 1 ELSE 0 END), 0) AS secas,
       IFNULL(SUM(emLactacao), 0) AS emLactacao
     FROM todas`,
    params,
  );
  return r
    ? {
        falta: Number(r.falta),
        feitas: Number(r.feitas),
        pertoDeSecar: Number(r.pertoDeSecar),
        secas: Number(r.secas),
        emLactacao: Number(r.emLactacao),
      }
    : vazio;
}

/** As `limite` ordenhas mais recentes do turno atual. */
export async function listarFeitasAgora(
  propriedadeId: string,
  agora: Date,
  limite = 3,
): Promise<LinhaOrdenha[]> {
  const { itens } = await listarOrdenha({ propriedadeId, filtro: 'feitas', offset: 0, limite, agora });
  return itens;
}
