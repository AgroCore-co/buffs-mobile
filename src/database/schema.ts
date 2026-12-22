import { diaLocal, normalizarDataHora } from '../utils/lactacaoRegras';

export const ENTITY_PK_MAP: Record<string, string> = {
  bufalos: 'id',
  ciclos_lactacao: 'id',
  grupos: 'id',
  racas: 'id',
  pesagens: 'id',
  medicamentos: 'id',
  eventos_sanitarios: 'id',
  alertas: 'id',
  reproducoes: 'id',
  lotes: 'id',
  ordenhas: 'id',
  material_genetico: 'id',
  industrias: 'id',
};

// Campo de PK que a API retorna por entidade (antes da normalização para 'id')
export const ENTITY_API_PK_MAP: Record<string, string> = {
  bufalos: 'idBufalo',
  ciclos_lactacao: 'idCicloLactacao',
  grupos: 'idGrupo',
  racas: 'idRaca',
  pesagens: 'idZootec',
  medicamentos: 'idMedicacao',
  eventos_sanitarios: 'idSanit',
  alertas: 'idAlerta',
  reproducoes: 'idReproducao',
  lotes: 'idLote',
  ordenhas: 'idLact',
  material_genetico: 'idMaterial',
  // sync endpoint returns id_industria (snake_case)
  industrias: 'id_industria',
};

export const SYNC_ENTITY_PATH: Record<string, string> = {
  bufalos: 'bufalos',
  ciclos_lactacao: 'lactacao/ciclos',
  grupos: 'grupos',
  racas: 'racas',
  pesagens: 'zootecnico/pesagens',
  medicamentos: 'medicacoes',
  eventos_sanitarios: 'sanitario/eventos',
  alertas: 'alertas',
  reproducoes: 'reproducao',
  lotes: 'lotes',
  ordenhas: 'ordenha',
  material_genetico: 'material-genetico',
  industrias: 'laticinios',
};

function extrasOrdenha(r: any): Record<string, any> {
  const dt = typeof r.dtOrdenha === 'string' && r.dtOrdenha ? r.dtOrdenha : null;
  const dia = dt ? diaLocal(dt) : null;
  const qt = r.qtOrdenha == null || r.qtOrdenha === '' ? NaN : Number(r.qtOrdenha);
  return {
    dtOrdenha: dt ? normalizarDataHora(dt) : null,
    dia: dia && dia !== 'Invalid Date' ? dia : null,
    periodo: r.periodo ?? null,
    qtOrdenha: Number.isFinite(qt) ? qt : null,
  };
}

const pick = (r: any, ...chaves: string[]): any => {
  for (const k of chaves) if (r?.[k] != null && r[k] !== '') return r[k];
  return null;
};
const num = (v: any): number | null => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const txt = (v: any): string | null => (v == null || v === '' ? null : String(v));
// Datas do servidor chegam como "2026-12-10 03:00:00+00", que o julianday() do SQLite não entende;
// normaliza para "2026-12-10T03:00:00+00:00". Datas puras ("2026-12-10") ficam como estão.
const data = (v: any): string | null => {
  const t = txt(v);
  return t == null ? null : normalizarDataHora(t);
};

// v14 — colunas consultáveis de pesagens, eventos sanitários e búfalos (camelCase e snake_case)
export function extrasPesagem(r: any): Record<string, any> {
  const cc = num(pick(r, 'condicaoCorporal', 'condicao_corporal'));
  return {
    dtRegistro: data(pick(r, 'dtRegistro', 'dt_registro')),
    peso: num(r?.peso),
    condicaoCorporal: cc == null ? null : Math.trunc(cc),
  };
}

export function extrasSanitario(r: any): Record<string, any> {
  const nr = pick(r, 'necessitaRetorno', 'necessita_retorno');
  let necessita: number | null = null;
  if (nr != null) necessita = nr === true || nr === 1 || nr === '1' || String(nr).toLowerCase() === 'true' ? 1 : 0;
  return {
    dtAplicacao: data(pick(r, 'dtAplicacao', 'dt_aplicacao')),
    dtRetorno: data(pick(r, 'dtRetorno', 'dt_retorno')),
    necessitaRetorno: necessita,
    idMedicao: txt(pick(r, 'idMedicao', 'id_medicao', 'idMedicacao')),
    dosagem: num(r?.dosagem),
    unidade: txt(pick(r, 'unidade', 'unidadeMedida', 'unidade_medida')),
  };
}

