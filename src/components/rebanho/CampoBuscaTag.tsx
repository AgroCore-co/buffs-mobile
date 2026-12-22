import React from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { IconeBusca } from '../../icons/linha';
import { CaixaTag } from './BotaoLer';

type Props = { valor: string; onMudar: (texto: string) => void; onLer: () => void };

export const CampoBuscaTag: React.FC<Props> = ({ valor, onMudar, onLer }) => {
  const { t } = useTranslation('rebanho');
  return (
    <CaixaTag onLer={onLer}>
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
    </CaixaTag>
  );
};

const styles = StyleSheet.create({
  campo: { flex: 1, fontSize: 17, color: colors.text.accent, minHeight: 48 },
});
