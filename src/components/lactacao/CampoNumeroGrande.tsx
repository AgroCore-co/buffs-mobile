import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { colors } from '../../styles/colors';

type Props = { valor: string; onMudar: (v: string) => void; unidade: string; dica?: string; inputRef?: React.Ref<any> };

export const CampoNumeroGrande: React.FC<Props> = ({ valor, onMudar, unidade, dica, inputRef }) => (
  <View>
    <View style={styles.linha}>
      <BottomSheetTextInput
        ref={inputRef}
        style={styles.campo}
        value={valor}
        onChangeText={onMudar}
        keyboardType="decimal-pad"
        autoFocus
        placeholder="0"
        placeholderTextColor={colors.text.placeholder}
        maxLength={7}
        selectionColor={colors.brand.dark}
        accessibilityLabel={unidade}
      />
      <Text style={styles.unidade}>{unidade}</Text>
    </View>
    {dica ? <Text style={styles.dica}>{dica}</Text> : null}
  </View>
);

const styles = StyleSheet.create({
  linha: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: colors.brand.primary,
    marginHorizontal: 22,
  },
  campo: {
    fontSize: 42,
    fontWeight: '800',
    color: colors.text.accent,
    textAlign: 'center',
    minWidth: 90,
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  unidade: { fontSize: 20, fontWeight: '700', color: colors.text.muted },
  dica: { textAlign: 'center', fontSize: 13, color: colors.text.muted, marginTop: 4, marginBottom: 8 },
});
