import { diaLocal } from '../../utils/lactacaoRegras';

export type DadosNovo = {
  brinco: string;
  sexo: 'M' | 'F' | null;
  origem: 'nasceu' | 'comprado';
  maeId?: string | null;
};
export const BRINCO_MAX = 10;

/** Tag obrigatória (até 10), sexo obrigatório, mãe obrigatória em "nasceu aqui". */
export const validarNovo = (d: DadosNovo): { ok: true } | { ok: false; erro: 'brinco' | 'sexo' | 'mae' } => {
  const b = d.brinco.trim();
  if (!b || b.length > BRINCO_MAX) return { ok: false, erro: 'brinco' };
  if (!d.sexo) return { ok: false, erro: 'sexo' };
  if (d.origem === 'nasceu' && !d.maeId) return { ok: false, erro: 'mae' };
  return { ok: true };
};

/** Baixa nunca no futuro (a API recusa). Compara o dia local. */
export const dataBaixaValida = (data: Date, hoje: Date): boolean => diaLocal(data) <= diaLocal(hoje);
