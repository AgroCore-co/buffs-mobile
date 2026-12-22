import React, { useCallback, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { colors } from '../../styles/colors';

type Props = { valor: string; onMudar: (v: string) => void; unidade: string; dica?: string; inputRef?: React.Ref<any> };

/**
 * Número grande da folha. O teclado só abre quando a pessoa toca no campo (não ao abrir a folha);
 * a faixa toda, com o "L", é área de toque.
 */
export const CampoNumeroGrande: React.FC<Props> = ({ valor, onMudar, unidade, dica, inputRef }) => {
  const campo = useRef<any>(null);
  const guardar = useCallback(
    (el: any) => {
      campo.current = el;
      if (typeof inputRef === 'function') inputRef(el);
      else if (inputRef) (inputRef as React.MutableRefObject<any>).current = el;
    },
    [inputRef],
  );
  return (
    <View>
      <Pressable style={styles.linha} onPress={() => campo.current?.focus()} accessible={false}>
        <BottomSheetTextInput
          ref={guardar}
          style={styles.campo}
          value={valor}
          onChangeText={onMudar}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={colors.text.placeholder}
          maxLength={7}
          selectionColor={colors.brand.dark}
          accessibilityLabel={unidade}
        />
        <Text style={styles.unidade}>{unidade}</Text>
      </Pressable>
      {dica ? <Text style={styles.dica}>{dica}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  linha: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: colors.brand.primary,
    marginHorizontal: 22,
    minHeight: 64,
  },
  campo: {
    fontSize: 42,
    fontWeight: '800',
    color: colors.text.accent,
    textAlign: 'center',
    paddingVertical: 4,
    paddingHorizontal: 0,
  },
  // Mesmo espaço entre o número e o "L" com o campo vazio ou preenchido.
  unidade: { fontSize: 20, fontWeight: '700', color: colors.text.muted, marginLeft: 8 },
  dica: { textAlign: 'center', fontSize: 13, color: colors.text.muted, marginTop: 4, marginBottom: 8 },
});
