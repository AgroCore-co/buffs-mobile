import dayjs from 'dayjs';
import type { TFunction } from 'i18next';
import type { LinhaOrdenha } from '../../services/ordenhaListaService';
import { formatarLitros } from '../../utils/numero';
import { normalizarDataHora, quandoFoiOrdenha } from '../../utils/lactacaoRegras';

const hora = (dt: string): string => dayjs(new Date(normalizarDataHora(dt))).format('HH:mm');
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
    const turno = t(feita.periodo === 'T' ? 'v2.turno.tarde' : 'v2.turno.manha');
    return {
      abaixo: t('v2.linha.feita', { turno, litros }),
      direita: t('v2.linha.direitaFeita', { litros, hora: hora(feita.dtOrdenha) }),
      litros,
      hora: hora(feita.dtOrdenha),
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
