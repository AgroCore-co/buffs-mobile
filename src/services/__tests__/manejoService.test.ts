jest.mock('../../database/db', () => require('../../test-utils/sqliteDb'));

import { execute, queryAll, queryFirst } from '../../database/db';
import { resetarBanco } from '../../test-utils/sqliteDb';
import { resolvePushEndpoint } from '../sync/pushEndpoints';
import {
  cumprirRetorno,
  darBaixa,
  desfazerBaixa,
  desfazerRegistro,
  encerrarRetorno,
  registrarJunto,
  registrarMedicacao,
  registrarPesagem,
  reabrirRetorno,
} from '../manejoService';
import { listarRetornos } from '../rebanhoService';

const P = 'p1';
const B = 'b1';
const quando = new Date('2026-12-20T09:30:00-03:00');

type Op = { entity: string; operation: string; endpoint: string; method: string; payload: string; recordId: string; status: string };
const ops = () => queryAll<Op>('SELECT * FROM pending_operations ORDER BY createdAt, rowid');
const corpo = (o: Op) => JSON.parse(o.payload);

const pesagemBase = {
  propriedadeId: P,
  bufaloId: B,
  peso: 512.5,
  escore: 3,
  tipoPesagem: 'Mensal',
  quando,
};
const medicacaoBase = {
  propriedadeId: P,
  bufaloId: B,
  idMedicao: 'm1',
  dosagem: 10,
  unidade: 'mL',
  doenca: 'Mastite',
  dtRetorno: '2026-12-27',
  quando,
};

// Retorno vai como o meio-dia local do dia escolhido: o servidor guarda em UTC e o dia local não muda.
const meioDia27 = new Date(2026, 11, 27, 12, 0, 0).toISOString();

/** Simula o envio: markSynced apaga a operação da fila. */
const simularEnvio = () => execute('DELETE FROM pending_operations');

beforeEach(async () => {
  resetarBanco();
  await execute(
    `INSERT INTO bufalos (id, propriedadeId, brinco, sexo, status, updatedAt, _synced, _raw)
     VALUES (?, ?, 'T1', 'F', 1, '2026-01-01', 1, ?)`,
    [B, P, JSON.stringify({ idBufalo: B, brinco: 'T1', status: true })],
  );
});

describe('registrarPesagem', () => {
  it('recusa pesagem sem peso ou sem escore (o servidor exige os dois) e não grava nada', async () => {
    await expect(registrarPesagem({ ...pesagemBase, peso: null })).rejects.toThrow();
    await expect(registrarPesagem({ ...pesagemBase, escore: null })).rejects.toThrow();
    await expect(
      registrarJunto({ pesagem: { ...pesagemBase, escore: null }, medicacao: medicacaoBase }),
    ).rejects.toThrow();
    expect(await queryAll('SELECT id FROM pesagens')).toEqual([]);
    expect(await queryAll('SELECT id FROM eventos_sanitarios')).toEqual([]);
    expect(await ops()).toEqual([]);
  });

  it('grava as colunas e enfileira pesagens CREATE com dtRegistro e tipoPesagem', async () => {
    const id = await registrarPesagem({ ...pesagemBase, extras: { corPelagem: 'Preta' } });

    const row = await queryFirst<any>('SELECT * FROM pesagens WHERE id = ?', [id]);
    expect(row).toMatchObject({ bufaloId: B, propriedadeId: P, peso: 512.5, condicaoCorporal: 3, dtRegistro: quando.toISOString() });

    const [op] = await ops();
    expect(op).toMatchObject({ entity: 'pesagens', operation: 'CREATE', method: 'POST', recordId: id, endpoint: `/dados-zootecnicos/bufalo/${B}` });
    expect(corpo(op)).toEqual({
      id,
      peso: 512.5,
      condicaoCorporal: 3,
      corPelagem: 'Preta',
      dtRegistro: quando.toISOString(),
      tipoPesagem: 'Mensal',
    });
  });
});

