import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

jest.mock('../../services/rebanhoService', () => ({
  listarRebanho: jest.fn(),
  contarRetornosHoje: jest.fn(),
}));

import { listarRebanho, contarRetornosHoje } from '../../services/rebanhoService';
import { useListaRebanho } from '../useListaRebanho';

const listar = listarRebanho as jest.Mock;
const contar = contarRetornosHoje as jest.Mock;

const linha = (n: number) => ({
  id: `b${n}`, brinco: `IZ-${n}`, nome: null, sexo: 'F', maturidade: 'V', ativo: true,
  ultimoPeso: null, dtUltimoPeso: null,
});
const pagina = (de: number, ate: number) => Array.from({ length: ate - de }, (_, i) => linha(de + i));

type Api = ReturnType<typeof useListaRebanho>;
const SEM_FILTROS = {};

async function montar(busca = '') {
  const ref: { atual: Api | null } = { atual: null };
  const Sonda = (p: { busca: string }) => {
    ref.atual = useListaRebanho('prop-1', SEM_FILTROS, p.busca);
    return null;
  };
  let r: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(<Sonda busca={busca} />);
  });
  return {
    api: () => ref.atual as Api,
    atualizar: async (b: string) => {
      await ReactTestRenderer.act(async () => {
        r.update(<Sonda busca={b} />);
      });
    },
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  contar.mockResolvedValue(3);
});

test('carrega a primeira página e a contagem de retornos', async () => {
  listar.mockResolvedValueOnce({ itens: pagina(0, 20), temMais: true, total: 45 });
  const h = await montar();
  expect(listar).toHaveBeenCalledWith(expect.objectContaining({ propriedadeId: 'prop-1', busca: '', offset: 0 }));
  expect(h.api().itens).toHaveLength(20);
  expect(h.api().total).toBe(45);
  expect(h.api().retornos).toBe(3);
  expect(h.api().fim).toBe(false);
});

test('carregarMais pede o próximo offset e só enquanto não for o fim', async () => {
  listar
    .mockResolvedValueOnce({ itens: pagina(0, 20), temMais: true, total: 25 })
    .mockResolvedValueOnce({ itens: pagina(20, 25), temMais: false, total: 25 });
  const h = await montar();
  await ReactTestRenderer.act(async () => {
    h.api().carregarMais();
  });
  expect(listar.mock.calls[1][0]).toEqual(expect.objectContaining({ offset: 20 }));
  expect(h.api().itens).toHaveLength(25);
  expect(h.api().fim).toBe(true);
  await ReactTestRenderer.act(async () => {
    h.api().carregarMais();
  });
  expect(listar).toHaveBeenCalledTimes(2);
});

test('carregarMais não repete o pedido enquanto uma carga está em andamento', async () => {
  listar.mockResolvedValueOnce({ itens: pagina(0, 20), temMais: true, total: 60 });
  const h = await montar();
  let soltar: (v: unknown) => void = () => undefined;
  listar.mockImplementationOnce(() => new Promise((res) => { soltar = res; }));
  await ReactTestRenderer.act(async () => {
    h.api().carregarMais();
    h.api().carregarMais();
  });
  expect(listar).toHaveBeenCalledTimes(2);
  await ReactTestRenderer.act(async () => {
    soltar({ itens: pagina(20, 40), temMais: true, total: 60 });
  });
  expect(h.api().itens).toHaveLength(40);
});

test('trocar a busca volta ao offset 0 e descarta a resposta antiga', async () => {
  let soltarAntiga: (v: unknown) => void = () => undefined;
  listar.mockImplementationOnce(() => new Promise((res) => { soltarAntiga = res; }));
  listar.mockResolvedValueOnce({ itens: pagina(104, 105), temMais: false, total: 1 });
  const h = await montar('');
  await h.atualizar('104');
  expect(listar.mock.calls[1][0]).toEqual(expect.objectContaining({ busca: '104', offset: 0 }));
  await ReactTestRenderer.act(async () => {
    soltarAntiga({ itens: pagina(0, 20), temMais: true, total: 45 });
  });
  expect(h.api().itens.map((l) => l.id)).toEqual(['b104']);
  expect(h.api().fim).toBe(true);
});

test('recarregar volta ao offset 0 e atualiza a contagem', async () => {
  listar
    .mockResolvedValueOnce({ itens: pagina(0, 20), temMais: true, total: 40 })
    .mockResolvedValueOnce({ itens: pagina(20, 40), temMais: false, total: 40 })
    .mockResolvedValueOnce({ itens: pagina(0, 20), temMais: true, total: 40 });
  const h = await montar();
  await ReactTestRenderer.act(async () => { h.api().carregarMais(); });
  contar.mockResolvedValue(5);
  await ReactTestRenderer.act(async () => { await h.api().recarregar(); });
  expect(listar.mock.calls[2][0].offset).toBe(0);
  expect(h.api().itens).toHaveLength(20);
  expect(h.api().retornos).toBe(5);
});
