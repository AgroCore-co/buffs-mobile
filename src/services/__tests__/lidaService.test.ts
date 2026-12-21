jest.mock('../../database/db', () => require('../../test-utils/sqliteDb'));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn() }));
jest.mock('../../lib/apiClient', () => ({ apiFetch: jest.fn() }));

import { execute } from '../../database/db';
import { resetarBanco } from '../../test-utils/sqliteDb';
import {
  ConfigLida,
  contarPorLote,
  idsDaSelecao,
  desmarcarFeito,
  desmarcarNaoRecebeu,
  desfechoSemRemedio,
  encerrarLida,
  faltam,
  iniciarLida,
  lidaAberta,
  marcarFeito,
  marcarNaoRecebeu,
} from '../lidaService';

const P = 'p1';
const agora = new Date('2026-12-20T08:00:00-03:00');

const bufalo = (
  id: string,
  brinco: string,
  extra: { grupo?: string; sexo?: string; nasc?: string | null; status?: number } = {},
) =>
  execute(
    `INSERT INTO bufalos (id, propriedadeId, brinco, sexo, idGrupo, dtNascimento, status, updatedAt, deletedAt, _synced, _raw)
     VALUES (?, ?, ?, ?, ?, ?, ?, '2026-01-01', NULL, 1, '{}')`,
    [id, P, brinco, extra.sexo ?? 'F', extra.grupo ?? null, extra.nasc ?? null, extra.status ?? 1],
  );

const lista = (selecao: any = { modo: 'lista', lotes: ['g1'] }): ConfigLida => ({
  tipo: 'sanitario',
  sanitario: { idMedicao: 'm1', remedio: 'Ivermectina', regra: { tipo: 'fixa', quantidade: 5, unidade: 'ml' } },
  junto: false,
  selecao,
});

beforeEach(async () => {
  resetarBanco();
  await bufalo('a', '003', { grupo: 'g1' });
  await bufalo('b', '001', { grupo: 'g1' });
  await bufalo('c', '002', { grupo: 'g2' });
});