describe('registrarMedicacao', () => {
  it('retorno para amanhã (meio-dia local) aparece como próximo, no dia certo', async () => {
    await registrarMedicacao({ ...medicacaoBase, dtRetorno: '2026-12-21' });
    const [r] = await listarRetornos(P, new Date('2026-12-20T22:30:00-03:00'));
    expect(r.situacao).toBe('proximo');
    expect(r.dtRetorno).toBe(new Date(2026, 11, 21, 12, 0, 0).toISOString());
  });

  it('grava as colunas e enfileira eventos_sanitarios CREATE com os campos da API', async () => {
    const id = await registrarMedicacao(medicacaoBase);

    const row = await queryFirst<any>('SELECT * FROM eventos_sanitarios WHERE id = ?', [id]);
    expect(row).toMatchObject({
      bufaloId: B, propriedadeId: P, idMedicao: 'm1', dosagem: 10, unidade: 'mL',
      dtAplicacao: quando.toISOString(), dtRetorno: meioDia27, necessitaRetorno: 1,
    });

    const [op] = await ops();
    expect(op).toMatchObject({ entity: 'eventos_sanitarios', operation: 'CREATE', endpoint: '/dados-sanitarios', method: 'POST', recordId: id });
    expect(corpo(op)).toEqual({
      id,
      idBufalo: B,
      idMedicao: 'm1',
      dtAplicacao: quando.toISOString(),
      dosagem: 10,
      unidade_medida: 'mL',
      doenca: 'Mastite',
      necessita_retorno: true,
      dtRetorno: meioDia27,
    });
  });

  it('sem retorno: necessita_retorno false e dtRetorno null', async () => {
    const id = await registrarMedicacao({ ...medicacaoBase, dtRetorno: null });
    const row = await queryFirst<any>('SELECT necessitaRetorno, dtRetorno FROM eventos_sanitarios WHERE id = ?', [id]);
    expect(row).toEqual({ necessitaRetorno: 0, dtRetorno: null });
    const [op] = await ops();
    expect(corpo(op)).toMatchObject({ necessita_retorno: false, dtRetorno: null });
  });
});

describe('registrarJunto', () => {
  it('grava os dois com a mesma data e enfileira duas operações', async () => {
    const { idPesagem, idMedicacao } = await registrarJunto({ pesagem: pesagemBase, medicacao: medicacaoBase });
    const p = await queryFirst<any>('SELECT dtRegistro FROM pesagens WHERE id = ?', [idPesagem]);
    const s = await queryFirst<any>('SELECT dtAplicacao FROM eventos_sanitarios WHERE id = ?', [idMedicacao]);
    expect(p.dtRegistro).toBe(quando.toISOString());
    expect(s.dtAplicacao).toBe(quando.toISOString());
    expect((await ops()).map((o) => [o.entity, o.recordId])).toEqual([
      ['pesagens', idPesagem],
      ['eventos_sanitarios', idMedicacao],
    ]);
  });

  it('se o segundo insert falhar, nenhum registro nem operação fica', async () => {
    await execute('DROP TABLE eventos_sanitarios');
    await expect(registrarJunto({ pesagem: pesagemBase, medicacao: medicacaoBase })).rejects.toThrow();
    expect(await queryAll('SELECT id FROM pesagens')).toEqual([]);
    expect(await ops()).toEqual([]);
  });
});

describe('desfazerRegistro', () => {
  it.each(['pesagens', 'eventos_sanitarios'] as const)('%s antes do envio: tira da fila e apaga', async (ent) => {
    const id = ent === 'pesagens' ? await registrarPesagem(pesagemBase) : await registrarMedicacao(medicacaoBase);
    await desfazerRegistro(ent, id);
    expect(await queryAll(`SELECT id FROM ${ent}`)).toEqual([]);
    expect(await ops()).toEqual([]);
  });

  it.each([
    ['pesagens', '/dados-zootecnicos/'],
    ['eventos_sanitarios', '/dados-sanitarios/'],
  ] as const)('%s depois do envio: marca deletedAt e enfileira DELETE', async (ent, rota) => {
    const id = ent === 'pesagens' ? await registrarPesagem(pesagemBase) : await registrarMedicacao(medicacaoBase);
    await simularEnvio();
    await desfazerRegistro(ent, id);
    const row = await queryFirst<any>(`SELECT deletedAt FROM ${ent} WHERE id = ?`, [id]);
    expect(row.deletedAt).not.toBeNull();
    const [op] = await ops();
    expect(op).toMatchObject({ entity: ent, operation: 'DELETE', method: 'DELETE', endpoint: `${rota}${id}`, recordId: id });
  });

  it('CREATE em envio (SENDING): não apaga a operação, enfileira DELETE', async () => {
    const id = await registrarPesagem(pesagemBase);
    await execute("UPDATE pending_operations SET status = 'SENDING'");
    await desfazerRegistro('pesagens', id);
    const lista = await ops();
    expect(lista.map((o) => [o.operation, o.status])).toEqual([['CREATE', 'SENDING'], ['DELETE', 'PENDING']]);
    expect((await queryFirst<any>('SELECT deletedAt FROM pesagens WHERE id = ?', [id])).deletedAt).not.toBeNull();
  });
});

