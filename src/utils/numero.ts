/** Lê um número digitado; aceita vírgula ou ponto como decimal. */
export const lerNumero = (texto: string): number | null => {
  const limpo = texto.trim();
  if (!/^\d+([.,]\d+)?$/.test(limpo)) return null;
  return Number(limpo.replace(',', '.'));
};

/** Ex.: 8.5 -> "8,5 L"; no máximo 2 casas, sem zeros à direita. */
export const formatarLitros = (valor: number): string => {
  const arredondado = Math.round(valor * 100) / 100;
  return `${String(arredondado).replace('.', ',')} L`;
};
