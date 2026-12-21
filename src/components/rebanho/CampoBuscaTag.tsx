import React from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { IconeBusca, IconeNfc } from '../../icons/linha';

type Props = { valor: string; onMudar: (texto: string) => void; onLer: () => void };

export const CampoBuscaTag: React.FC<Props> = ({ valor, onMudar, onLer }) => {
  const { t } = useTranslation('rebanho');
  return (
    <View style={styles.caixa}>
      <IconeBusca tamanho={20} cor={colors.text.muted} />
      <TextInput
        style={styles.campo}
        value={valor}
        onChangeText={onMudar}
        placeholder={t('v2.busca')}
        placeholderTextColor={colors.text.placeholder}
        autoCorrect={false}
        autoCapitalize="characters"
        returnKeyType="search"
      />
      <TouchableOpacity style={styles.ler} onPress={onLer} activeOpacity={0.7} accessibilityRole="button">
        <IconeNfc tamanho={20} cor={colors.text.accent} />
        <Text style={styles.lerTxt}>{t('v2.ler')}</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  caixa: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.border.default,
    borderRadius: 14,
    paddingLeft: 12,
    paddingRight: 6,
    gap: 8,
  },
  campo: { flex: 1, fontSize: 17, color: colors.text.accent, minHeight: 48 },
  ler: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10 },
  lerTxt: { fontSize: 14, fontWeight: '800', color: colors.text.accent },
});
