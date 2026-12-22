import type { LinhaRetorno } from '../../services/rebanhoService';

export type GruposRetornos = {
  atrasados: LinhaRetorno[];
  hoje: LinhaRetorno[];
  proximos: LinhaRetorno[];
  /** Número que aparece em "Próximos dias · N" (a seção fica recolhida). */
  totalProximos: number;
};

/** Separa os retornos pela situação, mantendo a ordem recebida (já vem por data). */
export const agruparRetornos = (linhas: LinhaRetorno[]): GruposRetornos => {
  const atrasados = linhas.filter(l => l.situacao === 'atrasado');
  const hoje = linhas.filter(l => l.situacao === 'hoje');
  const proximos = linhas.filter(l => l.situacao === 'proximo');
  return { atrasados, hoje, proximos, totalProximos: proximos.length };
};
