/** Separa o prefixo do número do brinco (o número é a última sequência de algarismos). */
export const separarBrinco = (brinco: string): { prefixo: string; numero: string } => {
  const m = brinco.match(/^(.*?)(\d+)\D*$/);
  if (!m) return { prefixo: '', numero: brinco };
  return { prefixo: m[1].replace(/-+$/, ''), numero: m[2] };
};
