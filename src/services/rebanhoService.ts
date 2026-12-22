import { queryAll, queryFirst } from '../database/db';
import { casarTag, diasDesde, pesagemAntiga, prefixoMaisComum, RegraDose, situacaoRetorno } from '../utils/rebanhoRegras';
import { normalizarDataHora } from '../utils/lactacaoRegras';

export type FiltrosRebanho = {
  brinco?: string;
  sexo?: string;
  nivel_maturidade?: string;
  status?: boolean;
  id_raca?: string;
};

export type LinhaAnimal = {
  id: string;
  brinco: string;
  nome: string | null;
  sexo: 'M' | 'F' | null;
  maturidade: string | null;
  ativo: boolean;
  ultimoPeso: number | null;
  dtUltimoPeso: string | null;
};

export type Aviso = {
  tipo: 'prenha' | 'lactacao' | 'tratamento' | 'pesagemAntiga' | 'inativo';
  texto: string;
  /** Só em `pesagemAntiga` com pesagem: dias desde a última (sem pesagem = ausente). */
  dias?: number;
};

export type Ficha = {
  animal: LinhaAnimal & { raca: string | null; dtNascimento: string | null; grupo: string | null };
  ultimoEscore: number | null;
  ultimoRemedio: { nome: string; dt: string } | null;
  retorno: { id: string; dt: string; situacao: 'atrasado' | 'hoje' | 'proximo' | 'depois' } | null;
};

export type LinhaRetorno = {
  idRegistro: string;
  bufalo: LinhaAnimal;
  doenca: string | null;
  idMedicao: string;
  remedio: string;
  dosagem: number;
  unidade: string;
  dtRetorno: string;
  situacao: 'atrasado' | 'hoje' | 'proximo';
};

export type Remedio = { id: string; nome: string; regra: RegraDose | null; usos: number };

const LIMITE_PADRAO = 20;

const semAcento = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const COLUNAS_ANIMAL = `b.id AS id, b.brinco AS brinco, b.nome AS nome, b.sexo AS sexo,
  b.nivelMaturidade AS maturidade, b.status AS status,
  (SELECT p.peso FROM pesagens p WHERE p.bufaloId = b.id AND p.deletedAt IS NULL AND p.peso IS NOT NULL
     ORDER BY julianday(p.dtRegistro) DESC LIMIT 1) AS ultimoPeso,
  (SELECT p.dtRegistro FROM pesagens p WHERE p.bufaloId = b.id AND p.deletedAt IS NULL AND p.peso IS NOT NULL
     ORDER BY julianday(p.dtRegistro) DESC LIMIT 1) AS dtUltimoPeso`;

const paraLinha = (r: any): LinhaAnimal => ({
  id: r.id,
  brinco: r.brinco ?? '',
  nome: r.nome ?? null,
  sexo: r.sexo === 'M' || r.sexo === 'F' ? r.sexo : null,
  maturidade: r.maturidade ?? null,
  ativo: (r.status ?? 1) !== 0,
  ultimoPeso: r.ultimoPeso ?? null,
  dtUltimoPeso: r.dtUltimoPeso ?? null,
});

const condicoesFiltro = (propriedadeId: string, filtros: FiltrosRebanho) => {
  const cond = ['b.propriedadeId = ?', 'b.deletedAt IS NULL'];
  const params: any[] = [propriedadeId];
  if (filtros.brinco) {
    cond.push('b.brinco LIKE ?');
    params.push(`%${filtros.brinco}%`);
  }
  if (filtros.sexo) {
    cond.push('b.sexo = ?');
    params.push(filtros.sexo);
  }
  if (filtros.nivel_maturidade) {
    cond.push('b.nivelMaturidade = ?');
    params.push(filtros.nivel_maturidade);
  }
  cond.push(filtros.status === false ? 'IFNULL(b.status, 1) = 0' : 'IFNULL(b.status, 1) <> 0');
  if (filtros.id_raca) {
    cond.push('b.idRaca = ?');
    params.push(filtros.id_raca);
  }
  return { where: cond.join(' AND '), params };
};

