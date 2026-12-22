import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { BotaoLer } from './BotaoLer';

type Props = {
  valor: string;
  onMudar: (v: string) => void;
  /** Prefixo da fazenda, mostrado fixo antes do número ("IZ"). */
  prefixo: string;
  onAbrir: () => void;
  onLer: () => void;
  mensagem: string | null;
};

/** Campo grande "Qual tag?": digita só o número (o prefixo já vem) ou encosta o leitor. */
export const CampoQualTag: React.FC<Props> = ({ valor, onMudar, prefixo, onAbrir, onLer, mensagem }) => {
  const { t } = useTranslation('rebanho');
  const [letras, setLetras] = useState(false);
  // Digitou letra: é a tag inteira (pode ser de outra fazenda), então o prefixo some.
  const comPrefixo = !!prefixo && !/[A-Za-z]/.test(valor);
  return (
    <View style={styles.caixa}>
      <Text style={styles.rotulo}>{t('v2.qualTag')}</Text>
      <View style={styles.linha}>
        <TouchableOpacity style={styles.teclado} onPress={() => setLetras(l => !l)} accessibilityRole="button" accessibilityLabel={t('v2.lida.teclado')}>
          <Text style={styles.tecladoTxt}>{letras ? '123' : 'ABC'}</Text>
        </TouchableOpacity>
        <View style={styles.meio}>
          {comPrefixo && <Text style={styles.prefixo}>{prefixo}-</Text>}
          <TextInput
            style={[styles.campo, valor.length > 6 && styles.campoLongo]}
            value={valor}
            onChangeText={onMudar}
            keyboardType={letras ? 'default' : 'number-pad'}
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={onAbrir}
            placeholder="___"
            placeholderTextColor={colors.text.placeholder}
            maxLength={10}
            accessibilityLabel={t('v2.qualTag')}
          />
        </View>
        <BotaoLer onPress={onLer} />
      </View>
      {comPrefixo && <Text style={styles.dica}>{t('v2.lida.soNumero', { prefixo: `${prefixo}-` })}</Text>}
      {mensagem ? <Text style={styles.mensagem}>{mensagem}</Text> : null}
      <TouchableOpacity style={[styles.abrir, !valor.trim() && styles.off]} disabled={!valor.trim()} onPress={onAbrir} accessibilityRole="button">
        <Text style={styles.botaoTxt}>{t('v2.lida.abrir')}</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  caixa: {
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.brand.primary,
    borderRadius: 18,
    padding: 12,
    marginBottom: 10,
  },
  rotulo: { textAlign: 'center', fontSize: 13, fontWeight: '700', color: colors.text.muted, textTransform: 'uppercase', letterSpacing: 0.3 },
  linha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 64 },
  prefixo: { fontSize: 34, fontWeight: '800', color: colors.text.muted, marginRight: 2 },
  campo: { minWidth: 90, flexShrink: 1, fontSize: 38, fontWeight: '800', color: colors.text.accent, letterSpacing: 1, paddingVertical: 4 },
  meio: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  // tag inteira com letras: menor, para caber entre os dois botões
  campoLongo: { fontSize: 24, letterSpacing: 0 },
  teclado: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  tecladoTxt: { fontSize: 13, fontWeight: '800', color: colors.text.muted },
  dica: { textAlign: 'center', fontSize: 13, color: colors.text.muted },
  mensagem: { textAlign: 'center', fontSize: 15, fontWeight: '800', color: colors.status.errorText, marginTop: 6 },
  abrir: { minHeight: 48, marginTop: 10, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brand.primary },
  off: { opacity: 0.5 },
  botaoTxt: { fontSize: 15, fontWeight: '800', color: colors.text.accent },
});
