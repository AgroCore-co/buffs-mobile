import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { TouchableOpacity } from 'react-native';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
jest.mock('../../../icons/linha', () => ({
  IconeBaixa: () => null, IconeBalanca: () => null, IconeSeringa: () => null, IconeVoltar: () => null,
}));
jest.mock('../../lactacao/EtiquetaBrinco', () => ({ EtiquetaBrinco: () => null }));

import { TopoFicha } from '../TopoFicha';
import type { Ficha } from '../../../services/rebanhoService';

const ficha = (ativo: boolean): Ficha => ({
  animal: {
    id: 'b1', brinco: 'IZ-1', nome: 'Mimosa', sexo: 'F', maturidade: 'V', ativo,
    ultimoPeso: null, dtUltimoPeso: null, raca: null, dtNascimento: null, grupo: null,
  },
  ultimoEscore: null,
  ultimoRemedio: null,
  retorno: null,
});

const botoes = (ativo: boolean) => {
  const fns = { onPesar: jest.fn(), onMedicar: jest.fn(), onBaixa: jest.fn(), onReativar: jest.fn() };
  let r: ReactTestRenderer.ReactTestRenderer;
  act(() => {
    r = ReactTestRenderer.create(<TopoFicha ficha={ficha(ativo)} agora={new Date('2026-12-20T10:00:00-03:00')} {...fns} />);
  });
  const [pesar, medicar, baixa] = r!.root.findAllByType(TouchableOpacity);
  return { pesar, medicar, baixa, fns };
};

describe('TopoFicha', () => {
  it('animal ativo: pesar e medicar habilitados', () => {
    const { pesar, medicar } = botoes(true);
    expect(pesar.props.disabled).toBe(false);
    expect(medicar.props.disabled).toBe(false);
  });

  it('animal inativo: pesar e medicar desabilitados, reativar continua', () => {
    const { pesar, medicar, baixa, fns } = botoes(false);
    expect(pesar.props.disabled).toBe(true);
    expect(medicar.props.disabled).toBe(true);
    expect(baixa.props.disabled).toBeFalsy();
    act(() => baixa.props.onPress());
    expect(fns.onReativar).toHaveBeenCalled();
  });
});
