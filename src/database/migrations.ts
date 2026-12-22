import { CREATE_TABLES_SQL, extrasPesagem, extrasSanitario, extrasBufaloV14 } from './schema';
import { execute, queryAll, queryFirst } from './db';
import { diaLocal, normalizarDataHora } from '../utils/lactacaoRegras';

const CURRENT_VERSION = 16;
const TAMANHO_BLOCO_V13 = 500;

const LEGACY_TABLES = [
  'bufalos', 'ciclos_lactacao', 'grupos', 'racas',
  'dados_zootecnicos', 'pesagens', 'medicamentos',
  'dados_sanitarios', 'eventos_sanitarios', 'alertas',
  'coberturas', 'reproducoes', 'material_genetico',
  'lotes', 'ordenhas', 'sync_meta', 'pending_operations',
  'producao_diaria', 'mov_lote',
];

export async function runMigrations(): Promise<void> {
  const row = await queryFirst<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;

  if (version >= CURRENT_VERSION) return;

  if (version === 0) {
    // Instalação limpa: recria tudo do zero
    for (const table of LEGACY_TABLES) {
      await execute(`DROP TABLE IF EXISTS ${table}`);
    }
    for (const sql of CREATE_TABLES_SQL) {
      await execute(sql);
    }
  } else {
    // Migrações incrementais — nunca dropam tabelas com dados
    if (version < 11) {
      await execute(`CREATE TABLE IF NOT EXISTS mov_lote (
        id            TEXT PRIMARY KEY,
        propriedadeId TEXT,
        idGrupo       TEXT,
        idLoteAtual   TEXT,
        dtEntrada     TEXT,
        updatedAt     TEXT NOT NULL,
        deletedAt     TEXT,
        _synced       INTEGER NOT NULL DEFAULT 0,
        _raw          TEXT NOT NULL
      )`);
      await execute(
        `CREATE INDEX IF NOT EXISTS idx_mov_lote_grupo ON mov_lote(idGrupo)`,
      );
      // v11 — tabelas de tiles offline
      await execute(`CREATE TABLE IF NOT EXISTS offline_tiles (
        propriedadeId TEXT    NOT NULL,
        z             INTEGER NOT NULL,
        x             INTEGER NOT NULL,
        y             INTEGER NOT NULL,
        data          TEXT    NOT NULL,
        PRIMARY KEY (propriedadeId, z, x, y)
      )`);
      await execute(`CREATE TABLE IF NOT EXISTS offline_tiles_meta (
        propriedadeId TEXT    PRIMARY KEY,
        downloadedAt  TEXT    NOT NULL,
        zoomMin       INTEGER NOT NULL,
        zoomMax       INTEGER NOT NULL,
        totalTiles    INTEGER NOT NULL,
        minLat        REAL    NOT NULL,
        maxLat        REAL    NOT NULL,
        minLng        REAL    NOT NULL,
        maxLng        REAL    NOT NULL
      )`);
    }
    if (version < 12) {
      // v12 — cache de dashboard de produção mensal (dados do servidor)
      await execute(`CREATE TABLE IF NOT EXISTS dashboard_producao_mensal (
        propriedadeId   TEXT NOT NULL,
        mes             TEXT NOT NULL,
        total_litros    REAL NOT NULL DEFAULT 0,
        qtd_bufalas     INTEGER NOT NULL DEFAULT 0,
        media_diaria    REAL NOT NULL DEFAULT 0,
        syncedAt        TEXT NOT NULL,
        PRIMARY KEY (propriedadeId, mes)
      )`);
      await execute(
        `CREATE INDEX IF NOT EXISTS idx_dash_prod_prop ON dashboard_producao_mensal(propriedadeId)`,
      );
    }
    if (version < 13) {
      await migrarV13();
    }
    if (version < 14) {
      // a v14 já grava as datas normalizadas; a v15 só reprocessa quem parou na v14
      await migrarV14();
    } else if (version < 15) {
      await migrarV15();
    }
    if (version < 16) {
      await migrarV16();
    }
  }

  await execute(`PRAGMA user_version = ${CURRENT_VERSION}`);
}

