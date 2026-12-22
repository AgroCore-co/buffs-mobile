import dayjs from 'dayjs';
import { lerNumero } from '../../utils/numero';

const LIMITE_ESTRANHO = 0.2;

export type ResultadoPeso =
  | { ok: true; valor: number; estranho: boolean }
  | { ok: false; erro: 'vazio' | 'invalido' };

/** "Estranho" = mais de 20% de diferença do último peso (só avisa, não bloqueia). */
export function validarPeso(texto: string, ultimoPeso: number | null): ResultadoPeso {
  if (texto.trim() === '') return { ok: false, erro: 'vazio' };
  const valor = lerNumero(texto);
  if (valor == null || valor <= 0) return { ok: false, erro: 'invalido' };
  const estranho = ultimoPeso != null && ultimoPeso > 0 && Math.abs(valor - ultimoPeso) / ultimoPeso > LIMITE_ESTRANHO;
  return { ok: true, valor, estranho };
}

export type ResultadoDose = { ok: true; valor: number } | { ok: false; erro: 'vazio' | 'invalido' };

export function validarDose(texto: string): ResultadoDose {
  if (texto.trim() === '') return { ok: false, erro: 'vazio' };
  const valor = lerNumero(texto);
  if (valor == null || valor <= 0) return { ok: false, erro: 'invalido' };
  return { ok: true, valor };
}

/** Diferença (kg, 1 casa) entre o peso digitado e o último; null sem último. */
export function diferencaDoUltimo(peso: number, ultimoPeso: number | null): number | null {
  if (ultimoPeso == null) return null;
  return Math.round((peso - ultimoPeso) * 10) / 10;
}

export const TIPOS_PESAGEM = ['Semanal', 'Quinzenal', 'Mensal', 'Semestral'] as const;
export const UNIDADES = ['mL', 'g', 'UI', 'comprimido'] as const;

/** Momento do registro: agora, ou o meio-dia do dia escolhido (não muda de dia com o fuso). */
export const quandoDoDia = (dia: string | null, agora: Date): Date =>
  dia == null || dayjs(agora).isSame(dia, 'day') ? agora : dayjs(dia).hour(12).minute(0).second(0).millisecond(0).toDate();
