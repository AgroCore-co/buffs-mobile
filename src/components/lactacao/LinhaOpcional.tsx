import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { colors } from '../../styles/colors';

type Props = { rotulo: string; valor: string; onPress: () => void; apagado?: boolean };

/** Linha "Dia · Hoje ›". */
export const LinhaOpcional: React.FC<Props> = ({ rotulo, valor, onPress, apagado }) => (
  <TouchableOpacity style={styles.linha} onPress={onPress} activeOpacity={0.7} accessibilityRole="button">
    <Text style={styles.rotulo}>{rotulo}</Text>
    <Text style={[styles.valor, apagado && styles.apagado]}>{valor} ›</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  linha: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    borderTopWidth: 1,
    borderTopColor: colors.border.default,
  },
  rotulo: { fontSize: 15, color: colors.text.muted },
  valor: { fontSize: 15, fontWeight: '800', color: colors.text.accent },
  apagado: { color: colors.text.placeholder },
});
