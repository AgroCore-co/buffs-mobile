import { StyleSheet } from 'react-native';
import { colors } from '../../styles/colors';

/** Quadros brancos da ficha do animal. */
export const estilosFicha = StyleSheet.create({
  quadro: {
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.border.default,
    borderRadius: 16,
    paddingHorizontal: 14,
    marginTop: 14,
  },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8 },
  divisa: { borderTopWidth: 1, borderTopColor: colors.border.default },
  meio: { flex: 1, minWidth: 0 },
  rotulo: { fontSize: 13, color: colors.text.muted },
  forte: { fontSize: 17, fontWeight: '800', color: colors.text.accent },
  apoio: { fontSize: 13, color: colors.text.muted, marginTop: 1 },
  acao: { fontSize: 14, fontWeight: '800', color: colors.text.accent },
});
