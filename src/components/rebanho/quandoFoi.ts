import { diaLocal } from '../../utils/lactacaoRegras';
import { diasDesde } from '../../utils/rebanhoRegras';

/** Chave de texto (v2.quando.*) e número para dizer há quanto tempo foi o dia. Futuro = null. */
export const quandoFoi = (dt: string, agora: Date): { chave: 'hoje' | 'ontem' | 'dias' | 'meses' | 'anos'; n: number } | null => {
  const dias = diasDesde(dt, agora);
  if (dias === null || dias < 0) return null;
  if (dias === 0) return { chave: 'hoje', n: 0 };
  if (dias === 1) return { chave: 'ontem', n: 1 };
  if (dias < 60) return { chave: 'dias', n: dias };
  if (dias < 730) return { chave: 'meses', n: Math.max(2, Math.floor(dias / 30.44)) };
  return { chave: 'anos', n: Math.max(2, Math.floor(dias / 365.25)) };
};

/** "28/10", com o ano só quando não é o ano atual. */
export const dataCurta = (dt: string, agora: Date): string => {
  const [a, m, d] = diaLocal(dt).split('-');
  return a === String(agora.getFullYear()) ? `${d}/${m}` : `${d}/${m}/${a}`;
};
