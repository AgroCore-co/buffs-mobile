import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { IconeNfc } from '../../icons/linha';

/** "Ler" que fica dentro do campo de tag, na ponta direita. Abre a folha de leitura. */
export const BotaoLer: React.FC<{ onPress: () => void }> = ({ onPress }) => {
  const { t } = useTranslation('rebanho');
  return (
    <TouchableOpacity style={styles.ler} onPress={onPress} activeOpacity={0.7} accessibilityRole="button">
      <IconeNfc tamanho={20} cor={colors.text.accent} />
      <Text style={styles.txt}>{t('v2.ler')}</Text>
    </TouchableOpacity>
  );
};

/** Moldura de todo campo de tag: o que se digita à esquerda e "Ler" embutido à direita. */
export const CaixaTag: React.FC<{ onLer: () => void; children: React.ReactNode }> = ({ onLer, children }) => (
  <View style={styles.caixa}>
    {children}
    <BotaoLer onPress={onLer} />
  </View>
);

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
  ler: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10 },
  txt: { fontSize: 14, fontWeight: '800', color: colors.text.accent },
});