describe('lidaService', () => {
  it('fotografa os ids do lote ordenados por brinco e não muda se um animal é inativado depois', async () => {
    const e = await iniciarLida(P, lista(), agora);
    expect(e.ids).toEqual(['b', 'a']);
    await execute('UPDATE bufalos SET status = 0 WHERE id = ?', ['a']);
    expect((await lidaAberta(P))!.ids).toEqual(['b', 'a']);
  });

  it('modo curral não tem ids e faltam é vazio; feito não vai para deFora', async () => {
    const e = await iniciarLida(P, lista({ modo: 'curral' }), agora);
    expect(e.ids).toEqual([]);
    const e2 = await marcarFeito(e.id, 'c', { hora: 'x', dose: 5 });
    expect(faltam(e2)).toEqual([]);
    expect(e2.deFora).toEqual([]);
  });

  it('marcarFeito tira de faltam; desmarcar devolve', async () => {
    const e = await iniciarLida(P, lista(), agora);
    const e2 = await marcarFeito(e.id, 'b', { hora: 'x', dose: 5 });
    expect(faltam(e2)).toEqual(['a']);
    expect(faltam(await desmarcarFeito(e.id, 'b'))).toEqual(['b', 'a']);
  });

  it('não recebeu sai de faltam', async () => {
    const e = await iniciarLida(P, lista(), agora);
    const e2 = await marcarNaoRecebeu(e.id, 'a');
    expect(faltam(e2)).toEqual(['b']);
    expect(e2.naoReceberam).toEqual(['a']);
  });

  it('tag fora da lista entra em deFora uma vez só', async () => {
    const e = await iniciarLida(P, lista(), agora);
    await marcarFeito(e.id, 'c', { hora: 'x' });
    const e2 = await marcarFeito(e.id, 'c', { hora: 'y' });
    expect(e2.deFora).toEqual(['c']);
    expect(faltam(e2)).toEqual(['b', 'a']);
  });

  it('reabrir traz o mesmo estado', async () => {
    const e = await iniciarLida(P, lista(), agora);
    await marcarFeito(e.id, 'b', { hora: 'x', dose: 5 });
    await marcarNaoRecebeu(e.id, 'a');
    const reaberta = await lidaAberta(P);
    expect(reaberta).toEqual({ ...e, feitos: { b: { hora: 'x', dose: 5 } }, naoReceberam: ['a'] });
  });

  it('só uma lida aberta por propriedade', async () => {
    await iniciarLida(P, lista(), agora);
    await expect(iniciarLida(P, lista(), agora)).rejects.toThrow('lida_aberta');
  });

  it('encerrar soma a dose, lista naoPassaram e libera nova lida', async () => {
    await bufalo('d', '004', { grupo: 'g1' });
    const e = await iniciarLida(P, lista(), agora);
    await marcarFeito(e.id, 'b', { hora: 'x', dose: 5 });
    await marcarFeito(e.id, 'c', { hora: 'x', dose: 2.5 });
    await marcarNaoRecebeu(e.id, 'a');
    const r = await encerrarLida(e.id, agora);
    expect(r).toEqual({ feitos: 2, naoReceberam: ['a'], naoPassaram: ['d'], totalAplicado: 7.5, unidade: 'ml' });
    expect(await lidaAberta(P)).toBeNull();
    await expect(iniciarLida(P, lista(), agora)).resolves.toBeTruthy();
  });

  it('pesagem: totalAplicado 0 e unidade null', async () => {
    const cfg: ConfigLida = {
      tipo: 'pesagem',
      pesagem: { anotar: 'pesoEscore', tipoPesagem: 'mensal' },
      junto: false,
      selecao: { modo: 'curral' },
    };
    const e = await iniciarLida(P, cfg, agora);
    await marcarFeito(e.id, 'a', { hora: 'x', peso: 400 });
    expect(await encerrarLida(e.id, agora)).toEqual({
      feitos: 1, naoReceberam: [], naoPassaram: [], totalAplicado: 0, unidade: null,
    });
  });

  it('filtra por sexo e idade; sem data de nascimento fica fora quando há filtro de idade', async () => {
    await bufalo('m', '010', { sexo: 'M', nasc: '2025-12-20' }); // 12 meses
    await bufalo('n', '011', { sexo: 'F', nasc: '2022-12-20' }); // 48 meses
    const e = await iniciarLida(P, lista({ modo: 'lista', idadeMeses: { de: 6, ate: 24 } }), agora);
    expect(e.ids).toEqual(['m']);
    await execute('UPDATE lidas SET encerradaEm = ?', ['x']);
    const f = await iniciarLida(P, lista({ modo: 'lista', sexo: 'M' }), agora);
    expect(f.ids).toEqual(['m']);
  });

  it('filtro de idade funciona com a data de nascimento do servidor ("... 03:00:00+00") vinda do sync', async () => {
    const { upsertBatch } = require('../syncService');
    await upsertBatch('bufalos', [
      { id: 'm', idPropriedade: P, brinco: '010', sexo: 'M', status: true, dtNascimento: '2025-12-20 03:00:00+00' },
      { id: 'n', idPropriedade: P, brinco: '011', sexo: 'F', status: true, dtNascimento: '2022-12-20 03:00:00+00' },
    ]);
    const e = await iniciarLida(P, lista({ modo: 'lista', idadeMeses: { de: 6, ate: 24 } }), agora);
    expect(e.ids).toEqual(['m']);
  });

  it('filtra por retorno de hoje', async () => {
    await execute(
      `INSERT INTO eventos_sanitarios (id, propriedadeId, bufaloId, necessitaRetorno, dtRetorno, updatedAt, deletedAt, _synced, _raw)
       VALUES ('e1', ?, 'c', 1, '2026-12-19', '2026-01-01', NULL, 1, '{}')`,
      [P],
    );
    const e = await iniciarLida(P, lista({ modo: 'lista', comRetornoHoje: true }), agora);
    expect(e.ids).toEqual(['c']);
  });

  it('duas marcações simultâneas não perdem nenhuma', async () => {
    const e = await iniciarLida(P, lista(), agora);
    await Promise.all([
      marcarFeito(e.id, 'b', { hora: 'x', dose: 5 }),
      marcarNaoRecebeu(e.id, 'a'),
      marcarFeito(e.id, 'c', { hora: 'y' }),
    ]);
    const r = (await lidaAberta(P))!;
    expect(Object.keys(r.feitos).sort()).toEqual(['b', 'c']);
    expect(r.naoReceberam).toEqual(['a']);
    expect(r.deFora).toEqual(['c']);
  });

  it('toque duplo em iniciar cria uma só lida', async () => {
    const res = await Promise.allSettled([iniciarLida(P, lista(), agora), iniciarLida(P, lista(), agora)]);
    expect(res.map(r => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((res.find(r => r.status === 'rejected') as PromiseRejectedResult).reason.message).toBe('lida_aberta');
  });

  it('idsDaSelecao conta sem abrir lida e contarPorLote soma ativos por lote', async () => {
    await bufalo('d', '004', { grupo: 'g1', status: 0 });
    expect(await idsDaSelecao(P, { modo: 'lista', lotes: ['g1'] }, agora)).toEqual(['b', 'a']);
    expect(await lidaAberta(P)).toBeNull();
    expect(await contarPorLote(P)).toEqual({ g1: 2, g2: 1 });
  });

  it('desmarcarNaoRecebeu devolve o animal para faltam e não mexe nos feitos', async () => {
    const e = await iniciarLida(P, lista(), agora);
    await marcarFeito(e.id, 'b', { hora: 'x', dose: 5 });
    await marcarNaoRecebeu(e.id, 'a');
    const e2 = await desmarcarNaoRecebeu(e.id, 'a');
    expect(e2.naoReceberam).toEqual([]);
    expect(faltam(e2)).toEqual(['a']);
    expect(Object.keys(e2.feitos)).toEqual(['b']);
    expect((await lidaAberta(P))!.naoReceberam).toEqual([]);
  });

  it('junto sem remédio: na pesagem conta como feito; no sanitário, como não recebeu', () => {
    expect(desfechoSemRemedio('pesagem')).toBe('feito');
    expect(desfechoSemRemedio('sanitario')).toBe('naoRecebeu');
  });
});