const parseJson = (texto: unknown): any => {
  try {
    const v = JSON.parse(String(texto));
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
};

// v13 — colunas de ordenha, coletas locais e recordId na fila. Nunca apaga dados.
async function migrarV13(): Promise<void> {
  // Idempotente: uma execução anterior pode ter parado no meio (user_version ainda 12).
  const addColuna = async (tabela: string, nome: string, tipo: string) => {
    const cols = await queryAll<{ name: string }>(`PRAGMA table_info(${tabela})`);
    if (!cols.some((c) => c.name === nome)) {
      await execute(`ALTER TABLE ${tabela} ADD COLUMN ${nome} ${tipo}`);
    }
  };
  for (const [nome, tipo] of [['dtOrdenha', 'TEXT'], ['dia', 'TEXT'], ['periodo', 'TEXT'], ['qtOrdenha', 'REAL']]) {
    await addColuna('ordenhas', nome, tipo);
  }
  await execute(
    `CREATE INDEX IF NOT EXISTS idx_ordenhas_turno ON ordenhas(idCicloLactacao, dia, periodo)`,
  );
  await execute(`CREATE TABLE IF NOT EXISTS coletas (
    id             TEXT PRIMARY KEY,
    propriedadeId  TEXT NOT NULL,
    idIndustria    TEXT NOT NULL,
    quantidade     REAL NOT NULL,
    resultadoTeste INTEGER NOT NULL,
    observacao     TEXT,
    dtColeta       TEXT NOT NULL,
    dia            TEXT NOT NULL,
    createdAt      TEXT NOT NULL
  )`);
  await execute(
    `CREATE INDEX IF NOT EXISTS idx_coletas_prop_dia ON coletas(propriedadeId, dia)`,
  );
  await addColuna('pending_operations', 'recordId', 'TEXT');
  await execute(
    `CREATE INDEX IF NOT EXISTS idx_pending_record ON pending_operations(recordId)`,
  );

  // Preenche as colunas novas numa transação só (uma UPDATE por linha em autocommit é lenta
  // num aparelho com muitas ordenhas) e lendo por blocos de rowid. Se falhar, desfaz tudo e
  // repassa o erro: user_version fica em 12 e a próxima abertura roda de novo.
  await execute('BEGIN');
  try {
    let ultimoRowid = -1;
    for (;;) {
      const bloco = await queryAll<{ rid: number; id: string; _raw: string }>(
        'SELECT rowid AS rid, id, _raw FROM ordenhas WHERE rowid > ? ORDER BY rowid LIMIT ?',
        [ultimoRowid, TAMANHO_BLOCO_V13],
      );
      if (!bloco.length) break;
      for (const o of bloco) {
        const raw = parseJson(o._raw);
        let dtOrdenha: string | null = null;
        let dia: string | null = null;
        if (typeof raw.dtOrdenha === 'string' && raw.dtOrdenha) {
          const d = diaLocal(raw.dtOrdenha);
          if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
            dtOrdenha = normalizarDataHora(raw.dtOrdenha);
            dia = d;
          }
        }
        const qt = raw.qtOrdenha == null || raw.qtOrdenha === '' ? NaN : Number(raw.qtOrdenha);
        await execute(
          'UPDATE ordenhas SET dtOrdenha = ?, dia = ?, periodo = ?, qtOrdenha = ? WHERE id = ?',
          [dtOrdenha, dia, raw.periodo ?? null, Number.isFinite(qt) ? qt : null, o.id],
        );
      }
      ultimoRowid = bloco[bloco.length - 1].rid;
    }

    const ops = await queryAll<{ id: string; payload: string }>(
      'SELECT id, payload FROM pending_operations',
    );
    for (const op of ops) {
      const recordId = parseJson(op.payload).id;
      if (recordId != null) {
        await execute('UPDATE pending_operations SET recordId = ? WHERE id = ?', [
          String(recordId),
          op.id,
        ]);
      }
    }
    await execute('COMMIT');
  } catch (e) {
    await execute('ROLLBACK').catch(() => undefined);
    throw e;
  }
}