export const listarRebanho = async (c: {
  propriedadeId: string;
  busca: string;
  filtros: FiltrosRebanho;
  offset: number;
  limite?: number;
}): Promise<{ itens: LinhaAnimal[]; temMais: boolean; total: number }> => {
  const limite = c.limite ?? LIMITE_PADRAO;
  const { where, params } = condicoesFiltro(c.propriedadeId, c.filtros ?? {});
  const termo = semAcento(c.busca.trim());

  if (!termo) {
    const tot = await queryFirst<{ n: number }>(`SELECT COUNT(*) AS n FROM bufalos b WHERE ${where}`, params);
    const total = tot?.n ?? 0;
    const rows = await queryAll<any>(
      `SELECT ${COLUNAS_ANIMAL} FROM bufalos b WHERE ${where} ORDER BY b.brinco ASC LIMIT ? OFFSET ?`,
      [...params, limite, c.offset],
    );
    return { itens: rows.map(paraLinha), temMais: c.offset + rows.length < total, total };
  }

  // SQLite não tira acento: acha os ids em JS e só então carrega a página
  const candidatos = await queryAll<{ id: string; brinco: string | null; nome: string | null }>(
    `SELECT b.id AS id, b.brinco AS brinco, b.nome AS nome FROM bufalos b WHERE ${where} ORDER BY b.brinco ASC`,
    params,
  );
  const ids = candidatos
    .filter(r => semAcento(r.brinco ?? '').includes(termo) || semAcento(r.nome ?? '').includes(termo))
    .map(r => r.id);
  const pagina = ids.slice(c.offset, c.offset + limite);
  if (pagina.length === 0) return { itens: [], temMais: false, total: ids.length };
  const rows = await queryAll<any>(
    `SELECT ${COLUNAS_ANIMAL} FROM bufalos b WHERE b.id IN (${pagina.map(() => '?').join(',')}) ORDER BY b.brinco ASC`,
    pagina,
  );
  return { itens: rows.map(paraLinha), temMais: c.offset + pagina.length < ids.length, total: ids.length };
};

export const buscarPorTag = async (propriedadeId: string, digitado: string): Promise<LinhaAnimal[]> => {
  const d = digitado.trim();
  if (!d) return [];
  const ativos = await queryAll<{ id: string; brinco: string | null; microchip: string | null }>(
    `SELECT id, brinco, microchip FROM bufalos
     WHERE propriedadeId = ? AND deletedAt IS NULL AND IFNULL(status, 1) <> 0`,
    [propriedadeId],
  );
  const brincos = ativos.map(a => a.brinco ?? '').filter(Boolean);
  const casados = new Set(casarTag(d, prefixoMaisComum(brincos), brincos));
  const ids = ativos
    .filter(a => (a.brinco && casados.has(a.brinco)) || (a.microchip != null && a.microchip === d))
    .map(a => a.id);
  if (ids.length === 0) return [];
  const rows = await queryAll<any>(
    `SELECT ${COLUNAS_ANIMAL} FROM bufalos b WHERE b.id IN (${ids.map(() => '?').join(',')}) ORDER BY b.brinco ASC`,
    ids,
  );
  return rows.map(paraLinha);
};

/** Animal da fazenda que usa este chip, ativo ou não (chip de animal com baixa também conta como usado). */
export const animalDoChip = async (propriedadeId: string, chip: string): Promise<LinhaAnimal | null> => {
  const rows = await queryAll<any>(
    `SELECT ${COLUNAS_ANIMAL} FROM bufalos b
     WHERE b.propriedadeId = ? AND b.deletedAt IS NULL AND UPPER(b.microchip) = UPPER(?)
     ORDER BY IFNULL(b.status, 1) DESC LIMIT 1`,
    [propriedadeId, chip.trim()],
  );
  return rows.length ? paraLinha(rows[0]) : null;
};

