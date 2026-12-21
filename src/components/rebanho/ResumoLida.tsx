import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { estilosFolha as s } from '../lactacao/FolhaBase';
import { RisquinhoEnvio } from '../lactacao/RisquinhoEnvio';
import type { EstadoEnvio } from '../../services/pendingOperationsService';
import type { TipoLida } from '../../services/lidaService';
import type { LinhaAnimal as Animal } from '../../services/rebanhoService';
import { LinhaAnimal } from './LinhaAnimal';

type Props = {
  tipo: TipoLida;
  /** "Ivermectina · Lote Bezerros" */
  subtitulo: string;
  feitos: number;
  naoReceberam: Animal[];
  naoPassaram: Animal[];
  totalAplicado: number;
  unidade: string | null;
  /** Pior situação de envio dos registros da lida; `null` sem registros. */
  envio: EstadoEnvio | null;
  onTentarDeNovo: () => void;
  onAnimal: (id: string) => void;
  onVoltar: () => void;
};

const fmt = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
const nomeDe = (a: Animal) => a.nome?.trim() || a.brinco;

/** Resumo depois de encerrar: feitos, não receberam, não passaram (tocável), total aplicado, envio. */
export const ResumoLida: React.FC<Props> = ({
  tipo, subtitulo, feitos, naoReceberam, naoPassaram, totalAplicado, unidade, envio, onTentarDeNovo, onAnimal, onVoltar,
}) => {
  const { t } = useTranslation('rebanho');
  const insets = useSafeAreaInsets();
  const [verNaoPassaram, setVerNaoPassaram] = useState(false);
  const u = unidade ? t(`v2.lida.unidades.${unidade}`, { defaultValue: unidade }) : '';

  return (
    <View style={styles.tela}>
      <View style={{ height: insets.top, backgroundColor: colors.brand.statusBar }} />
      <View style={styles.topo}>
        <Text style={styles.titulo}>{t('v2.lida.encerrada')}</Text>
        <Text style={styles.subtitulo} numberOfLines={2}>{subtitulo}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.conteudo}>
        <View style={styles.linha}>
          <Text style={styles.rotulo}>{t(tipo === 'sanitario' ? 'v2.lida.medicados' : 'v2.lida.pesados')}</Text>
          <Text style={styles.valor}>{feitos}</Text>
        </View>
        {tipo === 'sanitario' && (
          <View style={styles.linha}>
            <Text style={styles.rotulo}>{t('v2.lida.naoReceberam')}</Text>
            <Text style={styles.valor} numberOfLines={2}>
              {naoReceberam.length}
              {naoReceberam.length ? ` · ${naoReceberam.map(nomeDe).join(', ')}` : ''}
            </Text>
          </View>
        )}
        <TouchableOpacity
          style={styles.linha}
          disabled={naoPassaram.length === 0}
          onPress={() => setVerNaoPassaram(v => !v)}
          accessibilityRole="button"
        >
          <Text style={styles.rotulo}>{t('v2.lida.naoPassaram')}</Text>
          <Text style={styles.valor}>{naoPassaram.length}{naoPassaram.length ? ' ›' : ''}</Text>
        </TouchableOpacity>
        {verNaoPassaram && naoPassaram.map(a => (
          <LinhaAnimal key={a.id} animal={a} situacao="falta" onPress={() => onAnimal(a.id)} />
        ))}
        {tipo === 'sanitario' && (
          <View style={styles.linha}>
            <Text style={styles.rotulo}>{t('v2.lida.totalAplicado')}</Text>
            <Text style={styles.valor}>{fmt(totalAplicado)} {u}</Text>
          </View>
        )}
        {envio && (
          <View style={styles.linha}>
            <Text style={styles.rotulo}>{t('v2.lida.envio')}</Text>
            <RisquinhoEnvio estado={envio} onTentarDeNovo={onTentarDeNovo} tamanho={18} />
          </View>
        )}
        <TouchableOpacity style={s.botao} onPress={onVoltar} accessibilityRole="button">
          <Text style={s.botaoTxt}>{t('v2.lida.voltarRebanho')}</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.bg.screen },
  topo: { backgroundColor: colors.brand.primary, paddingHorizontal: 16, paddingVertical: 10 },
  titulo: { fontSize: 22, fontWeight: '900', color: colors.text.accent },
  subtitulo: { fontSize: 14, fontWeight: '600', color: colors.text.accent, marginTop: 2 },
  conteudo: { padding: 14, paddingBottom: 40 },
  linha: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.default,
  },
  rotulo: { fontSize: 16, color: colors.text.muted },
  valor: { fontSize: 17, fontWeight: '800', color: colors.text.accent, flexShrink: 1, textAlign: 'right' },
});
