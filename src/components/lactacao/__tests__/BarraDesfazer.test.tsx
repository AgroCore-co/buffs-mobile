import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
jest.mock('../../../icons/linha', () => ({ IconeCheck: () => null }));

import { BarraDesfazer } from '../BarraDesfazer';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('BarraDesfazer', () => {
  it('novo salvamento com o mesmo texto reinicia os 5 s', () => {
    const onSumir = jest.fn();
    let r: ReactTestRenderer.ReactTestRenderer;
    act(() => {
      r = ReactTestRenderer.create(
        <BarraDesfazer chave="o1" texto="Estrela: 6 L salvos" onDesfazer={() => {}} onSumir={onSumir} />,
      );
    });
    act(() => { jest.advanceTimersByTime(4000); });
    act(() => {
      r!.update(<BarraDesfazer chave="o2" texto="Estrela: 6 L salvos" onDesfazer={() => {}} onSumir={onSumir} />);
    });
    act(() => { jest.advanceTimersByTime(4000); });
    expect(onSumir).not.toHaveBeenCalled();
    act(() => { jest.advanceTimersByTime(1000); });
    expect(onSumir).toHaveBeenCalledTimes(1);
  });
});