export function extrasBufaloV14(r: any): Record<string, any> {
  return {
    nome: txt(r?.nome),
    dtNascimento: data(pick(r, 'dtNascimento', 'dt_nascimento')),
    idGrupo: txt(pick(r, 'idGrupo', 'id_grupo') ?? r?.grupo?.idGrupo),
  };
}

// Retorna colunas queryáveis por entidade (além de id/updatedAt/deletedAt/_raw)
export function getEntityExtras(entity: string, record: any): Record<string, any> {
  const idProp = { propriedadeId: record.idPropriedade ?? record.propriedadeId ?? null };
  switch (entity) {
    case 'bufalos':
      return {
        ...idProp,
        brinco: record.brinco ?? null,
        sexo: record.sexo ?? null,
        status: record.status ?? null,
        nivelMaturidade: record.nivelMaturidade ?? null,
        idRaca: record.idRaca ?? null,
        microchip: record.microchip ?? null,
        ...extrasBufaloV14(record),
      };
    case 'ciclos_lactacao':
      return { ...idProp, idBufala: record.idBufala ?? null, status: record.status ?? null };
    case 'grupos':
      return { ...idProp, nome: record.nomeGrupo ?? record.nome ?? null };
    case 'racas':
      return { nome: record.nome ?? null };
    case 'pesagens':
      return { ...idProp, bufaloId: record.idBufalo ?? record.bufaloId ?? null, ...extrasPesagem(record) };
    case 'medicamentos':
      return { ...idProp, nome: record.medicacao ?? record.nome ?? null };
    case 'eventos_sanitarios':
      return { ...idProp, bufaloId: record.idBufalo ?? record.bufaloId ?? null, ...extrasSanitario(record) };
    case 'alertas':
      return { ...idProp, lido: record.visto ? 1 : (record.lido ? 1 : 0) };
    case 'reproducoes':
      return { ...idProp, bufaloId: record.idBufala ?? record.bufaloId ?? null };
    case 'lotes':
      return { ...idProp, idGrupo: record.grupo?.idGrupo ?? record.idGrupo ?? null };
    case 'ordenhas':
      return {
        ...idProp,
        bufaloId: record.idBufala ?? record.bufaloId ?? null,
        idCicloLactacao: record.idCicloLactacao ?? null,
        ...extrasOrdenha(record),
      };
    case 'material_genetico':
      return { ...idProp };
    case 'industrias':
      return { ...idProp, nome: record.nome ?? null };
    default:
      return { ...idProp };
  }
}

