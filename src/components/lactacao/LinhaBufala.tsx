import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { IconeAlerta } from '../../icons/linha';
import type { LinhaOrdenha } from '../../services/ordenhaListaService';
import type { EstadoEnvio } from '../../services/pendingOperationsService';
import { EtiquetaBrinco } from './EtiquetaBrinco';
import { RisquinhoEnvio } from './RisquinhoEnvio';
import { textoLinha } from './textos';

type Props = {
  linha: LinhaOrdenha;
  estadoEnvio?: EstadoEnvio;
  onPress: () => void;
  onTentarDeNovo?: () => void;
};

export const LinhaBufala: React.FC<Props> = ({ linha, estadoEnvio, onPress, onTentarDeNovo }) => {
  const { t } = useTranslation('lactacao');
  const { abaixo, direita } = useMemo(() => textoLinha(linha, new Date(), t), [linha, t]);
  const feita = linha.situacao === 'feita' && linha.ordenhaDoTurno != null;
  const nome = linha.nome?.trim() || linha.brinco;
  const alerta = linha.situacao === 'atencao' && linha.pertoDeSecar && !feita;

  // nas feitas: litros em negrito em cima; embaixo o risquinho e a hora
  const [litrosFeita, horaFeita] = feita ? direita.split(' · ') : ['', ''];

  return (
    <TouchableOpacity style={styles.linha} onPress={onPress} activeOpacity={0.6} accessibilityRole="button">
      <EtiquetaBrinco brinco={linha.brinco} situacao={linha.situacao === 'seca' ? 'neutra' : linha.situacao} />
      <View style={styles.meio}>
        <Text style={styles.nome} numberOfLines={1}>{nome}</Text>
        <View style={styles.abaixoLinha}>
          {alerta && <IconeAlerta tamanho={15} cor={colors.situacao.atencao} />}
          <Text style={styles.abaixo} numberOfLines={1}>{abaixo}</Text>
        </View>
      </View>
      {feita ? (
        <View style={styles.fim}>
          <Text style={styles.fimForte}>{litrosFeita}</Text>
          <View style={styles.fimHora}>
            {estadoEnvio && <RisquinhoEnvio estado={estadoEnvio} onTentarDeNovo={onTentarDeNovo} tamanho={14} />}
            <Text style={styles.fimTxt}>{horaFeita}</Text>
          </View>
        </View>
      ) : (
        <View style={styles.fim}>
          <Text style={styles.fimTxt}>{direita}</Text>
        </View>
      )}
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
    borderBottomColor: '#eef0f2',
  },
  meio: { flex: 1, minWidth: 0 },
  nome: { fontSize: 17, fontWeight: '700', color: colors.text.accent },
  abaixoLinha: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  abaixo: { fontSize: 14, color: colors.text.muted, flexShrink: 1 },
  fim: { alignItems: 'flex-end' },
  fimForte: { fontSize: 17, fontWeight: '800', color: colors.text.accent },
  fimHora: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  fimTxt: { fontSize: 13, color: colors.text.muted },
});
