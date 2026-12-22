import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { LIMITE_OCORRENCIA } from '../../utils/lactacaoRegras';
import { LinhaOpcional } from './LinhaOpcional';
import { RolarAoAbrir } from './FolhaBase';

type Props = { valor: string; onMudar: (v: string) => void; rotulo: string; placeholder: string };

/** Linha "Algo diferente?: Escrever ›" que vira campo de até 50 letras. */
export const CampoObservacao: React.FC<Props> = ({ valor, onMudar, rotulo, placeholder }) => {
  const { t } = useTranslation('lactacao');
  const [escrevendo, setEscrevendo] = useState(false);
  if (!escrevendo) {
    return (
      <LinhaOpcional
        rotulo={rotulo}
        valor={valor ? valor : t('v2.folha.escrever')}
        apagado={!valor}
        onPress={() => setEscrevendo(true)}
      />
    );
  }
  return (
    <View style={styles.box}>
      <RolarAoAbrir />
      <Text style={styles.rotulo}>{rotulo}</Text>
      <BottomSheetTextInput
        style={styles.input}
        value={valor}
        onChangeText={onMudar}
        maxLength={LIMITE_OCORRENCIA}
        placeholder={placeholder}
        placeholderTextColor={colors.text.placeholder}
        autoFocus
      />
      <Text style={styles.contador}>{valor.length}/{LIMITE_OCORRENCIA}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  box: { borderTopWidth: 1, borderTopColor: colors.border.default, paddingVertical: 8 },
  // Mesma margem do rótulo da LinhaOpcional ("Dia"), para não pular ao abrir.
  rotulo: { fontSize: 15, color: colors.text.muted, marginBottom: 4, paddingHorizontal: 2 },
  input: {
    minHeight: 48,
    backgroundColor: colors.bg.input,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.text.accent,
  },
  contador: { alignSelf: 'flex-end', fontSize: 12, color: colors.text.muted, marginTop: 2 },
});
