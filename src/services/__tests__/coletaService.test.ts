jest.mock('../../database/db', () => require('../../test-utils/sqliteDb'));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn() }));
jest.mock('../../lib/apiClient', () => ({ apiFetch: jest.fn() }));

import { queryAll, execute } from '../../database/db';
import { resetarBanco } from '../../test-utils/sqliteDb';
import {
  registrarColetaApi,
  getColetasDoDia,
  getUsoLaticinios,
  escolherLaticiniosVisiveis,
} from '../coletaService';
import type { Industria } from '../lactacaoService';

const ind = (id: string, nome: string): Industria => ({ id_industria: id, nome, endereco: '' });

const criarIndustria = (id: string, nome: string) =>
  execute(
    `INSERT INTO industrias (id, propriedadeId, nome, updatedAt, _synced, _raw) VALUES (?, 'p1', ?, 'x', 1, '{}')`,
    [id, nome],
  );

const coleta = (idIndustria: string, dtColeta: string, quantidade = 100) =>
  registrarColetaApi({
    idIndustria,
    idPropriedade: 'p1',
    resultadoTeste: true,
    quantidade,
    dtColeta,
  });

beforeEach(() => resetarBanco());

describe('coleta guardada no celular', () => {
  it('coleta fica na tabela local e na fila com o mesmo id', async () => {
    const id = await coleta('i1', '2026-12-10T12:00:00.000Z', 80);
    const linhas = await queryAll<any>('SELECT * FROM coletas');
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({ id, quantidade: 80, resultadoTeste: 1, dia: '2026-12-10' });
    const ops = await queryAll<any>('SELECT * FROM pending_operations');
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ entity: 'retiradas', operation: 'CREATE', recordId: id });
  });

  it('coletas do dia trazem o nome do laticínio', async () => {
    await criarIndustria('i1', 'Laticínio Boa Vista');
    await coleta('i1', '2026-12-10T12:00:00.000Z', 80);
    await coleta('i1', '2026-12-11T12:00:00.000Z', 90);
    const r = await getColetasDoDia('p1', '2026-12-10');
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ nomeIndustria: 'Laticínio Boa Vista', quantidade: 80, resultadoTeste: true });
  });

  it('mais usados contam só 90 dias e o empate vai para a coleta mais recente', async () => {
    const agora = new Date('2026-12-17T12:00:00.000Z');
    await coleta('a', '2026-12-01T12:00:00.000Z');
    await coleta('a', '2026-12-02T12:00:00.000Z');
    await coleta('b', '2026-12-05T12:00:00.000Z');
    await coleta('b', '2026-12-06T12:00:00.000Z');
    await coleta('c', '2026-01-01T12:00:00.000Z'); // fora dos 90 dias
    const usos = await getUsoLaticinios('p1', agora);
    const por = Object.fromEntries(usos.map((u) => [u.idIndustria, u]));
    expect(por.a.usos90d).toBe(2);
    expect(por.c.usos90d).toBe(0);
    expect(por.c.ultimaColeta).toBe('2026-01-01T12:00:00.000Z');

    const { visiveis } = escolherLaticiniosVisiveis(
      [ind('a', 'A'), ind('b', 'B'), ind('c', 'C'), ind('d', 'D')],
      usos,
    );
    expect(visiveis.map((i) => i.id_industria).slice(0, 2)).toEqual(['b', 'a']);
  });
});

describe('escolherLaticiniosVisiveis', () => {
  it('1 laticínio esconde a escolha', () => {
    const r = escolherLaticiniosVisiveis([ind('a', 'A')], []);
    expect(r).toMatchObject({ esconderEscolha: true, marcado: 'a', verTodos: false });
  });

  it('3 laticínios aparecem todos', () => {
    const r = escolherLaticiniosVisiveis([ind('a', 'A'), ind('b', 'B'), ind('c', 'C')], []);
    expect(r.visiveis).toHaveLength(3);
    expect(r.verTodos).toBe(false);
    expect(r.esconderEscolha).toBe(false);
  });

  it('8 laticínios mostram 3 mais usados e marcam o da coleta mais recente', () => {
    const todas = 'abcdefgh'.split('').map((x) => ind(x, x.toUpperCase()));
    const usos = [
      { idIndustria: 'f', usos90d: 5, ultimaColeta: '2026-12-01T10:00:00.000Z' },
      { idIndustria: 'g', usos90d: 4, ultimaColeta: '2026-12-10T10:00:00.000Z' },
      { idIndustria: 'h', usos90d: 3, ultimaColeta: '2026-12-05T10:00:00.000Z' },
      { idIndustria: 'a', usos90d: 1, ultimaColeta: '2026-12-16T10:00:00.000Z' },
    ];
    const r = escolherLaticiniosVisiveis(todas, usos);
    expect(r.visiveis.map((i) => i.id_industria)).toEqual(['f', 'g', 'h']);
    expect(r.verTodos).toBe(true);
    expect(r.marcado).toBe('g');
  });

  it('sem uso mostra os 3 primeiros de A a Z, sem marcado', () => {
    const todas = ['d', 'c', 'b', 'a', 'e'].map((x) => ind(x, x.toUpperCase()));
    const r = escolherLaticiniosVisiveis(todas, []);
    expect(r.visiveis.map((i) => i.id_industria)).toEqual(['a', 'b', 'c']);
    expect(r.marcado).toBeNull();
    expect(r.verTodos).toBe(true);
  });
});
