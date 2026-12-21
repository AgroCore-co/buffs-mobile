import { agruparRetornos } from '../gruposRetornos';
import type { LinhaRetorno } from '../../../services/rebanhoService';

const linha = (idRegistro: string, situacao: LinhaRetorno['situacao']): LinhaRetorno => ({
  idRegistro,
  bufalo: { id: `b-${idRegistro}` } as LinhaRetorno['bufalo'],
  doenca: null,
  idMedicao: 'm1',
  remedio: 'Antibiótico',
  dosagem: 5,
  unidade: 'mL',
  dtRetorno: '2026-12-21',
  situacao,
});

describe('agruparRetornos', () => {
  it('separa por situação mantendo a ordem', () => {
    const g = agruparRetornos([
      linha('a', 'atrasado'), linha('b', 'hoje'), linha('c', 'proximo'), linha('d', 'atrasado'), linha('e', 'proximo'),
    ]);
    expect(g.atrasados.map(l => l.idRegistro)).toEqual(['a', 'd']);
    expect(g.hoje.map(l => l.idRegistro)).toEqual(['b']);
    expect(g.proximos.map(l => l.idRegistro)).toEqual(['c', 'e']);
    expect(g.totalProximos).toBe(2);
  });

  it('lista vazia dá grupos vazios', () => {
    expect(agruparRetornos([])).toEqual({ atrasados: [], hoje: [], proximos: [], totalProximos: 0 });
  });
});
