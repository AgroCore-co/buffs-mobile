import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { IconeCheck } from '../../icons/linha';

type Props = {
  /** Um valor por salvamento: dois salvamentos com o mesmo texto reiniciam os 5 s. */
  chave: string;
  texto: string;
  onDesfazer: () => void;
  onSumir: () => void;
  duracaoMs?: number;
};

export const BarraDesfazer: React.FC<Props> = ({ chave, texto, onDesfazer, onSumir, duracaoMs = 5000 }) => {
  const { t } = useTranslation('lactacao');
  const sumir = useRef(onSumir);
  sumir.current = onSumir;

  useEffect(() => {
    const id = setTimeout(() => sumir.current(), duracaoMs);
    return () => clearTimeout(id);
  }, [chave, texto, duracaoMs]);

  return (
    <View style={styles.barra}>
      <View style={styles.texto}>
        <IconeCheck tamanho={20} cor={colors.white} />
        <Text style={styles.txt} numberOfLines={2}>{texto}</Text>
      </View>
      <TouchableOpacity
        onPress={onDesfazer}
        style={styles.botao}
        hitSlop={{ top: 4, bottom: 4, left: 8, right: 8 }}
        accessibilityRole="button"
      >
        <Text style={styles.desfazer}>{t('v2.desfazer.acao')}</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  barra: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    minHeight: 52,
    backgroundColor: colors.bg.toast,
    borderRadius: 14,
    paddingLeft: 14,
    paddingRight: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 8,
    zIndex: 10,
  },
  texto: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  txt: { color: colors.white, fontSize: 15, flexShrink: 1 },
  botao: { minHeight: 48, minWidth: 48, paddingHorizontal: 10, justifyContent: 'center' },
  desfazer: { color: colors.brand.primary, fontWeight: '800', fontSize: 14 },
});