describe('retorno', () => {
  const antigo = async () => {
    const id = await registrarMedicacao(medicacaoBase);
    await simularEnvio();
    return id;
  };

  it('cumprirRetorno cria o novo e zera o antigo com UPDATE só de necessita_retorno', async () => {
    const idAntigo = await antigo();
    const idNovo = await cumprirRetorno({ idRegistroAntigo: idAntigo, nova: { ...medicacaoBase, dtRetorno: null } });

    expect(idNovo).not.toBe(idAntigo);
    const velho = await queryFirst<any>('SELECT necessitaRetorno, _raw FROM eventos_sanitarios WHERE id = ?', [idAntigo]);
    expect(velho.necessitaRetorno).toBe(0);
    expect(JSON.parse(velho._raw).necessita_retorno).toBe(false);

    const lista = await ops();
    expect(lista.map((o) => [o.operation, o.recordId])).toEqual([['CREATE', idNovo], ['UPDATE', idAntigo]]);
    expect(lista[1]).toMatchObject({ endpoint: `/dados-sanitarios/${idAntigo}`, method: 'PATCH' });
    expect(corpo(lista[1])).toEqual({ necessita_retorno: false });
  });

  it('encerrarRetorno só zera o antigo', async () => {
    const idAntigo = await antigo();
    await encerrarRetorno(idAntigo);
    expect(await queryAll('SELECT id FROM eventos_sanitarios')).toHaveLength(1);
    const velho = await queryFirst<any>('SELECT necessitaRetorno FROM eventos_sanitarios WHERE id = ?', [idAntigo]);
    expect(velho.necessitaRetorno).toBe(0);
    const [op] = await ops();
    expect(op).toMatchObject({ entity: 'eventos_sanitarios', operation: 'UPDATE', recordId: idAntigo });
    expect(corpo(op)).toEqual({ necessita_retorno: false });
  });
});

describe('reabrirRetorno', () => {
  // dtRetorno '2026-12-27' fica dentro dos próximos 7 dias de "hoje" (20/12)
  const hoje = new Date('2026-12-20T10:00:00-03:00');
  const fechado = async () => {
    const id = await registrarMedicacao(medicacaoBase);
    await simularEnvio();
    await encerrarRetorno(id);
    return id;
  };
  const coluna = async (id: string) => {
    const r = await queryFirst<any>('SELECT necessitaRetorno, _raw, updatedAt FROM eventos_sanitarios WHERE id = ?', [id]);
    return { col: r.necessitaRetorno, raw: JSON.parse(r._raw).necessita_retorno, updatedAt: r.updatedAt };
  };

  it('antes do envio: tira o UPDATE da fila e volta necessitaRetorno 1', async () => {
    const id = await fechado();
    expect(await listarRetornos(P, hoje)).toEqual([]);
    const antes = await coluna(id);
    await new Promise((r) => setTimeout(r, 5));
    await reabrirRetorno(id);
    const depois = await coluna(id);
    expect(depois).toMatchObject({ col: 1, raw: true });
    expect(depois.updatedAt > antes.updatedAt).toBe(true);
    expect(await ops()).toEqual([]);
    expect((await listarRetornos(P, hoje)).map((r) => r.idRegistro)).toEqual([id]);
  });

  it('depois do envio: enfileira UPDATE com necessita_retorno true', async () => {
    const id = await fechado();
    await simularEnvio();
    await reabrirRetorno(id);
    expect(await coluna(id)).toMatchObject({ col: 1, raw: true });
    const [op] = await ops();
    expect(op).toMatchObject({ entity: 'eventos_sanitarios', operation: 'UPDATE', method: 'PATCH', endpoint: `/dados-sanitarios/${id}`, recordId: id });
    expect(corpo(op)).toEqual({ necessita_retorno: true });
    expect((await listarRetornos(P, hoje)).map((r) => r.idRegistro)).toEqual([id]);
  });

  it('UPDATE em envio (SENDING): mantém e enfileira UPDATE true', async () => {
    const id = await fechado();
    await execute("UPDATE pending_operations SET status = 'SENDING'");
    await reabrirRetorno(id);
    expect((await ops()).map((o) => [o.status, corpo(o).necessita_retorno])).toEqual([['SENDING', false], ['PENDING', true]]);
  });

  it('desfazer do cumprirRetorno: desfazerRegistro(novo) + reabrirRetorno(antigo) deixa a fila vazia', async () => {
    const idAntigo = await registrarMedicacao(medicacaoBase);
    await simularEnvio();
    const idNovo = await cumprirRetorno({ idRegistroAntigo: idAntigo, nova: { ...medicacaoBase, dtRetorno: null } });
    await desfazerRegistro('eventos_sanitarios', idNovo);
    await reabrirRetorno(idAntigo);
    expect(await ops()).toEqual([]);
    expect(await queryAll('SELECT id FROM eventos_sanitarios')).toEqual([{ id: idAntigo }]);
    expect((await listarRetornos(P, hoje)).map((r) => r.idRegistro)).toEqual([idAntigo]);
  });
});

