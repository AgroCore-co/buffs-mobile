import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

jest.mock('../../services/ordenhaListaService', () => ({
  listarOrdenha: jest.fn(),
  contarOrdenha: jest.fn(),
}));
jest.mock('../../services/pendingOperationsService', () => ({
  getEstadoEnvio: jest.fn(),
}));

import { listarOrdenha, contarOrdenha } from '../../services/ordenhaListaService';
import { getEstadoEnvio } from '../../services/pendingOperationsService';
import { useListaOrdenha } from '../useListaOrdenha';

const listar = listarOrdenha as jest.Mock;
const contar = contarOrdenha as jest.Mock;
const estado = getEstadoEnvio as jest.Mock;

const linha = (n: number, comOrdenha = false) => ({
  idCiclo: `c${n}`,
  idBufala: `b${n}`,
  brinco: `IZ-${n}`,
  nome: null,
  numeroCiclo: 1,
  dtParto: null,
  dtSecagemPrevista: null,
  dtSecagemReal: null,
  emLactacao: true,
  diasLactacao: 10,
  pertoDeSecar: false,
  situacao: comOrdenha ? 'feita' : 'falta',
  ordenhaDoTurno: comOrdenha
    ? { id: `o${n}`, litros: 8, dtOrdenha: '2026-12-17T10:00:00.000Z', periodo: 'M', ocorrencia: null }
    : null,
  ultimaOrdenha: null,
});

const pagina = (de: number, ate: number, comOrdenha = false) =>
  Array.from({ length: ate - de }, (_, i) => linha(de + i, comOrdenha));

const contagens = { falta: 25, feitas: 0, pertoDeSecar: 0, secas: 0, emLactacao: 25 };

type Api = ReturnType<typeof useListaOrdenha>;

async function montar(filtro: 'falta' | 'feitas' = 'falta', busca = '') {
  const ref: { atual: Api | null } = { atual: null };
  const Sonda = (p: { filtro: 'falta' | 'feitas'; busca: string }) => {
    ref.atual = useListaOrdenha('prop-1', p.filtro, p.busca);
    return null;
  };
  let r: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(<Sonda filtro={filtro} busca={busca} />);
  });
  return {
    api: () => ref.atual as Api,
    atualizar: async (f: 'falta' | 'feitas', b: string) => {
      await ReactTestRenderer.act(async () => {
        r.update(<Sonda filtro={f} busca={b} />);
      });
    },
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  contar.mockResolvedValue(contagens);
  estado.mockImplementation(async (ids: string[]) =>
    Object.fromEntries(ids.map((id) => [id, 'pendente'])),
  );
});

test('carrega a primeira página, as contagens e o estado das ordenhas do turno', async () => {
  listar.mockResolvedValueOnce({ itens: pagina(0, 20, true), temMais: true });
  const h = await montar();
  expect(listar).toHaveBeenCalledWith(
    expect.objectContaining({ propriedadeId: 'prop-1', filtro: 'falta', busca: '', offset: 0 }),
  );
  expect(h.api().itens).toHaveLength(20);
  expect(h.api().contagens).toEqual(contagens);
  expect(h.api().fim).toBe(false);
  expect(estado).toHaveBeenCalledWith(pagina(0, 20, true).map((l) => l.ordenhaDoTurno!.id));
  expect(h.api().estados.o3).toBe('pendente');
});

test('carregarMais pede o próximo offset com o mesmo agora e marca o fim', async () => {
  listar
    .mockResolvedValueOnce({ itens: pagina(0, 20), temMais: true })
    .mockResolvedValueOnce({ itens: pagina(20, 25), temMais: false });
  const h = await montar();
  const agora1 = listar.mock.calls[0][0].agora;
  await ReactTestRenderer.act(async () => {
    h.api().carregarMais();
  });
  expect(listar).toHaveBeenCalledTimes(2);
  expect(listar.mock.calls[1][0]).toEqual(expect.objectContaining({ offset: 20 }));
  expect(listar.mock.calls[1][0].agora).toBe(agora1);
  expect(h.api().itens).toHaveLength(25);
  expect(h.api().fim).toBe(true);
  expect(h.api().carregandoMais).toBe(false);

  await ReactTestRenderer.act(async () => {
    h.api().carregarMais();
  });
  expect(listar).toHaveBeenCalledTimes(2);
});

test('carregarMais não pede de novo enquanto uma carga está em andamento', async () => {
  listar.mockResolvedValueOnce({ itens: pagina(0, 20), temMais: true });
  const h = await montar();
  let soltar: (v: unknown) => void = () => undefined;
  listar.mockImplementationOnce(() => new Promise((res) => { soltar = res; }));
  await ReactTestRenderer.act(async () => {
    h.api().carregarMais();
    h.api().carregarMais();
  });
  expect(listar).toHaveBeenCalledTimes(2);
  expect(h.api().carregandoMais).toBe(true);
  await ReactTestRenderer.act(async () => {
    soltar({ itens: pagina(20, 40), temMais: true });
  });
  expect(h.api().itens).toHaveLength(40);
  expect(h.api().carregandoMais).toBe(false);
});

test('recarregar pega um agora novo e volta ao offset 0', async () => {
  listar
    .mockResolvedValueOnce({ itens: pagina(0, 20), temMais: true })
    .mockResolvedValueOnce({ itens: pagina(20, 40), temMais: true })
    .mockResolvedValueOnce({ itens: pagina(0, 19), temMais: false });
  const h = await montar();
  await ReactTestRenderer.act(async () => {
    h.api().carregarMais();
  });
  expect(h.api().itens).toHaveLength(40);
  const agora1 = listar.mock.calls[0][0].agora as Date;
  await new Promise((r) => setTimeout(r, 5));
  await ReactTestRenderer.act(async () => {
    await h.api().recarregar();
  });
  const chamada = listar.mock.calls[2][0];
  expect(chamada.offset).toBe(0);
  expect(chamada.agora).not.toBe(agora1);
  expect((chamada.agora as Date).getTime()).toBeGreaterThan(agora1.getTime());
  expect(h.api().itens).toHaveLength(19);
  expect(h.api().fim).toBe(true);
  expect(contar).toHaveBeenCalledTimes(2);
});

test('trocar filtro ou busca recarrega do começo e ignora a resposta antiga', async () => {
  let soltarAntiga: (v: unknown) => void = () => undefined;
  listar.mockImplementationOnce(() => new Promise((res) => { soltarAntiga = res; }));
  listar.mockResolvedValueOnce({ itens: pagina(100, 101), temMais: false });
  const h = await montar('falta', '');
  await h.atualizar('feitas', '104');
  expect(listar.mock.calls[1][0]).toEqual(
    expect.objectContaining({ filtro: 'feitas', busca: '104', offset: 0 }),
  );
  await ReactTestRenderer.act(async () => {
    soltarAntiga({ itens: pagina(0, 20), temMais: true });
  });
  expect(h.api().itens.map((l) => l.idCiclo)).toEqual(['c100']);
  expect(h.api().fim).toBe(true);
});
