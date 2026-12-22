const UNIDADES_ESCRITA: Record<string, string> = { ml: 'mL', aplicacao: 'aplicação' };

/** Número do banco ("596.36", 1.00) como a pessoa escreve: "596,4", "1". Vazio se não houver. */
export const numeroBR = (v: unknown, casas = 1): string => {
  if (v == null || v === '') return '';
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  const f = 10 ** casas;
  return String(Math.round(n * f) / f).replace('.', ',');
};

/** Unidade como se escreve na tela; o valor gravado não muda. */
export const unidadeTexto = (u?: string | null): string => (u ? UNIDADES_ESCRITA[u.toLowerCase()] ?? u : '');