/** Prefixo mais comum das tags ativas da fazenda (o que a lida completa sozinha). */
export const prefixoDaFazenda = async (propriedadeId: string): Promise<string> => {
  const rows = await queryAll<{ brinco: string | null }>(
    `SELECT brinco FROM bufalos WHERE propriedadeId = ? AND deletedAt IS NULL AND IFNULL(status, 1) <> 0`,
    [propriedadeId],
  );
  return prefixoMaisComum(rows.map(r => r.brinco ?? '').filter(Boolean));
};

/** Linhas dos animais pedidos (ativos ou não), ordenadas por brinco. */
export const animaisPorIds = async (ids: string[]): Promise<LinhaAnimal[]> => {
  if (ids.length === 0) return [];
  const rows = await queryAll<any>(
    `SELECT ${COLUNAS_ANIMAL} FROM bufalos b WHERE b.id IN (${ids.map(() => '?').join(',')}) ORDER BY b.brinco ASC`,
    ids,
  );
  return rows.map(paraLinha);
};

export const getAvisos = async (bufaloId: string, agora: Date): Promise<Aviso[]> => {
  const avisos: Aviso[] = [];
  const b = await queryFirst<{ status: number | null }>('SELECT status FROM bufalos WHERE id = ?', [bufaloId]);
  if (b && (b.status ?? 1) === 0) avisos.push({ tipo: 'inativo', texto: 'Inativo' });

  // "Confirmada" sai de cena quando o parto conclui a reprodução (status vira "Concluída")
  const prenha = await queryFirst<{ id: string }>(
    `SELECT id FROM reproducoes
     WHERE bufaloId = ? AND deletedAt IS NULL AND json_extract(_raw, '$.status') = 'Confirmada' LIMIT 1`,
    [bufaloId],
  );
  if (prenha) avisos.push({ tipo: 'prenha', texto: 'Prenha' });

  const ciclo = await queryFirst<{ id: string }>(
    `SELECT id FROM ciclos_lactacao WHERE idBufala = ? AND deletedAt IS NULL AND status = 'Em Lactação' LIMIT 1`,
    [bufaloId],
  );
  if (ciclo) avisos.push({ tipo: 'lactacao', texto: 'Em lactação' });

  const trat = await queryAll<{ doenca: string | null }>(
    `SELECT json_extract(_raw, '$.doenca') AS doenca FROM eventos_sanitarios
     WHERE bufaloId = ? AND deletedAt IS NULL AND necessitaRetorno = 1 AND dtRetorno IS NOT NULL
     ORDER BY julianday(dtRetorno) ASC`,
    [bufaloId],
  );
  trat.forEach(t => avisos.push({ tipo: 'tratamento', texto: t.doenca ?? 'Tratamento' }));

  const peso = await queryFirst<{ dt: string | null }>(
    `SELECT dtRegistro AS dt FROM pesagens WHERE bufaloId = ? AND deletedAt IS NULL AND peso IS NOT NULL
     ORDER BY julianday(dtRegistro) DESC LIMIT 1`,
    [bufaloId],
  );
  const dias = diasDesde(peso?.dt ?? null, agora);
  if (pesagemAntiga(dias)) {
    avisos.push({
      tipo: 'pesagemAntiga',
      texto: dias === null ? 'Sem pesagem' : `Pesagem há ${dias} dias`,
      ...(dias === null ? {} : { dias }),
    });
  }
  return avisos;
};