// v14 — colunas consultáveis de pesagens, eventos sanitários e búfalos + tabela lidas.
async function migrarV14(): Promise<void> {
  const addColuna = async (tabela: string, nome: string, tipo: string) => {
    const cols = await queryAll<{ name: string }>(`PRAGMA table_info(${tabela})`);
    if (!cols.some((c) => c.name === nome)) {
      await execute(`ALTER TABLE ${tabela} ADD COLUMN ${nome} ${tipo}`);
    }
  };
  for (const a of ALVOS_V14) {
    for (const [nome, tipo] of a.colunas) await addColuna(a.tabela, nome, tipo);
  }
  await execute(
    `CREATE INDEX IF NOT EXISTS idx_pesagens_bufalo_dt ON pesagens(bufaloId, dtRegistro)`,
  );
  await execute(
    `CREATE INDEX IF NOT EXISTS idx_sanit_retorno ON eventos_sanitarios(propriedadeId, necessitaRetorno, dtRetorno)`,
  );
  await execute(`CREATE TABLE IF NOT EXISTS lidas (
    id            TEXT PRIMARY KEY,
    propriedadeId TEXT,
    estado        TEXT NOT NULL,
    criadaEm      TEXT NOT NULL,
    encerradaEm   TEXT
  )`);

  // Falhou, desfaz e user_version fica em 13.
  await preencherExtras(ALVOS_V14);
}

// v15 — datas do servidor ("2026-12-10 03:00:00+00") ficaram cruas na v14 e o julianday() não as lia.
// Reprocessa as colunas a partir de _raw com os extras que agora normalizam. Falhou, fica em 14.
async function migrarV15(): Promise<void> {
  await preencherExtras(ALVOS_V14);
}

// v16 — ordenha guardada só com o dia (meia-noite UTC) tinha `dia` um dia antes no fuso do Brasil.
async function migrarV16(): Promise<void> {
  await execute(
    `UPDATE ordenhas SET dia = substr(dtOrdenha, 1, 10)
     WHERE substr(dtOrdenha, 11) IN ('T00:00:00+00:00', 'T00:00:00Z', 'T00:00:00.000Z')`,
  );
}

type AlvoExtras = { tabela: string; colunas: [string, string][]; extras: (r: any) => Record<string, any> };

const ALVOS_V14: AlvoExtras[] = [
  {
    tabela: 'pesagens',
    colunas: [['dtRegistro', 'TEXT'], ['peso', 'REAL'], ['condicaoCorporal', 'INTEGER']],
    extras: extrasPesagem,
  },
  {
    tabela: 'eventos_sanitarios',
    colunas: [
      ['dtAplicacao', 'TEXT'], ['dtRetorno', 'TEXT'], ['necessitaRetorno', 'INTEGER'],
      ['idMedicao', 'TEXT'], ['dosagem', 'REAL'], ['unidade', 'TEXT'],
    ],
    extras: extrasSanitario,
  },
  {
    tabela: 'bufalos',
    colunas: [['nome', 'TEXT'], ['dtNascimento', 'TEXT'], ['idGrupo', 'TEXT']],
    extras: extrasBufaloV14,
  },
];

/** Recalcula as colunas extras a partir de _raw, em transação única e em blocos por rowid. */
async function preencherExtras(alvos: AlvoExtras[]): Promise<void> {
  await execute('BEGIN');
  try {
    for (const a of alvos) {
      let ultimoRowid = -1;
      for (;;) {
        const bloco = await queryAll<{ rid: number; id: string; _raw: string }>(
          `SELECT rowid AS rid, id, _raw FROM ${a.tabela} WHERE rowid > ? ORDER BY rowid LIMIT ?`,
          [ultimoRowid, TAMANHO_BLOCO_V13],
        );
        if (!bloco.length) break;
        for (const linha of bloco) {
          const extras = a.extras(parseJson(linha._raw));
          const nomes = Object.keys(extras);
          await execute(
            `UPDATE ${a.tabela} SET ${nomes.map((n) => `${n} = ?`).join(', ')} WHERE id = ?`,
            [...Object.values(extras), linha.id],
          );
        }
        ultimoRowid = bloco[bloco.length - 1].rid;
      }
    }
    await execute('COMMIT');
  } catch (e) {
    await execute('ROLLBACK').catch(() => undefined);
    throw e;
  }
}