describe('baixa', () => {
  const statusLocal = async () => {
    const r = await queryFirst<any>('SELECT status, _raw FROM bufalos WHERE id = ?', [B]);
    return { coluna: r.status, raw: JSON.parse(r._raw).status };
  };

  it('darBaixa: status 0 e operação de inativar com o motivo', async () => {
    await darBaixa({ bufaloId: B, motivo: 'Morte', detalhe: ' picada ', data: quando });
    expect(await statusLocal()).toEqual({ coluna: 0, raw: false });
    const [op] = await ops();
    expect(op).toMatchObject({ entity: 'bufalos_status', operation: 'UPDATE', method: 'POST', endpoint: `/bufalos/${B}/inativar`, recordId: B });
    expect(corpo(op)).toEqual({ dataBaixa: '2026-12-20', motivoInativo: 'Morte — picada' });
  });

  it('desfazerBaixa antes do envio: remove a operação e volta status 1', async () => {
    await darBaixa({ bufaloId: B, motivo: 'Venda', detalhe: '', data: quando });
    await desfazerBaixa(B);
    expect(await statusLocal()).toEqual({ coluna: 1, raw: true });
    expect(await ops()).toEqual([]);
  });

  it('desfazerBaixa depois do envio: enfileira reativar', async () => {
    await darBaixa({ bufaloId: B, motivo: 'Abate', detalhe: '', data: quando });
    await simularEnvio();
    await desfazerBaixa(B);
    expect(await statusLocal()).toEqual({ coluna: 1, raw: true });
    const [op] = await ops();
    expect(op).toMatchObject({ entity: 'bufalos_status', operation: 'UPDATE', method: 'POST', endpoint: `/bufalos/${B}/reativar`, recordId: B });
  });

  it('desfazerBaixa com inativar em envio (SENDING): mantém e enfileira reativar', async () => {
    await darBaixa({ bufaloId: B, motivo: 'Descarte', detalhe: '', data: quando });
    await execute("UPDATE pending_operations SET status = 'SENDING'");
    await desfazerBaixa(B);
    expect((await ops()).map((o) => o.endpoint)).toEqual([`/bufalos/${B}/inativar`, `/bufalos/${B}/reativar`]);
  });

  it('desfazerBaixa não mexe em outras operações do búfalo', async () => {
    await execute(
      `INSERT INTO pending_operations (id, entity, operation, endpoint, method, payload, status, retryCount, createdAt, recordId)
       VALUES ('x', 'bufalos', 'UPDATE', '/bufalos/${B}', 'PATCH', '{}', 'PENDING', 0, '2026-01-01', ?)`,
      [B],
    );
    await darBaixa({ bufaloId: B, motivo: 'Morte', detalhe: '', data: quando });
    await desfazerBaixa(B);
    expect((await ops()).map((o) => o.entity)).toEqual(['bufalos']);
  });
});

describe('pushEndpoints bufalos_status', () => {
  it('inativar → POST /bufalos/:id/inativar com dataBaixa e motivoInativo', () => {
    expect(
      resolvePushEndpoint('bufalos_status', 'UPDATE', { id: 'x', acao: 'inativar', dataBaixa: '2026-12-20', motivoInativo: 'Morte' }),
    ).toEqual({ endpoint: '/bufalos/x/inativar', method: 'POST', body: { dataBaixa: '2026-12-20', motivoInativo: 'Morte' } });
  });

  it('reativar → POST /bufalos/:id/reativar', () => {
    expect(resolvePushEndpoint('bufalos_status', 'UPDATE', { id: 'x', acao: 'reativar' })).toEqual({
      endpoint: '/bufalos/x/reativar',
      method: 'POST',
      body: {},
    });
  });
});
