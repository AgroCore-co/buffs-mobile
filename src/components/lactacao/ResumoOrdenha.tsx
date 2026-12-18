import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { formatarLitros } from '../../utils/numero';
import type { Turno } from '../../utils/lactacaoRegras';
import type { EstadoEnvio } from '../../services/pendingOperationsService';
import { RisquinhoEnvio } from './RisquinhoEnvio';

type Props = {
  turno: Turno;
  feitas: number;
  emLactacao: number;
  tanque: { quantidade: number; quando: string; estado: EstadoEnvio } | null;
  coletasHoje: { nomeIndustria: string; quantidade: number; estado: EstadoEnvio }[];
  onTanque: () => void;
  onTentarDeNovo: (recordId: string) => void;
};

export const ResumoOrdenha: React.FC<Props> = ({
  turno, feitas, emLactacao, tanque, coletasHoje, onTanque, onTentarDeNovo,
}) => {
  const { t } = useTranslation('lactacao');
  const pct = emLactacao > 0 ? Math.min(100, Math.round((feitas / emLactacao) * 100)) : 0;
  return (
    <View style={styles.bloco}>
      <View style={styles.dois}>
        <View style={styles.quadro}>
          <Text style={styles.rotulo}>{t(turno === 'M' ? 'v2.resumo.turnoManha' : 'v2.resumo.turnoTarde')}</Text>
          <Text style={styles.valor}>{t('v2.resumo.feitasDe', { feitas, total: emLactacao })}</Text>
          <View style={styles.prog}><View style={[styles.progCheia, { width: `${pct}%` }]} /></View>
        </View>
        <TouchableOpacity style={styles.quadro} onPress={onTanque} accessibilityRole="button" activeOpacity={0.7}>
          <Text style={styles.rotulo}>{t('v2.resumo.tanque')} ›</Text>
          <View style={styles.valorLinha}>
            <Text style={styles.valor}>{tanque ? formatarLitros(tanque.quantidade) : '—'}</Text>
            {tanque && (
              <RisquinhoEnvio estado={tanque.estado} onTentarDeNovo={() => onTentarDeNovo('tanque')} tamanho={15} />
            )}
          </View>
          {tanque && <Text style={styles.rotulo}>{tanque.quando}</Text>}
        </TouchableOpacity>
      </View>
      {coletasHoje.map((c, i) => (
        <View key={`${c.nomeIndustria}-${i}`} style={styles.coleta}>
          <Text style={styles.coletaTxt} numberOfLines={1}>
            {t('v2.resumo.coleta', { industria: c.nomeIndustria, litros: formatarLitros(c.quantidade) })}
          </Text>
          <RisquinhoEnvio estado={c.estado} onTentarDeNovo={() => onTentarDeNovo(`coleta-${i}`)} tamanho={14} />
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  bloco: { marginBottom: 8 },
  dois: { flexDirection: 'row', gap: 8 },
  quadro: {
    flex: 1,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: 14,
    padding: 10,
    minHeight: 48,
  },
  rotulo: { fontSize: 13, color: colors.text.muted },
  valorLinha: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  valor: { fontSize: 21, fontWeight: '800', color: colors.text.accent },
  prog: { height: 6, borderRadius: 3, backgroundColor: colors.border.default, marginTop: 6, overflow: 'hidden' },
  progCheia: { height: 6, backgroundColor: colors.situacao.feita },
  coleta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, paddingHorizontal: 4 },
  coletaTxt: { fontSize: 13, color: colors.text.muted, flexShrink: 1 },
});
