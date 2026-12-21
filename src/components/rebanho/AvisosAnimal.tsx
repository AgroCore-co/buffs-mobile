import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import type { Aviso } from '../../services/rebanhoService';

type Props = { avisos: Aviso[] };

/** Etiquetas de contorno com os avisos do animal. O texto vem do tipo (i18n), não do serviço. */
export const AvisosAnimal: React.FC<Props> = ({ avisos }) => {
  const { t } = useTranslation('rebanho');
  if (avisos.length === 0) return null;
  const texto = (a: Aviso): string => {
    switch (a.tipo) {
      case 'tratamento':
        return `${t('v2.avisos.tratamento')}: ${a.texto}`;
      case 'pesagemAntiga':
        return a.dias != null ? t('v2.pesagemAntiga', { dias: a.dias }) : t('v2.semPesagem');
      default:
        return t(`v2.avisos.${a.tipo}`);
    }
  };
  return (
    <View style={styles.linha}>
      {avisos.map((a, i) => (
        <View key={`${a.tipo}-${i}`} style={styles.etiqueta}>
          <Text style={styles.txt}>{texto(a)}</Text>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  etiqueta: {
    borderWidth: 1.5,
    borderColor: colors.border.default,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: colors.white,
  },
  txt: { fontSize: 12.5, fontWeight: '700', color: colors.text.muted },
});
