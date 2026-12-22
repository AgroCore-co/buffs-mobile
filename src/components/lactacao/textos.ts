import dayjs from 'dayjs';
import type { TFunction } from 'i18next';
import type { LinhaOrdenha } from '../../services/ordenhaListaService';
import { formatarLitros } from '../../utils/numero';
import { normalizarDataHora, quandoFoiOrdenha, soDia } from '../../utils/lactacaoRegras';

/** Hora do registro; null quando só o dia foi guardado (ex.: lançado pelo site). */
export const horaRegistro = (dt: string): string | null =>
  soDia(dt) ? null : dayjs(new Date(normalizarDataHora(dt))).format('HH:mm');
const dataCurta = (d: string): string => dayjs(d.slice(0, 10)).format('DD/MM');

/** Os dois textos pequenos da linha da búfala: o de baixo do nome e o da direita. */
export function textoLinha(
  linha: LinhaOrdenha,
  agora: Date,
  t: TFunction<'lactacao'>,
): { abaixo: string; direita: string; litros?: string; hora?: string } {
  const dias = linha.diasLactacao;
  const diasTxt = dias != null ? t('v2.linha.dias', { count: dias }) : '';

  if (linha.situacao === 'seca') {
    return {
      abaixo: dias != null ? t('v2.linha.secouCom', { count: dias }) : t('v2.linha.secouSemDias'),
      direita: linha.dtSecagemReal ? dataCurta(linha.dtSecagemReal) : '',
    };
  }

  const feita = linha.ordenhaDoTurno;
  if (feita) {
    const litros = formatarLitros(feita.litros);
    const hora = horaRegistro(feita.dtOrdenha);
    const turno = t(feita.periodo === 'T' ? 'v2.turno.tarde' : 'v2.turno.manha');
    return {
      abaixo: t('v2.linha.feita', { turno, litros }),
      direita: hora ? t('v2.linha.direitaFeita', { litros, hora }) : litros,
      litros,
      hora: hora ?? undefined,
    };
  }

  if (linha.pertoDeSecar && linha.dtSecagemPrevista) {
    return {
      abaixo: t('v2.linha.secarAte', { data: dataCurta(linha.dtSecagemPrevista) }),
      direita: diasTxt,
    };
  }

  const ult = linha.ultimaOrdenha;
  if (!ult) return { abaixo: t('v2.linha.semOrdenha'), direita: diasTxt };

  const q = quandoFoiOrdenha(ult.dtOrdenha, ult.periodo, agora);
  const sufixo = q.turno === 'T' ? 'T' : 'M';
  const quando =
    q.tipo === 'data'
      ? t(`v2.quando.data${sufixo}`, { data: q.data })
      : t(`v2.quando.${q.tipo}${sufixo}`);
  return {
    abaixo: t('v2.linha.ultima', { quando, litros: formatarLitros(ult.litros) }),
    direita: diasTxt,
  };
}

/**
 * Quando foi um registro (tanque): "hoje às 18h", "ontem às 18h", "16/12 às 18h30".
 * Data à meia-noite local é dia sem hora (veio do servidor): mostra só o dia.
 */
export function quandoRegistro(dt: string, agora: Date, t: TFunction<'lactacao'>): string {
  // Só o dia não passa por fuso: new Date leria como meia-noite UTC, o dia anterior aqui.
  const semHora = soDia(dt);
  const d = semHora ? dayjs(dt.slice(0, 10)) : dayjs(new Date(normalizarDataHora(dt)));
  const hoje = dayjs(agora).format('YYYY-MM-DD');
  const dia = d.format('YYYY-MM-DD');
  const tipo =
    dia === hoje ? 'hoje' : dia === dayjs(hoje).subtract(1, 'day').format('YYYY-MM-DD') ? 'ontem' : 'data';
  const data = d.format('DD/MM');
  if (semHora || (d.hour() === 0 && d.minute() === 0)) {
    return tipo === 'data' ? data : t(`v2.${tipo}`);
  }
  const horaTxt = d.minute() === 0 ? `${d.hour()}h` : `${d.hour()}h${d.format('mm')}`;
  if (tipo === 'hoje') return t('v2.hojeAs', { hora: horaTxt });
  if (tipo === 'ontem') return t('v2.ontemAs', { hora: horaTxt });
  return t('v2.dataAs', { data, hora: horaTxt });
}
