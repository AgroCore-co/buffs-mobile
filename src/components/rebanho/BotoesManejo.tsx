import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { IconeBalanca, IconeCalendario, IconeSeringa } from '../../icons/linha';

type Props = {
  retornos: number;
  onPesagem: () => void;
  onSanitario: () => void;
  onRetornos: () => void;
};

const HIT = { top: 4, bottom: 4, left: 0, right: 0 };

export const BotoesManejo: React.FC<Props> = ({ retornos, onPesagem, onSanitario, onRetornos }) => {
  const { t } = useTranslation('rebanho');
  const alerta = retornos > 0;
  return (
    <View style={styles.linha}>
      <TouchableOpacity style={styles.botao} onPress={onPesagem} hitSlop={HIT} activeOpacity={0.7} accessibilityRole="button">
        <IconeBalanca tamanho={20} cor={colors.text.accent} />
        <Text style={styles.texto} numberOfLines={1}>{t('v2.botoes.pesagem')}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.botao} onPress={onSanitario} hitSlop={HIT} activeOpacity={0.7} accessibilityRole="button">
        <IconeSeringa tamanho={20} cor={colors.text.accent} />
        <Text style={styles.texto} numberOfLines={1}>{t('v2.botoes.sanitario')}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.botao, alerta && styles.botaoAlerta]}
        onPress={onRetornos}
        hitSlop={HIT}
        activeOpacity={0.7}
        accessibilityRole="button"
      >
        <IconeCalendario tamanho={20} cor={alerta ? colors.situacao.falta : colors.text.accent} />
        <Text style={styles.texto} numberOfLines={1}>{t('v2.botoes.retornos')}</Text>
        {alerta && (
          <View style={styles.selo}>
            <Text style={styles.seloTxt}>{retornos}</Text>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', gap: 8 },
  botao: {
    flex: 1,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 4,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.border.default,
    borderRadius: 12,
  },
  botaoAlerta: { borderColor: colors.situacao.falta },
  texto: { fontSize: 11.5, fontWeight: '800', color: colors.text.accent, letterSpacing: 0.2, flexShrink: 1 },
  selo: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.situacao.falta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seloTxt: { fontSize: 11, fontWeight: '800', color: colors.white },
});
