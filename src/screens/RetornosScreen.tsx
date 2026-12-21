import React, { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, ToastAndroid, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { colors } from '../styles/colors';
import { usePropriedade } from '../context/PropriedadeContext';
import { IconeVoltar } from '../icons/linha';
import { EtiquetaBrinco } from '../components/lactacao/EtiquetaBrinco';
import { BarraDesfazer } from '../components/lactacao/BarraDesfazer';
import { FolhaRetorno, type RetornoSalvo } from '../components/rebanho/FolhaRetorno';
import { agruparRetornos } from '../components/rebanho/gruposRetornos';
import { executarPassos } from '../components/rebanho/lidaPassos';
import { listarRetornos, type LinhaRetorno } from '../services/rebanhoService';
import { desfazerRegistro, reabrirRetorno } from '../services/manejoService';

type Barra = { chave: string; texto: string; desfazer: () => Promise<void> };

export const RetornosScreen = () => {
  const { t } = useTranslation('rebanho');
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { propriedadeSelecionada } = usePropriedade();
  const propriedadeId = propriedadeSelecionada ?? '';

  const [linhas, setLinhas] = useState<LinhaRetorno[]>([]);
  const [carregou, setCarregou] = useState(false);
  const [proximosAbertos, setProximosAbertos] = useState(false);
  const [aberto, setAberto] = useState<LinhaRetorno | null>(null);
  const [barra, setBarra] = useState<Barra | null>(null);
  const seq = useRef(0);

  const carregar = useCallback(async () => {
    if (!propriedadeId) return;
    try {
      setLinhas(await listarRetornos(propriedadeId, new Date()));
    } catch (err) {
      console.error('RetornosScreen: listar', err);
      ToastAndroid.show(t('v2.retornos.erroCarregar'), ToastAndroid.LONG);
    } finally {
      setCarregou(true);
    }
  }, [propriedadeId, t]);

  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  const salvou = (r: LinhaRetorno, res: RetornoSalvo) => {
    setAberto(null);
    seq.current += 1;
    const nome = r.bufalo.nome?.trim() || r.bufalo.brinco;
    const passos: (() => Promise<unknown>)[] = res.tipo === 'aplicado'
      ? [() => desfazerRegistro('eventos_sanitarios', res.idNovo), () => reabrirRetorno(r.idRegistro)]
      : [() => reabrirRetorno(r.idRegistro)];
    setBarra({
      chave: `${r.idRegistro}-${seq.current}`,
      texto: `${nome} · ${t(res.tipo === 'aplicado' ? 'v2.retornos.cumprido' : 'v2.retornos.curouFeito')}`,
      desfazer: async () => {
        const out = await executarPassos(passos);
        if (out.falhas > 0) ToastAndroid.show(t('v2.lida.erroDesfazer'), ToastAndroid.LONG);
        await carregar();
      },
    });
    carregar();
  };

  const g = agruparRetornos(linhas);

  const linha = (r: LinhaRetorno, cor: 'atencao' | 'falta' | 'neutra') => {
    const detalhe = [r.doenca, r.remedio].filter(Boolean).join(' · ');
    return (
      <TouchableOpacity key={r.idRegistro} style={styles.linha} onPress={() => setAberto(r)} activeOpacity={0.6} accessibilityRole="button">
        <EtiquetaBrinco brinco={r.bufalo.brinco} situacao={cor} />
        <View style={styles.meio}>
          <Text style={styles.nome} numberOfLines={1}>{r.bufalo.nome?.trim() || r.bufalo.brinco}</Text>
          <Text style={styles.detalhe} numberOfLines={1}>{detalhe}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const secao = (titulo: string, cor: string, itens: LinhaRetorno[], situacao: 'atencao' | 'falta') =>
    itens.length === 0 ? null : (
      <View>
        <Text style={[styles.secao, { color: cor }]}>{titulo} · {itens.length}</Text>
        {itens.map(r => linha(r, situacao))}
      </View>
    );

  return (
    <View style={styles.tela}>
      <View style={{ height: insets.top, backgroundColor: colors.brand.statusBar }} />
      <View style={styles.topo}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.voltar} accessibilityRole="button">
          <IconeVoltar tamanho={24} />
        </TouchableOpacity>
        <Text style={styles.titulo}>{t('v2.retornos.titulo')}</Text>
      </View>

      <ScrollView style={styles.corpo} contentContainerStyle={styles.corpoConteudo}>
        {secao(t('v2.retornos.atrasados'), colors.situacao.atencao, g.atrasados, 'atencao')}
        {secao(t('v2.retornos.hoje'), colors.situacao.falta, g.hoje, 'falta')}
        {g.totalProximos > 0 && (
          <View>
            <TouchableOpacity style={styles.proximos} onPress={() => setProximosAbertos(v => !v)} accessibilityRole="button">
              <Text style={styles.proximosTxt}>{t('v2.retornos.proximosN', { n: g.totalProximos })}</Text>
              <Text style={styles.proximosTxt}>{proximosAbertos ? '⌄' : '›'}</Text>
            </TouchableOpacity>
            {proximosAbertos && g.proximos.map(r => linha(r, 'neutra'))}
          </View>
        )}
        {carregou && linhas.length === 0 && <Text style={styles.vazio}>{t('v2.retornos.vazio')}</Text>}
      </ScrollView>

      {barra && (
        <BarraDesfazer
          chave={barra.chave}
          texto={barra.texto}
          onDesfazer={async () => {
            const b = barra;
            setBarra(null);
            try {
              await b.desfazer();
            } catch (err) {
              console.error('RetornosScreen: desfazer', err);
            }
          }}
          onSumir={() => setBarra(null)}
        />
      )}

      {aberto && (
        <FolhaRetorno
          retorno={aberto}
          propriedadeId={propriedadeId}
          onSalvo={res => salvou(aberto, res)}
          onFechar={() => setAberto(null)}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.bg.screen },
  topo: {
    backgroundColor: colors.brand.primary,
    paddingHorizontal: 8,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 4,
  },
  voltar: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontSize: 19, fontWeight: '900', color: colors.text.accent, marginLeft: 4 },
  corpo: { flex: 1 },
  corpoConteudo: { padding: 12, paddingBottom: 90 },
  secao: { fontSize: 14, fontWeight: '900', marginTop: 8, marginBottom: 4, textTransform: 'uppercase' },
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
  detalhe: { fontSize: 14, color: colors.text.muted, marginTop: 2 },
  proximos: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginTop: 8,
  },
  proximosTxt: { fontSize: 16, fontWeight: '800', color: colors.text.muted },
  vazio: { textAlign: 'center', fontSize: 16, color: colors.text.muted, marginTop: 40 },
});