export const CREATE_TABLES_SQL: string[] = [
  `CREATE TABLE IF NOT EXISTS bufalos (
    id              TEXT PRIMARY KEY,
    propriedadeId   TEXT,
    brinco          TEXT,
    sexo            TEXT,
    status          INTEGER DEFAULT 0,
    nivelMaturidade TEXT,
    idRaca          TEXT,
    microchip       TEXT,
    nome            TEXT,
    dtNascimento    TEXT,
    idGrupo         TEXT,
    updatedAt       TEXT NOT NULL,
    deletedAt       TEXT,
    _synced         INTEGER NOT NULL DEFAULT 0,
    _raw            TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_bufalos_prop ON bufalos(propriedadeId)`,
  `CREATE INDEX IF NOT EXISTS idx_bufalos_brinco ON bufalos(brinco)`,
  `CREATE TABLE IF NOT EXISTS ciclos_lactacao (
    id            TEXT PRIMARY KEY,
    propriedadeId TEXT,
    idBufala      TEXT,
    status        TEXT,
    updatedAt     TEXT NOT NULL,
    deletedAt     TEXT,
    _synced       INTEGER NOT NULL DEFAULT 0,
    _raw          TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_lactacao_prop ON ciclos_lactacao(propriedadeId)`,
  `CREATE TABLE IF NOT EXISTS grupos (
    id            TEXT PRIMARY KEY,
    propriedadeId TEXT,
    nome          TEXT,
    updatedAt     TEXT NOT NULL,
    deletedAt     TEXT,
    _synced       INTEGER NOT NULL DEFAULT 0,
    _raw          TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS racas (
    id        TEXT PRIMARY KEY,
    nome      TEXT,
    updatedAt TEXT NOT NULL,
    deletedAt TEXT,
    _synced   INTEGER NOT NULL DEFAULT 0,
    _raw      TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS pesagens (
    id            TEXT PRIMARY KEY,
    propriedadeId TEXT,
    bufaloId      TEXT,
    dtRegistro    TEXT,
    peso          REAL,
    condicaoCorporal INTEGER,
    updatedAt     TEXT NOT NULL,
    deletedAt     TEXT,
    _synced       INTEGER NOT NULL DEFAULT 0,
    _raw          TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_pesagens_bufalo ON pesagens(bufaloId)`,
  `CREATE INDEX IF NOT EXISTS idx_pesagens_bufalo_dt ON pesagens(bufaloId, dtRegistro)`,
  `CREATE TABLE IF NOT EXISTS medicamentos (
    id            TEXT PRIMARY KEY,
    propriedadeId TEXT,
    nome          TEXT,
    updatedAt     TEXT NOT NULL,
    deletedAt     TEXT,
    _synced       INTEGER NOT NULL DEFAULT 0,
    _raw          TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS eventos_sanitarios (
    id            TEXT PRIMARY KEY,
    propriedadeId TEXT,
    bufaloId      TEXT,
    tipo          TEXT,
    dtAplicacao   TEXT,
    dtRetorno     TEXT,
    necessitaRetorno INTEGER,
    idMedicao     TEXT,
    dosagem       REAL,
    unidade       TEXT,
    updatedAt     TEXT NOT NULL,
    deletedAt     TEXT,
    _synced       INTEGER NOT NULL DEFAULT 0,
    _raw          TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sanitario_bufalo ON eventos_sanitarios(bufaloId)`,
  `CREATE INDEX IF NOT EXISTS idx_sanit_retorno ON eventos_sanitarios(propriedadeId, necessitaRetorno, dtRetorno)`,
  `CREATE TABLE IF NOT EXISTS lidas (
    id            TEXT PRIMARY KEY,
    propriedadeId TEXT,
    estado        TEXT NOT NULL,
    criadaEm      TEXT NOT NULL,
    encerradaEm   TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS alertas (
    id            TEXT PRIMARY KEY,
    propriedadeId TEXT,
    lido          INTEGER DEFAULT 0,
    updatedAt     TEXT NOT NULL,
    deletedAt     TEXT,
    _synced       INTEGER NOT NULL DEFAULT 0,
    _raw          TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS reproducoes (
    id            TEXT PRIMARY KEY,
    propriedadeId TEXT,
    bufaloId      TEXT,
    tipo          TEXT,
    updatedAt     TEXT NOT NULL,
    deletedAt     TEXT,
    _synced       INTEGER NOT NULL DEFAULT 0,
    _raw          TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS material_genetico (
    id            TEXT PRIMARY KEY,
    propriedadeId TEXT,
    updatedAt     TEXT NOT NULL,
    deletedAt     TEXT,
    _synced       INTEGER NOT NULL DEFAULT 0,
    _raw          TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS lotes (
    id            TEXT PRIMARY KEY,
    propriedadeId TEXT,
    idGrupo       TEXT,
    updatedAt     TEXT NOT NULL,
    deletedAt     TEXT,
    _synced       INTEGER NOT NULL DEFAULT 0,
    _raw          TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_lotes_prop ON lotes(propriedadeId)`,
  `CREATE TABLE IF NOT EXISTS ordenhas (
    id              TEXT PRIMARY KEY,
    propriedadeId   TEXT,
    bufaloId        TEXT,
    idCicloLactacao TEXT,
    dtOrdenha       TEXT,
    dia             TEXT,
    periodo         TEXT,
    qtOrdenha       REAL,
    updatedAt       TEXT NOT NULL,
    deletedAt       TEXT,
    _synced         INTEGER NOT NULL DEFAULT 0,
    _raw            TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ordenhas_ciclo ON ordenhas(idCicloLactacao)`,
  `CREATE INDEX IF NOT EXISTS idx_ordenhas_turno ON ordenhas(idCicloLactacao, dia, periodo)`,
  `CREATE TABLE IF NOT EXISTS coletas (
    id             TEXT PRIMARY KEY,
    propriedadeId  TEXT NOT NULL,
    idIndustria    TEXT NOT NULL,
    quantidade     REAL NOT NULL,
    resultadoTeste INTEGER NOT NULL,
    observacao     TEXT,
    dtColeta       TEXT NOT NULL,
    dia            TEXT NOT NULL,
    createdAt      TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_coletas_prop_dia ON coletas(propriedadeId, dia)`,
  `CREATE TABLE IF NOT EXISTS industrias (
    id            TEXT PRIMARY KEY,
    propriedadeId TEXT,
    nome          TEXT,
    updatedAt     TEXT NOT NULL,
    deletedAt     TEXT,
    _synced       INTEGER NOT NULL DEFAULT 0,
    _raw          TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_industrias_prop ON industrias(propriedadeId)`,
  `CREATE TABLE IF NOT EXISTS mov_lote (
    id            TEXT PRIMARY KEY,
    propriedadeId TEXT,
    idGrupo       TEXT,
    idLoteAtual   TEXT,
    dtEntrada     TEXT,
    updatedAt     TEXT NOT NULL,
    deletedAt     TEXT,
    _synced       INTEGER NOT NULL DEFAULT 0,
    _raw          TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_mov_lote_grupo ON mov_lote(idGrupo)`,
  `CREATE TABLE IF NOT EXISTS producao_diaria (
    id            TEXT PRIMARY KEY,
    propriedadeId TEXT NOT NULL,
    quantidade    REAL NOT NULL,
    dtRegistro    TEXT NOT NULL,
    observacao    TEXT,
    createdAt     TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_producao_prop ON producao_diaria(propriedadeId)`,
  `CREATE TABLE IF NOT EXISTS sync_meta (
    entity        TEXT NOT NULL,
    propriedadeId TEXT NOT NULL,
    lastSyncedAt  TEXT,
    PRIMARY KEY (entity, propriedadeId)
  )`,
  `CREATE TABLE IF NOT EXISTS pending_operations (
    id           TEXT PRIMARY KEY,
    entity       TEXT NOT NULL,
    operation    TEXT NOT NULL,
    endpoint     TEXT NOT NULL,
    method       TEXT NOT NULL,
    payload      TEXT NOT NULL,
    status       TEXT NOT NULL DEFAULT 'PENDING',
    retryCount   INTEGER NOT NULL DEFAULT 0,
    errorMessage TEXT,
    createdAt    TEXT NOT NULL,
    recordId     TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_pending_record ON pending_operations(recordId)`,
  // ── Tiles offline (mapa satélite pré-baixado) ──────────────────────────────
  `CREATE TABLE IF NOT EXISTS offline_tiles (
    propriedadeId TEXT    NOT NULL,
    z             INTEGER NOT NULL,
    x             INTEGER NOT NULL,
    y             INTEGER NOT NULL,
    data          TEXT    NOT NULL,
    PRIMARY KEY (propriedadeId, z, x, y)
  )`,
  `CREATE TABLE IF NOT EXISTS offline_tiles_meta (
    propriedadeId TEXT    PRIMARY KEY,
    downloadedAt  TEXT    NOT NULL,
    zoomMin       INTEGER NOT NULL,
    zoomMax       INTEGER NOT NULL,
    totalTiles    INTEGER NOT NULL,
    minLat        REAL    NOT NULL,
    maxLat        REAL    NOT NULL,
    minLng        REAL    NOT NULL,
    maxLng        REAL    NOT NULL
  )`,
  // ── Dashboard produção mensal (cache do servidor) ──────────────────────────
  `CREATE TABLE IF NOT EXISTS dashboard_producao_mensal (
    propriedadeId   TEXT NOT NULL,
    mes             TEXT NOT NULL,
    total_litros    REAL NOT NULL DEFAULT 0,
    qtd_bufalas     INTEGER NOT NULL DEFAULT 0,
    media_diaria    REAL NOT NULL DEFAULT 0,
    syncedAt        TEXT NOT NULL,
    PRIMARY KEY (propriedadeId, mes)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_dash_prod_prop ON dashboard_producao_mensal(propriedadeId)`,
];
