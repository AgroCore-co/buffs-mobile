import dayjs from 'dayjs';
import { separarBrinco } from './brinco';
import { diaLocal } from './lactacaoRegras';

export type RegraDose =
  | { tipo: 'porPeso'; quantidade: number; cadaKg: number; unidade: string; min?: number; max?: number }
  | { tipo: 'fixa'; quantidade: number; unidade: string }
  | { tipo: 'faixas'; faixas: { de: number; ate: number; quantidade: number }[]; unidade: string };

const arredondar1 = (n: number): number => Math.round(n * 10) / 10;

const formatar = (n: number): string => String(arredondar1(n)).replace('.', ',');

export const calcularDose = (regra: RegraDose, pesoKg: number | null): number | null => {
  if (regra.tipo === 'fixa') return arredondar1(regra.quantidade);
  if (regra.tipo === 'faixas') {
    if (pesoKg == null) return null;
    const faixa = regra.faixas.find(f => pesoKg >= f.de && pesoKg <= f.ate);
    return faixa ? arredondar1(faixa.quantidade) : null;
  }
  if (pesoKg == null) return null;
  let dose = (pesoKg / regra.cadaKg) * regra.quantidade;
  if (regra.min != null && dose < regra.min) dose = regra.min;
  if (regra.max != null && dose > regra.max) dose = regra.max;
  return arredondar1(dose);
};

export const textoConta = (regra: RegraDose, pesoKg: number): string => {
  const dose = calcularDose(regra, pesoKg);
  const resultado = dose == null ? '—' : `${formatar(dose)} ${regra.unidade}`;
  if (regra.tipo === 'porPeso') {
    return `${formatar(pesoKg)} ÷ ${formatar(regra.cadaKg)} × ${formatar(regra.quantidade)} = ${resultado}`;
  }
  return resultado;
};

export const prefixoMaisComum = (brincos: string[]): string => {
  const contagem = new Map<string, number>();
  brincos.forEach(b => {
    const { prefixo } = separarBrinco(b);
    contagem.set(prefixo, (contagem.get(prefixo) ?? 0) + 1);
  });
  let melhor = '';
  let max = 0;
  [...contagem.keys()].sort().forEach(p => {
    const c = contagem.get(p) as number;
    if (c > max) {
      max = c;
      melhor = p;
    }
  });
  return melhor;
};

const normalizarTag = (s: string): string => s.toUpperCase().replace(/[\s-]+/g, '');
const semZeros = (s: string): string => s.replace(/^0+(?=.)/, '');

export const casarTag = (digitado: string, prefixo: string, brincos: string[]): string[] => {
  const d = normalizarTag(digitado);
  if (!d) return [];
  const comPrefixo = normalizarTag(prefixo) + d;
  const dNumero = semZeros(d);
  return brincos.filter(b => {
    const n = normalizarTag(b);
    if (n === d || n === comPrefixo) return true;
    return semZeros(normalizarTag(separarBrinco(b).numero)) === dNumero;
  });
};

export const diasDesde = (dt: string | null, agora: Date): number | null => {
  if (!dt) return null;
  const ini = dayjs(diaLocal(dt));
  if (!ini.isValid()) return null;
  return dayjs(diaLocal(agora)).diff(ini, 'day');
};

export const idadeTexto = (dtNascimento: string | null, agora: Date): string | null => {
  if (!dtNascimento) return null;
  const nasc = dayjs(diaLocal(dtNascimento));
  if (!nasc.isValid()) return null;
  const hoje = dayjs(diaLocal(agora));
  const meses = hoje.diff(nasc, 'month');
  if (meses < 1) {
    const dias = Math.max(0, hoje.diff(nasc, 'day'));
    return dias === 1 ? '1 dia' : `${dias} dias`;
  }
  if (meses < 12) return meses === 1 ? '1 mês' : `${meses} meses`;
  const anos = Math.floor(meses / 12);
  return anos === 1 ? '1 ano' : `${anos} anos`;
};

export const pesagemAntiga = (dias: number | null): boolean => dias === null || dias >= 60;

export const situacaoRetorno = (
  dtRetorno: string,
  agora: Date,
): 'atrasado' | 'hoje' | 'proximo' | 'depois' => {
  const dias = dayjs(diaLocal(dtRetorno)).diff(dayjs(diaLocal(agora)), 'day');
  if (dias < 0) return 'atrasado';
  if (dias === 0) return 'hoje';
  if (dias <= 7) return 'proximo';
  return 'depois';
};

/** Primeiro dia que o retorno aceita: amanhã (o servidor exige retorno depois da aplicação). */
export const primeiroDiaRetorno = (agora: Date): string => dayjs(diaLocal(agora)).add(1, 'day').format('YYYY-MM-DD');

/** Dia do retorno a partir do que o calendário devolveu; nunca antes de amanhã. */
export const diaDoRetorno = (isoEscolhido: string, agora: Date): string => {
  const dia = diaLocal(isoEscolhido);
  const minimo = primeiroDiaRetorno(agora);
  return dia < minimo ? minimo : dia;
};

/** bufalo.motivo_inativo é varchar(100) no banco do servidor. */
export const MOTIVO_BAIXA_MAX = 100;
/** Detalhe que cabe inteiro junto do motivo mais longo ("Descarte — "). */
export const DETALHE_BAIXA_MAX = MOTIVO_BAIXA_MAX - 'Descarte — '.length;

export const motivoBaixa = (
  motivo: 'Morte' | 'Venda' | 'Abate' | 'Descarte',
  detalhe: string,
): string => {
  const d = detalhe.trim();
  return (d ? `${motivo} — ${d}` : motivo).slice(0, MOTIVO_BAIXA_MAX);
};
