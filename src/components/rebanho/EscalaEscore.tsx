import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../../styles/colors';

type Props = { valor: number | null; /** Sem `onMudar` é só leitura. */ onMudar?: (n: number) => void };

/** Escore corporal de 1 a 5, com o valor marcado. Escore quebrado (3,34) marca o mais perto. */
export const EscalaEscore: React.FC<Props> = ({ valor, onMudar }) => {
  const marcado = valor == null ? null : Math.round(valor);
  return (
    <View style={styles.linha}>
      {[1, 2, 3, 4, 5].map(n => (
        <TouchableOpacity
          key={n}
          style={[styles.caixa, !onMudar && styles.leitura, n === marcado && styles.on]}
          disabled={!onMudar}
          onPress={() => onMudar?.(n)}
          accessibilityRole={onMudar ? 'button' : 'text'}
          accessibilityState={{ selected: n === marcado }}
        >
          <Text style={[styles.txt, !onMudar && n !== marcado && styles.apagado]}>{n}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', gap: 8 },
  caixa: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border.default,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  leitura: { minHeight: 36, borderRadius: 10 },
  on: { borderColor: colors.brand.dark, backgroundColor: colors.brand.primary },
  txt: { fontSize: 18, fontWeight: '800', color: colors.text.accent },
  apagado: { color: colors.text.placeholder },
});
