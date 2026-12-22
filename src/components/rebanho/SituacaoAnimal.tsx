import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import type { Ficha } from '../../services/rebanhoService';
import { IconeBalanca, IconeCalendario, IconeSeringa } from '../../icons/linha';
import { estilosFicha as s } from './estilosFicha';
import { numeroBR } from './registroTextos';
import { dataCurta, quandoFoi } from './quandoFoi';

type Props = { ficha: Ficha; agora: Date; onHistorico: () => void };

/** Como o animal está: retorno, último peso com escore e último remédio. Retorno vencido vem primeiro. */
export const SituacaoAnimal: React.FC<Props> = ({ ficha, agora, onHistorico }) => {
  const { t } = useTranslation('rebanho');
  const { animal, retorno, ultimoEscore, ultimoRemedio } = ficha;

  // data em cima, há quanto tempo embaixo
  const quando = (dt: string) => {
    const q = quandoFoi(dt, agora);
    return [dataCurta(dt, agora), q ? t(`v2.quando.${q.chave}`, { n: q.n }) : null].filter(Boolean).join('\n');
  };

  const temPeso = animal.ultimoPeso != null && !!animal.dtUltimoPeso;
  const escore = ultimoEscore != null ? `${t('v2.ficha.escore')} ${numeroBR(ultimoEscore)}` : null;

  const linhas = [
    {
      chave: 'peso',
      Icone: IconeBalanca,
      rotulo: t('v2.ficha.peso'),
      valor: temPeso ? `${numeroBR(animal.ultimoPeso)} kg` : t('v2.ficha.semDado'),
      detalhe: escore,
      apoio: temPeso ? quando(animal.dtUltimoPeso as string) : null,
      cor: colors.text.accent as string,
    },
    {
      chave: 'remedio',
      Icone: IconeSeringa,
      rotulo: t('v2.ficha.remedio'),
      valor: ultimoRemedio?.nome || t('v2.ficha.semDado'),
      detalhe: null as string | null,
      apoio: ultimoRemedio ? quando(ultimoRemedio.dt) : null,
      cor: colors.text.accent as string,
    },
  ];

  if (retorno) {
    const vencido = retorno.situacao === 'atrasado';
    const hoje = retorno.situacao === 'hoje';
    const linha = {
      chave: 'retorno',
      Icone: IconeCalendario,
      rotulo: t('v2.ficha.retorno'),
      valor: vencido ? t('v2.ficha.retornoAtrasado') : hoje ? t('v2.ficha.retornoHoje') : dataCurta(retorno.dt, agora),
      detalhe: null,
      apoio: vencido ? quando(retorno.dt) : null,
      cor: vencido ? colors.situacao.atencao : hoje ? colors.situacao.falta : colors.text.accent,
    };
    if (vencido || hoje) linhas.unshift(linha);
    else linhas.push(linha);
  }

  return (
    <View style={s.quadro}>
      {linhas.map(({ chave, Icone, rotulo, valor, detalhe, apoio, cor }, i) => (
        <View key={chave} style={[s.linha, i > 0 && s.divisa]}>
          <Icone tamanho={26} cor={cor} />
          <View style={s.meio}>
            <Text style={s.rotulo}>{rotulo}</Text>
            <Text style={[s.forte, { color: cor }]} numberOfLines={1}>{valor}</Text>
            {!!detalhe && <Text style={s.apoio}>{detalhe}</Text>}
          </View>
          {!!apoio && <Text style={[s.apoio, { textAlign: 'right' }]}>{apoio}</Text>}
        </View>
      ))}
      <TouchableOpacity style={[s.linha, s.divisa, { minHeight: 52 }]} onPress={onHistorico} accessibilityRole="button">
        <Text style={[s.acao, s.meio]}>{t('v2.historicoCompleto')}</Text>
        <Text style={s.acao}>›</Text>
      </TouchableOpacity>
    </View>
  );
};
