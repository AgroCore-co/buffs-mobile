import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { idadeTexto } from '../../utils/rebanhoRegras';
import type { Ficha } from '../../services/rebanhoService';
import { EtiquetaBrinco } from '../lactacao/EtiquetaBrinco';
import { IconeBaixa, IconeBalanca, IconeSeringa, IconeVoltar } from '../../icons/linha';
import { chaveCategoria } from './validacaoNovo';

type Props = {
  ficha: Ficha;
  agora: Date;
  onPesar: () => void;
  onMedicar: () => void;
  /** Animal ativo: dar baixa. */
  onBaixa: () => void;
  /** Animal inativo: reativar. */
  onReativar: () => void;
};

export const TopoFicha: React.FC<Props> = ({ ficha, agora, onPesar, onMedicar, onBaixa, onReativar }) => {
  const { t } = useTranslation('rebanho');
  const { animal } = ficha;
  const nome = animal.nome?.trim() || animal.brinco;
  const categoria = animal.maturidade
    ? t(chaveCategoria(animal.maturidade, animal.sexo))
    : animal.sexo && t(animal.sexo === 'F' ? 'v2.novo.femea' : 'v2.novo.macho');
  const contexto = [categoria, animal.raca, idadeTexto(animal.dtNascimento, agora)]
    .filter(Boolean)
    .join(' · ');

  return (
    <View>
      <View style={styles.quem}>
        <EtiquetaBrinco brinco={animal.brinco} situacao={animal.ativo ? 'feita' : 'neutra'} tamanho="folha" />
        <View style={styles.quemTexto}>
          <Text style={styles.nome} numberOfLines={1}>{nome}</Text>
          {contexto !== '' && <Text style={styles.contexto} numberOfLines={2}>{contexto}</Text>}
        </View>
      </View>

      <View style={styles.botoes}>
        {/* Animal inativo não recebe pesagem nem remédio: só reativar. */}
        <TouchableOpacity
          style={[styles.botao, !animal.ativo && styles.botaoOff]}
          onPress={onPesar}
          disabled={!animal.ativo}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityState={{ disabled: !animal.ativo }}
        >
          <IconeBalanca tamanho={26} cor={colors.text.accent} />
          <Text style={styles.botaoTxt}>{t('v2.acoes.pesar')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.botao, !animal.ativo && styles.botaoOff]}
          onPress={onMedicar}
          disabled={!animal.ativo}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityState={{ disabled: !animal.ativo }}
        >
          <IconeSeringa tamanho={26} cor={colors.text.accent} />
          <Text style={styles.botaoTxt}>{t('v2.acoes.medicar')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.botao}
          onPress={animal.ativo ? onBaixa : onReativar}
          activeOpacity={0.7}
          accessibilityRole="button"
        >
          {animal.ativo
            ? <IconeBaixa tamanho={26} cor={colors.text.accent} />
            : <IconeVoltar tamanho={26} cor={colors.text.accent} />}
          <Text style={styles.botaoTxt}>{animal.ativo ? t('v2.acoes.darBaixa') : t('v2.acoes.reativar')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  quem: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  quemTexto: { flex: 1, minWidth: 0 },
  nome: { fontSize: 20, fontWeight: '800', color: colors.text.accent },
  contexto: { fontSize: 14, color: colors.text.muted, marginTop: 2 },
  botoes: { flexDirection: 'row', gap: 8, marginTop: 16 },
  botao: {
    flex: 1,
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.border.default,
    borderRadius: 14,
    paddingHorizontal: 4,
  },
  botaoOff: { opacity: 0.5 },
  botaoTxt: { fontSize: 14, fontWeight: '800', color: colors.text.accent },
});