export const getFicha = async (bufaloId: string, agora: Date): Promise<Ficha> => {
  const r = await queryFirst<any>(
    `SELECT ${COLUNAS_ANIMAL}, b.dtNascimento AS dtNascimento, r.nome AS raca, g.nome AS grupo
     FROM bufalos b
     LEFT JOIN racas r ON r.id = b.idRaca
     LEFT JOIN grupos g ON g.id = b.idGrupo
     WHERE b.id = ?`,
    [bufaloId],
  );
  if (!r) throw new Error('Animal não encontrado');

  const esc = await queryFirst<{ cc: number | null }>(
    `SELECT CAST(COALESCE(json_extract(_raw, '$.condicaoCorporal'), condicaoCorporal) AS REAL) AS cc FROM pesagens
     WHERE bufaloId = ? AND deletedAt IS NULL AND condicaoCorporal IS NOT NULL
     ORDER BY julianday(dtRegistro) DESC LIMIT 1`,
    [bufaloId],
  );

  const rem = await queryFirst<{ nome: string | null; dt: string }>(
    `SELECT COALESCE(json_extract(m._raw, '$.medicacao'), m.nome) AS nome, e.dtAplicacao AS dt
     FROM eventos_sanitarios e LEFT JOIN medicamentos m ON m.id = e.idMedicao
     WHERE e.bufaloId = ? AND e.deletedAt IS NULL AND e.dtAplicacao IS NOT NULL
     ORDER BY julianday(e.dtAplicacao) DESC LIMIT 1`,
    [bufaloId],
  );

  const ret = await queryFirst<{ id: string; dt: string }>(
    `SELECT id, dtRetorno AS dt FROM eventos_sanitarios
     WHERE bufaloId = ? AND deletedAt IS NULL AND necessitaRetorno = 1 AND dtRetorno IS NOT NULL
     ORDER BY julianday(dtRetorno) ASC LIMIT 1`,
    [bufaloId],
  );

  return {
    animal: { ...paraLinha(r), raca: r.raca ?? null, dtNascimento: r.dtNascimento ?? null, grupo: r.grupo ?? null },
    ultimoEscore: esc?.cc ?? null,
    ultimoRemedio: rem ? { nome: rem.nome ?? '', dt: rem.dt } : null,
    retorno: ret ? { id: ret.id, dt: ret.dt, situacao: situacaoRetorno(ret.dt, agora) } : null,
  };
};

/** Pesagem imediatamente antes de `dt` (para dizer quanto o animal ganhou ou perdeu). */
export const pesagemAnterior = async (bufaloId: string, dt: string): Promise<{ peso: number; dt: string } | null> =>
  (await queryFirst<{ peso: number; dt: string }>(
    `SELECT peso, dtRegistro AS dt FROM pesagens
     WHERE bufaloId = ? AND deletedAt IS NULL AND peso IS NOT NULL AND julianday(dtRegistro) < julianday(?)
     ORDER BY julianday(dtRegistro) DESC LIMIT 1`,
    [bufaloId, normalizarDataHora(dt)],
  )) ?? null;

export const listarRetornos = async (propriedadeId: string, agora: Date): Promise<LinhaRetorno[]> => {
  const rows = await queryAll<any>(
    `SELECT e.id AS idRegistro, json_extract(e._raw, '$.doenca') AS doenca, e.idMedicao AS idMedicao,
            COALESCE(json_extract(m._raw, '$.medicacao'), m.nome, '') AS remedio,
            e.dosagem AS dosagem, e.unidade AS unidade, e.dtRetorno AS dtRetorno, ${COLUNAS_ANIMAL}
     FROM eventos_sanitarios e
     JOIN bufalos b ON b.id = e.bufaloId
     LEFT JOIN medicamentos m ON m.id = e.idMedicao
     WHERE e.propriedadeId = ? AND e.deletedAt IS NULL AND e.necessitaRetorno = 1 AND e.dtRetorno IS NOT NULL
       AND b.deletedAt IS NULL AND IFNULL(b.status, 1) <> 0
     ORDER BY julianday(e.dtRetorno) ASC`,
    [propriedadeId],
  );
  const saida: LinhaRetorno[] = [];
  rows.forEach(r => {
    const situacao = situacaoRetorno(r.dtRetorno, agora);
    if (situacao === 'depois') return;
    saida.push({
      idRegistro: r.idRegistro,
      bufalo: paraLinha(r),
      doenca: r.doenca ?? null,
      idMedicao: r.idMedicao ?? '',
      remedio: r.remedio ?? '',
      dosagem: r.dosagem ?? 0,
      unidade: r.unidade ?? '',
      dtRetorno: r.dtRetorno,
      situacao,
    });
  });
  return saida;
};

