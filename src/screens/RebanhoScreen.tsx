import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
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
import { animalDoChip, type FiltrosRebanho, type LinhaAnimal as Animal } from '../services/rebanhoService';
import { IconeMais, IconeNfc } from '../icons/linha';
import IconFiltro from '../icons/filter';
import FiltroRebanho from '../components/SearchBar';
import { FolhaNovoAnimal } from '../components/rebanho/FolhaNovoAnimal';
import { FolhaLeitura, type ResultadoLeitura } from '../components/rebanho/FolhaLeitura';
import BuffaloLoader from '../components/BufaloLoader';
import { BotaoMais } from '../components/lactacao/BotaoMais';
import { BotoesManejo } from '../components/rebanho/BotoesManejo';
import { CampoBuscaTag } from '../components/rebanho/CampoBuscaTag';
import { LinhaAnimal } from '../components/rebanho/LinhaAnimal';
import { FolhaNovaLida, type ConfigSemSelecao } from '../components/rebanho/FolhaNovaLida';
import { FolhaEmQuem } from '../components/rebanho/FolhaEmQuem';
import { tituloLida } from '../components/rebanho/textosLida';
import { useGrupos } from '../hooks/useGrupos';
import { faltam, iniciarLida, lidaAberta, type EstadoLida, type TipoLida } from '../services/lidaService';

type RootStackParamList = {
  MainTab: undefined;
  AnimalDetail: { id: string };
  Lida: { tipo: TipoLida } | undefined;
  Retornos: undefined;
};

const ESPERA_BUSCA_MS = 300;

export const RebanhoScreen = () => {
  const { t } = useTranslation('rebanho');
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { propriedadeSelecionada } = usePropriedade();
  const propriedadeId = propriedadeSelecionada ?? '';
  const { preparar } = useNfcScan();
  const [lendo, setLendo] = useState(false);

  const [filtros, setFiltros] = useState<FiltrosRebanho>({});
  const [textoBusca, setTextoBusca] = useState('');
  const [busca, setBusca] = useState('');
  const [showFiltro, setShowFiltro] = useState(false);
  const [novoAberto, setNovoAberto] = useState(false);
  const [atualizando, setAtualizando] = useState(false);
  const [lidaEmCurso, setLidaEmCurso] = useState<EstadoLida | null>(null);
  const [novaLida, setNovaLida] = useState<TipoLida | null>(null);
  const [emQuem, setEmQuem] = useState<ConfigSemSelecao | null>(null);
  const { grupos } = useGrupos(propriedadeId || null);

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
      if (propriedadeId) {
        lidaAberta(propriedadeId)
          .then(setLidaEmCurso)
          .catch(err => console.error('RebanhoScreen: lida aberta', err));
      }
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

  // PESAGEM/SANITÁRIO: com lida aberta, continua; senão monta uma nova (o que fazer → em quem).
  const comecarLida = (tipo: TipoLida) => {
    if (lidaEmCurso) navigation.navigate('Lida', undefined);
    else setNovaLida(tipo);
  };

  const iniciar = async (config: ConfigSemSelecao, selecao: EstadoLida['config']['selecao']) => {
    try {
      await iniciarLida(propriedadeId, { ...config, selecao }, new Date());
    } catch (err) {
      if (!(err instanceof Error && err.message === 'lida_aberta')) throw err;
      ToastAndroid.show(t('v2.lida.jaAberta'), ToastAndroid.LONG);
    }
    setEmQuem(null);
    navigation.navigate('Lida', { tipo: config.tipo });
  };

  const nomesLotes = Object.fromEntries(grupos.map(g => [g.id, g.nome]));

  const lerTag = async () => {
    if (await preparar()) setLendo(true);
  };

  const usarChip = async (chip: string): Promise<ResultadoLeitura> => {
    const animal = await animalDoChip(propriedadeId, chip);
    if (!animal) return { erro: t('v2.leitura.chipSemAnimal') };
    return { texto: animal.nome || animal.brinco, seguir: () => abrirAnimal(animal.id) };
  };

  // A seta "voltar" do Android fecha a folha aberta em vez de sair da aba.
  const folhaAberta = novoAberto || !!novaLida || !!emQuem || showFiltro;
  useEffect(() => {
    if (!folhaAberta) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setNovoAberto(false);
      setNovaLida(null);
      setEmQuem(null);
      setShowFiltro(false);
      return true;
    });
    return () => sub.remove();
  }, [folhaAberta]);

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
      <BotoesManejo
        retornos={retornos}
        onPesagem={() => comecarLida('pesagem')}
        onSanitario={() => comecarLida('sanitario')}
        onRetornos={() => navigation.navigate('Retornos')}
      />
      {lidaEmCurso && (
        <TouchableOpacity style={styles.continuar} onPress={() => navigation.navigate('Lida', undefined)} accessibilityRole="button">
          <Text style={styles.continuarTitulo}>{t('v2.continuarLida')} ›</Text>
          <Text style={styles.continuarSub} numberOfLines={1}>
            {tituloLida(t, lidaEmCurso.config, nomesLotes)}
            {lidaEmCurso.config.selecao.modo === 'lista'
              ? ` · ${t('v2.faltam', { n: faltam(lidaEmCurso).length, total: lidaEmCurso.ids.length })}`
              : ''}
          </Text>
        </TouchableOpacity>
      )}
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

      {novoAberto && !!propriedadeId && (
        <FolhaNovoAnimal
          propriedadeId={propriedadeId}
          onFechar={() => setNovoAberto(false)}
          onSalvo={brinco => {
            setNovoAberto(false);
            ToastAndroid.show(t('v2.novo.salvo', { tag: brinco }), ToastAndroid.SHORT);
            recarregar();
          }}
        />
      )}

      {lendo && (
        <FolhaLeitura titulo={t('v2.leitura.titulo.busca')} aoLer={usarChip} onFechar={() => setLendo(false)} />
      )}

      {novaLida && (
        <FolhaNovaLida
          tipo={novaLida}
          propriedadeId={propriedadeId}
          onContinuar={c => { setNovaLida(null); setEmQuem(c); }}
          onFechar={() => setNovaLida(null)}
        />
      )}

      {emQuem && (
        <FolhaEmQuem
          titulo={t('v2.lida.emQuem', {
            oque: emQuem.sanitario?.remedio ?? t(emQuem.tipo === 'sanitario' ? 'v2.lida.medicar' : 'v2.lida.pesar'),
          })}
          propriedadeId={propriedadeId}
          onComecar={selecao => iniciar(emQuem, selecao)}
          onFechar={() => setEmQuem(null)}
        />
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
  continuar: {
    minHeight: 56,
    justifyContent: 'center',
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.situacao.feita,
    backgroundColor: colors.white,
  },
  continuarTitulo: { fontSize: 16, fontWeight: '800', color: colors.text.accent },
  continuarSub: { fontSize: 14, color: colors.text.muted, marginTop: 2 },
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
