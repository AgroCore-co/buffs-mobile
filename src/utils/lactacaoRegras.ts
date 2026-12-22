import dayjs from 'dayjs';

export const LIMITE_OCORRENCIA = 50;
export const LIMITE_PAGINA = 20;

export type Turno = 'M' | 'T';

export type QuandoOrdenha =
  | { tipo: 'hoje' | 'ontem'; turno: Turno }
  | { tipo: 'data'; data: string; turno: Turno };

export const turnoAtual = (agora: Date): Turno => (agora.getHours() < 12 ? 'M' : 'T');

/** Troca o espaço por "T" e completa o fuso curto (+00 -> +00:00). */
export const normalizarDataHora = (valor: string): string => {
  const comT = valor.replace(' ', 'T');
  return comT.replace(/(T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?[+-]\d{2})$/, '$1:00');
};

/**
 * Só o dia, sem hora: data pura ou meia-noite UTC exata. É assim que a API guarda um dia
 * escolhido sem hora ("2026-10-29" vira "2026-10-29 00:00:00+00").
 */
export const soDia = (valor: string): boolean =>
  /^\d{4}-\d{2}-\d{2}([T ]00:00(:00(\.0+)?)?(Z|[+-]00(:?00)?))?$/.test(valor);

/** Dia (YYYY-MM-DD) no fuso do aparelho; valor que é só o dia não passa por fuso. */
export const diaLocal = (valor: string | Date): string => {
  if (valor instanceof Date) return dayjs(valor).format('YYYY-MM-DD');
  if (soDia(valor)) return valor.slice(0, 10);
  const norm = normalizarDataHora(valor);
  // dayjs ignora o fuso em strings com hora; Date respeita
  const d = norm.includes('T') ? dayjs(new Date(norm)) : dayjs(norm);
  return d.format('YYYY-MM-DD');
};

export const diasDeLactacao = (
  dtParto: string,
  dtSecagemReal: string | null,
  agora: Date,
): number => dayjs(diaLocal(dtSecagemReal ?? agora)).diff(dayjs(diaLocal(dtParto)), 'day');

/** Instante ISO das 12:00 locais do dia (YYYY-MM-DD): em UTC continua no mesmo dia local. */
export const meioDiaLocal = (dia: string): string => dayjs(`${dia}T12:00:00`).toDate().toISOString();

/** Data/hora ISO do registro: agora se for hoje, senão o dia escolhido às 12:00 locais. */
export const dataHoraRegistro = (diaEscolhido: string, agora: Date): string =>
  diaEscolhido === diaLocal(agora) ? agora.toISOString() : meioDiaLocal(diaEscolhido);

export const valorForaDoComum = (
  valor: number,
  media: number | null,
  qtdOrdenhas: number,
): boolean =>
  qtdOrdenhas >= 3 && media != null && media > 0 && (valor < media / 2 || valor > media * 2);

export const quandoFoiOrdenha = (dtOrdenha: string, periodo: string, agora: Date): QuandoOrdenha => {
  const turno: Turno = periodo === 'T' ? 'T' : 'M';
  const dia = diaLocal(dtOrdenha);
  const hoje = diaLocal(agora);
  if (dia === hoje) return { tipo: 'hoje', turno };
  if (dia === dayjs(hoje).subtract(1, 'day').format('YYYY-MM-DD')) return { tipo: 'ontem', turno };
  return { tipo: 'data', data: dayjs(dia).format('DD/MM'), turno };
};
