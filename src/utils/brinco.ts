/**
 * Separa o prefixo do número do brinco. O número é a última sequência de algarismos com o
 * que vier depois dela (BUFF-028A -> "028A"), para dois brincos diferentes nunca virarem a
 * mesma etiqueta. O número nunca fica vazio.
 */
export const separarBrinco = (brinco: string): { prefixo: string; numero: string } => {
  const m = brinco.match(/^(.*?)(\d+)(\D*)$/);
  if (!m) return { prefixo: '', numero: brinco.trim() || '?' };
  return { prefixo: m[1].replace(/-+$/, ''), numero: m[2] + m[3] };
};
