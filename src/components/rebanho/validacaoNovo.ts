import { diaLocal } from '../../utils/lactacaoRegras';
import { validarPeso } from './validacaoManejo';

export type DadosNovo = {
  brinco: string;
  sexo: 'M' | 'F' | null;
  origem: 'nasceu' | 'comprado';
  maeId?: string | null;
};
export const BRINCO_MAX = 10;
/** bufalo.nome é varchar(20) e obrigatório no servidor. */
export const NOME_MAX = 20;

/** Nome enviado ao servidor: o digitado (até 20) ou, se vazio, a tag. */
export const nomeParaEnvio = (nome: string, brinco: string): string =>
  (nome.trim() || brinco.trim()).slice(0, NOME_MAX);

/** Tag obrigatória (até 10), sexo obrigatório, mãe obrigatória em "nasceu aqui". */
export const validarNovo = (d: DadosNovo): { ok: true } | { ok: false; erro: 'brinco' | 'sexo' | 'mae' } => {
  const b = d.brinco.trim();
  if (!b || b.length > BRINCO_MAX) return { ok: false, erro: 'brinco' };
  if (!d.sexo) return { ok: false, erro: 'sexo' };
  if (d.origem === 'nasceu' && !d.maeId) return { ok: false, erro: 'mae' };
  return { ok: true };
};

/**
 * Peso ao nascer: opcional, mas quando digitado exige o escore — o servidor recusa pesagem sem
 * peso e condição corporal. Escore sem peso não grava nada.
 */
export const pesagemAoNascer = (
  pesoTxt: string,
  escore: number | null,
): { ok: true; pesagem: { peso: number; escore: number } | null } | { ok: false; erro: 'peso' | 'escore' } => {
  if (!pesoTxt.trim()) return { ok: true, pesagem: null };
  const peso = validarPeso(pesoTxt, null);
  if (!peso.ok) return { ok: false, erro: 'peso' };
  if (escore == null) return { ok: false, erro: 'escore' };
  return { ok: true, pesagem: { peso: peso.valor, escore } };
};

/** Baixa nunca no futuro (a API recusa). Compara o dia local. */
export const dataBaixaValida = (data: Date, hoje: Date): boolean => diaLocal(data) <= diaLocal(hoje);