export const contarRetornosHoje = async (propriedadeId: string, agora: Date): Promise<number> =>
  (await listarRetornos(propriedadeId, agora)).filter(r => r.situacao === 'atrasado' || r.situacao === 'hoje').length;

const num = (v: any): number | null => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const regraDoRaw = (raw: any): RegraDose | null => {
  const unidade = String(raw?.doseUnidade ?? '');
  if (Array.isArray(raw?.doseFaixas) && raw.doseFaixas.length > 0) {
    return { tipo: 'faixas', faixas: raw.doseFaixas, unidade };
  }
  const q = num(raw?.doseQuantidade);
  if (q == null) return null;
  const cadaKg = num(raw?.doseCadaKg);
  return cadaKg ? { tipo: 'porPeso', quantidade: q, cadaKg, unidade } : { tipo: 'fixa', quantidade: q, unidade };
};

export const listarRemedios = async (propriedadeId: string): Promise<Remedio[]> => {
  const rows = await queryAll<{ id: string; nome: string | null; raw: string; usos: number }>(
    `SELECT m.id AS id, m.nome AS nome, m._raw AS raw,
            (SELECT COUNT(*) FROM eventos_sanitarios e
              WHERE e.idMedicao = m.id AND e.propriedadeId = ? AND e.deletedAt IS NULL) AS usos
     FROM medicamentos m WHERE m.propriedadeId = ? AND m.deletedAt IS NULL`,
    [propriedadeId, propriedadeId],
  );
  return rows
    .map(r => {
      let raw: any = {};
      try {
        raw = JSON.parse(r.raw);
      } catch {}
      return { id: r.id, nome: raw.medicacao ?? r.nome ?? '', regra: regraDoRaw(raw), usos: r.usos };
    })
    .sort((a, b) => b.usos - a.usos || a.nome.localeCompare(b.nome, 'pt-BR'));
};

/** Raças com mais animais ativos na propriedade (as "mais usadas" do cadastro). */
export const racasMaisUsadas = async (propriedadeId: string, limite = 3): Promise<string[]> => {
  const rows = await queryAll<{ idRaca: string }>(
    `SELECT idRaca FROM bufalos
     WHERE propriedadeId = ? AND deletedAt IS NULL AND idRaca IS NOT NULL AND idRaca <> ''
     GROUP BY idRaca ORDER BY COUNT(*) DESC, idRaca ASC LIMIT ?`,
    [propriedadeId, limite],
  );
  return rows.map(r => r.idRaca);
};

/** Para "nasceu aqui": raça da mãe e o macho da última reprodução dela (se houver). */
export const sugestoesDaMae = async (
  maeId: string,
): Promise<{ idRaca: string | null; pai: { id: string; brinco: string } | null }> => {
  const mae = await queryFirst<{ idRaca: string | null }>(`SELECT idRaca FROM bufalos WHERE id = ?`, [maeId]);
  const pai = await queryFirst<{ id: string; brinco: string }>(
    `SELECT m.id AS id, m.brinco AS brinco
     FROM reproducoes r
     JOIN bufalos m ON m.id = json_extract(r._raw, '$.idBufalo') AND m.sexo = 'M' AND m.deletedAt IS NULL
     WHERE r.bufaloId = ? AND r.deletedAt IS NULL
     ORDER BY julianday(json_extract(r._raw, '$.dtEvento')) DESC LIMIT 1`,
    [maeId],
  );
  return { idRaca: mae?.idRaca || null, pai: pai ?? null };
};
