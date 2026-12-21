import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  ToastAndroid,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { colors } from '../styles/colors';
import { usePropriedade } from '../context/PropriedadeContext';
import { useListaRebanho } from '../hooks/useListaRebanho';
import { useNfcScan } from '../hooks/useNfcScan';
import { buscarPorTag, type FiltrosRebanho, type LinhaAnimal as Animal } from '../services/rebanhoService';
import { IconeMais, IconeNfc } from '../icons/linha';
import IconFiltro from '../icons/filter';
import FiltroRebanho from '../components/SearchBar';
import { CadastrarBufaloForm } from '../components/CriaBufaloBottomSheet';
import BuffaloLoader from '../components/BufaloLoader';
import { BotaoMais } from '../components/lactacao/BotaoMais';
import { BotoesManejo } from '../components/rebanho/BotoesManejo';
import { CampoBuscaTag } from '../components/rebanho/CampoBuscaTag';
import { LinhaAnimal } from '../components/rebanho/LinhaAnimal';

type RootStackParamList = {
  MainTab: undefined;
  AnimalDetail: { id: string };
};

const ESPERA_BUSCA_MS = 300;

export const RebanhoScreen = () => {
  const { t } = useTranslation('rebanho');
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { propriedadeSelecionada } = usePropriedade();
  const propriedadeId = propriedadeSelecionada ?? '';
  const { scan } = useNfcScan();

  const [filtros, setFiltros] = useState<FiltrosRebanho>({});
  const [textoBusca, setTextoBusca] = useState('');
  const [busca, setBusca] = useState('');
  const [showFiltro, setShowFiltro] = useState(false);
  const [novoAberto, setNovoAberto] = useState(false);
  const [atualizando, setAtualizando] = useState(false);

  const { itens, total, retornos, carregandoMais, fim, carregou, carregarMais, recarregar } =
    useListaRebanho(propriedadeId, filtros, busca);
  const listaRef = useRef<FlatList<Animal>>(null);

  // Espera 300 ms depois da digitação.
  useEffect(() => {
    const id = setTimeout(() => setBusca(textoBusca.trim()), ESPERA_BUSCA_MS);
    return () => clearTimeout(id);
  }, [textoBusca]);

  useEffect(() => {
    listaRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [filtros, busca]);

  // Ao voltar para a aba: lista e contagem de retornos.
  const recarregarRef = useRef(recarregar);
  recarregarRef.current = recarregar;
  useFocusEffect(
    useCallback(() => {
      recarregarRef.current();
    }, [propriedadeId]),
  );

  const puxarParaAtualizar = async () => {
    setAtualizando(true);
    try {
      await recarregar();
    } finally {
      setAtualizando(false);
    }
  };

  const abrirAnimal = (id: string) => navigation.navigate('AnimalDetail', { id });

  // TODO(tarefas 10 e 11): ligar a Lida ('Lida' com { tipo }) e 'Retornos'. As rotas ainda não existem.
  const semTela = () => undefined;

  const lerTag = async () => {
    const tag = await scan();
    if (!tag) {
      ToastAndroid.show(t('v2.leitorIndisponivel'), ToastAndroid.LONG);
      return;
    }
    const achados = await buscarPorTag(propriedadeId, tag);
    if (achados.length === 0) ToastAndroid.show(t('v2.naoAchei'), ToastAndroid.LONG);
    else if (achados.length === 1) abrirAnimal(achados[0].id);
    else setTextoBusca(tag);
  };

  if (!carregou) {
    return (
      <View style={styles.carregandoTela}>
        <BuffaloLoader />
      </View>
    );
  }

  const rodape = carregandoMais ? (
    <ActivityIndicator style={styles.carregando} size="small" color={colors.text.muted} />
  ) : fim && itens.length > 0 ? (
    <Text style={styles.fimLista}>{t('v2.fimDaLista')}</Text>
  ) : null;

  const cabecalho = (
    <View>
      <BotoesManejo retornos={retornos} onPesagem={semTela} onSanitario={semTela} onRetornos={semTela} />
      <View style={styles.espaco} />
      <CampoBuscaTag valor={textoBusca} onMudar={setTextoBusca} onLer={lerTag} />
      <Text style={styles.secao}>
        {t('v2.titulo')} · {t('v2.total', { n: total })}
      </Text>
    </View>
  );

  return (
    <View style={styles.tela}>
      {/* Faixa da hora e das notificações num amarelo mais claro que o topo. */}
      <View style={{ height: insets.top, backgroundColor: colors.brand.statusBar }} />
      <View style={styles.topo}>
        <Text style={styles.titulo}>{t('v2.titulo')}</Text>
        <TouchableOpacity
          style={styles.botaoTopo}
          onPress={() => setShowFiltro(true)}
          accessibilityRole="button"
          accessibilityLabel={t('v2.filtros')}
        >
          <IconFiltro width={22} height={22} fill={colors.text.accent} />
        </TouchableOpacity>
      </View>

      <FlatList
        ref={listaRef}
        style={styles.lista}
        contentContainerStyle={styles.listaConteudo}
        data={itens}
        keyExtractor={(a) => a.id}
        renderItem={({ item }) => <LinhaAnimal animal={item} onPress={() => abrirAnimal(item.id)} />}
        ListHeaderComponent={cabecalho}
        ListEmptyComponent={<Text style={styles.vazio}>{t('empty')}</Text>}
        ListFooterComponent={rodape}
        onEndReached={carregarMais}
        onEndReachedThreshold={0.5}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={atualizando} onRefresh={puxarParaAtualizar} colors={[colors.brand.dark]} />
        }
        initialNumToRender={12}
        windowSize={7}
      />

      <BotaoMais
        itens={[
          { chave: 'novo', texto: t('v2.novoAnimal'), icone: <IconeMais tamanho={28} cor={colors.text.accent} /> },
          { chave: 'nfc', texto: t('v2.lerTagNfc'), icone: <IconeNfc tamanho={28} cor={colors.text.accent} /> },
        ]}
        onEscolher={(c) => (c === 'novo' ? setNovoAberto(true) : lerTag())}
      />

      {novoAberto && (
        <CadastrarBufaloForm onClose={() => setNovoAberto(false)} onSuccess={() => recarregar()} />
      )}

      {showFiltro && (
        <FiltroRebanho
          filtros={filtros as any}
          onFiltrar={(f) => setFiltros({ ...f, brinco: undefined })}
          onClose={() => setShowFiltro(false)}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.bg.screen },
  carregandoTela: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topo: {
    backgroundColor: colors.brand.primary,
    paddingHorizontal: 16,
    paddingVertical: 6,
    elevation: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 58,
  },
  titulo: { fontSize: 26, fontWeight: '900', color: colors.text.accent },
  botaoTopo: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  lista: { flex: 1 },
  listaConteudo: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 110 },
  espaco: { height: 8 },
  secao: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 14,
    marginBottom: 2,
  },
  carregando: { marginVertical: 16 },
  fimLista: { textAlign: 'center', fontSize: 14, color: colors.text.muted, marginVertical: 18 },
  vazio: { textAlign: 'center', fontSize: 15, color: colors.text.muted, marginTop: 30 },
});
