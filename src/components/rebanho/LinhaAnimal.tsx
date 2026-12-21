import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { diaLocal } from '../../utils/lactacaoRegras';
import type { LinhaAnimal as Animal } from '../../services/rebanhoService';
import { EtiquetaBrinco } from '../lactacao/EtiquetaBrinco';
import type { Situacao } from '../../services/ordenhaListaService';

type Props = {
  animal: Animal;
  onPress: () => void;
  /** Cor da borda da etiqueta (na lida: feita/falta). */
  situacao?: Situacao | 'neutra';
  /** Texto curto à direita (ex.: "3,6 ml" ou "Inativo"). */
  fim?: string;
};

const dataCurta = (valor: string): string => {
  const [, m, d] = diaLocal(valor).split('-');
  return `${d}/${m}`;
};

export const LinhaAnimal: React.FC<Props> = ({ animal, onPress, situacao = 'neutra', fim }) => {
  const { t } = useTranslation('rebanho');
  const nome = animal.nome?.trim() || animal.brinco;
  const categoria = animal.maturidade
    ? animal.maturidade === 'B' && animal.sexo === 'F'
      ? t('v2.bezerra')
      : t(`maturity.${animal.maturidade}` as "maturity.V")
    : null;
  const peso =
    animal.ultimoPeso != null && animal.dtUltimoPeso
      ? t('v2.pesoEm', { peso: Math.round(animal.ultimoPeso), data: dataCurta(animal.dtUltimoPeso) })
      : t('v2.semPesagem');
  const abaixo = [categoria, peso].filter(Boolean).join(' · ');

  return (
    <TouchableOpacity style={styles.linha} onPress={onPress} activeOpacity={0.6} accessibilityRole="button">
      <EtiquetaBrinco brinco={animal.brinco} situacao={situacao} />
      <View style={styles.meio}>
        <Text style={styles.nome} numberOfLines={1}>{nome}</Text>
        <Text style={styles.abaixo} numberOfLines={1}>{abaixo}</Text>
      </View>
      {fim ? <Text style={styles.fim} numberOfLines={1}>{fim}</Text> : null}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 68,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.default,
  },
  meio: { flex: 1, minWidth: 0 },
  nome: { fontSize: 17, fontWeight: '700', color: colors.text.accent },
  abaixo: { fontSize: 14, color: colors.text.muted, marginTop: 2 },
  fim: { fontSize: 15, fontWeight: '800', color: colors.text.accent, maxWidth: '40%' },
});
