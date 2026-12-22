import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../styles/colors';
import { separarBrinco } from '../../utils/brinco';
import type { Situacao } from '../../services/ordenhaListaService';

type Props = {
  brinco: string;
  situacao: Situacao | 'neutra';
  tamanho?: 'lista' | 'folha' | 'proxima';
};

const TAMANHOS = {
  lista: { w: 64, h: 52, num: 17, pre: 11 },
  folha: { w: 70, h: 57, num: 19, pre: 11.5 },
  proxima: { w: 60, h: 49, num: 16, pre: 10.5 },
};

export const corDaSituacao = (s: Situacao | 'neutra'): string =>
  s === 'falta' ? colors.situacao.falta
    : s === 'feita' ? colors.situacao.feita
    : s === 'atencao' ? colors.situacao.atencao
    : colors.border.default;

export const EtiquetaBrinco: React.FC<Props> = ({ brinco, situacao, tamanho = 'lista' }) => {
  const { prefixo, numero } = separarBrinco(brinco);
  const m = TAMANHOS[tamanho];
  return (
    <View
      style={[styles.caixa, { width: m.w, height: m.h, borderColor: corDaSituacao(situacao) }]}
    >
      <Text style={[styles.prefixo, { fontSize: m.pre }]} numberOfLines={1}>
        {prefixo || ' '}
      </Text>
      <Text
        style={[styles.numero, { fontSize: m.num }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
      >
        {numero}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  caixa: {
    borderWidth: 2,
    borderRadius: 10,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  prefixo: { fontWeight: '700', color: colors.text.muted, letterSpacing: 0.3 },
  numero: { fontWeight: '800', color: colors.text.accent, letterSpacing: -0.2, maxWidth: '100%' },
});
