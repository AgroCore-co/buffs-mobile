jest.mock('../useNfcScan', () => ({ useNfcScan: () => ({ scan: jest.fn(), scanning: false }) }));
jest.mock('../../services/rebanhoService', () => ({ buscarPorTag: jest.fn(), prefixoDaFazenda: jest.fn() }));

import { decidirAnimal, decidirTag } from '../useEntradaTag';
import type { EstadoLida } from '../../services/lidaService';
import type { LinhaAnimal } from '../../services/rebanhoService';

const animal = (id: string, brinco: string): LinhaAnimal => ({
  id, brinco, nome: null, sexo: 'F', maturidade: null, ativo: true, ultimoPeso: null, dtUltimoPeso: null,
});

const estado = (over: Partial<EstadoLida> = {}): EstadoLida => ({
  id: 'l1',
  config: { tipo: 'pesagem', pesagem: { anotar: 'pesoEscore', tipoPesagem: 'Mensal' }, junto: false, selecao: { modo: 'lista' } },
  ids: ['a', 'b'],
  feitos: {},
  naoReceberam: [],
  deFora: [],
  ...over,
});

describe('decidirTag', () => {
  it('nenhum casamento → não achei', () => {
    expect(decidirTag([], estado())).toEqual({ tipo: 'naoAchei' });
  });

  it('um animal da lista ainda não feito → abre sem aviso', () => {
    const a = animal('a', 'IZ-104');
    expect(decidirTag([a], estado())).toEqual({ tipo: 'abrir', animal: a, foraDaLista: false, jaFeito: false });
  });

  it('dois ou mais casamentos → escolher entre eles', () => {
    const lista = [animal('a', 'IZ-104'), animal('x', 'B-104')];
    expect(decidirTag(lista, estado())).toEqual({ tipo: 'escolher', animais: lista });
  });

  it('animal fora da lista fotografada → abre avisando', () => {
    const x = animal('x', 'IZ-900');
    expect(decidirTag([x], estado())).toEqual({ tipo: 'abrir', animal: x, foraDaLista: true, jaFeito: false });
  });

  it('animal já registrado nesta lida → abre com a nota de já feito', () => {
    const a = animal('a', 'IZ-104');
    const e = estado({ feitos: { a: { hora: '2026-12-20T09:00:00Z', peso: 300 } } });
    expect(decidirTag([a], e)).toEqual({ tipo: 'abrir', animal: a, foraDaLista: false, jaFeito: true });
  });

  it('no modo curral nenhum animal está fora da lista', () => {
    const x = animal('x', 'IZ-900');
    const e = estado({ ids: [], config: { ...estado().config, selecao: { modo: 'curral' } } });
    expect(decidirAnimal(x, e)).toEqual({ tipo: 'abrir', animal: x, foraDaLista: false, jaFeito: false });
  });
});
