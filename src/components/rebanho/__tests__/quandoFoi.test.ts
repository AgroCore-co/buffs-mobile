import { dataCurta, quandoFoi } from '../quandoFoi';

const agora = new Date(2026, 11, 22, 10);

describe('quandoFoi', () => {
  it.each([
    ['2026-12-22', { chave: 'hoje', n: 0 }],
    ['2026-12-21', { chave: 'ontem', n: 1 }],
    ['2026-10-28', { chave: 'dias', n: 55 }],
    ['2026-10-23', { chave: 'meses', n: 2 }],
    ['2026-06-06', { chave: 'meses', n: 6 }],
    ['2024-01-10', { chave: 'anos', n: 2 }],
    ['2026-12-25', null],
  ])('%s', (dt, esperado) => {
    expect(quandoFoi(dt, agora)).toEqual(esperado);
  });

  it('mostra o ano só quando não é o atual', () => {
    expect(dataCurta('2026-10-28', agora)).toBe('28/10');
    expect(dataCurta('2025-10-28', agora)).toBe('28/10/2025');
  });
});
