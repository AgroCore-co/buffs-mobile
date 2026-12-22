import { numeroBR, unidadeTexto } from '../registroTextos';

it('números do banco sem zeros sobrando e com vírgula', () => {
  expect(numeroBR('1.00', 2)).toBe('1');
  expect(numeroBR('596.36')).toBe('596,4');
  expect(numeroBR(3.34)).toBe('3,3');
  expect(numeroBR(null)).toBe('');
  expect(numeroBR('x')).toBe('');
});

it('unidades com a escrita certa', () => {
  expect(unidadeTexto('Ml')).toBe('mL');
  expect(unidadeTexto('aplicacao')).toBe('aplicação');
  expect(unidadeTexto('dose')).toBe('dose');
  expect(unidadeTexto(null)).toBe('');
});
