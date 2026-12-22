import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import type { FiltroOrdenha } from '../../services/ordenhaListaService';

type Props = {
  ativo: FiltroOrdenha;
  contagens: { falta: number; feitas: number; pertoDeSecar: number; secas: number };
  onMudar: (f: FiltroOrdenha) => void;
};

const ORDEM: FiltroOrdenha[] = ['falta', 'feitas', 'pertoDeSecar', 'secas'];

export const ChipsFiltro: React.FC<Props> = ({ ativo, contagens, onMudar }) => {
  const { t } = useTranslation('lactacao');
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fila} style={styles.rolagem}>
      {ORDEM.map((f) => {
        const on = f === ativo;
        const n = contagens[f];
        const mostraNumero = f !== 'secas';
        return (
          <TouchableOpacity
            key={f}
            style={[styles.chip, on && styles.chipOn]}
            onPress={() => onMudar(f)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
          >
            <Text style={[styles.txt, on && styles.txtOn]}>{t(`v2.filtro.${f}`)}</Text>
            {mostraNumero && f === 'falta' ? (
              <View style={[styles.selo, on && styles.seloOn]}>
                <Text style={[styles.seloTxt, on && styles.seloTxtOn]}>{n}</Text>
              </View>
            ) : mostraNumero ? (
              <Text style={[styles.num, on && styles.txtOn]}>{n}</Text>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  rolagem: { flexGrow: 0, marginBottom: 8 },
  fila: { gap: 8, paddingHorizontal: 2 },
  chip: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border.default,
    backgroundColor: colors.white,
  },
  chipOn: { backgroundColor: colors.text.accent, borderColor: colors.text.accent },
  txt: { fontSize: 15, fontWeight: '600', color: colors.text.accent },
  txtOn: { color: colors.white },
  num: { fontSize: 15, fontWeight: '600', color: colors.text.muted },
  selo: {
    backgroundColor: colors.situacao.atencao,
    borderRadius: 11,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seloOn: { backgroundColor: colors.white },
  seloTxt: { fontSize: 13, fontWeight: '700', color: colors.white },
  seloTxtOn: { color: colors.text.accent },
});
