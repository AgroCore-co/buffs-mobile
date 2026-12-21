import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Keyboard,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { colors } from '../styles/colors';
import { IconeBusca, IconeCaminhao, IconeTanque, IconeX } from '../icons/linha';
import { usePropriedade } from '../context/PropriedadeContext';
import { useSyncStatus } from '../context/SyncContext';
import { useListaOrdenha } from '../hooks/useListaOrdenha';
import {
  listarFeitasAgora,
  type FiltroOrdenha,
  type LinhaOrdenha,
} from '../services/ordenhaListaService';
import {
  apagarOrdenha,
  encerrarLactacao,
  getIndustriasPorPropriedade,
  getUltimoTanque,
  type Industria,
} from '../services/lactacaoService';
import { getColetasDoDia } from '../services/coletaService';
import { getEstadoEnvio, tentarDeNovo, type EstadoEnvio } from '../services/pendingOperationsService';
import { diaLocal, turnoAtual } from '../utils/lactacaoRegras';
import { formatarLitros } from '../utils/numero';

import { BarraDesfazer } from '../components/lactacao/BarraDesfazer';
import { BotaoMais } from '../components/lactacao/BotaoMais';
import { ChipsFiltro } from '../components/lactacao/ChipsFiltro';
import { EtiquetaBrinco } from '../components/lactacao/EtiquetaBrinco';
import { FolhaAnotarOrdenha } from '../components/lactacao/FolhaAnotarOrdenha';
import { FolhaColeta } from '../components/lactacao/FolhaColeta';
import { FolhaConfirmar } from '../components/lactacao/FolhaConfirmar';
import { FolhaOrdenhaFeita } from '../components/lactacao/FolhaOrdenhaFeita';
import { FolhaSeca } from '../components/lactacao/FolhaSeca';
import { FolhaTanque } from '../components/lactacao/FolhaTanque';
import { LinhaBufala } from '../components/lactacao/LinhaBufala';
import { ResumoOrdenha } from '../components/lactacao/ResumoOrdenha';
import { quandoRegistro } from '../components/lactacao/textos';

type Folha =
  | { tipo: 'anotar'; linha: LinhaOrdenha }
  | { tipo: 'feita'; linha: LinhaOrdenha }
  | { tipo: 'seca'; linha: LinhaOrdenha }
  | { tipo: 'secar'; linha: LinhaOrdenha }
  | { tipo: 'tanque' }
  | { tipo: 'coleta' };

type Tanque = { id: string; quantidade: number; dtRegistro: string };
type Coleta = { id: string; nomeIndustria: string; quantidade: number };

const ESPERA_BUSCA_MS = 300;
// Depois que o teclado fecha, a barra de abas volta com animação; a barra "Desfazer"
// só aparece quando ela já está no lugar, para não ficar coberta.
const ESPERA_ABAS_MS = 300;
const LIMITE_TECLADO_MS = 1500;

/** Roda `fn` quando o teclado estiver fechado e a barra de abas de volta. Devolve o cancelamento. */
function depoisDoTeclado(fn: () => void): () => void {
  if (!Keyboard.isVisible()) {
    fn();
    return () => undefined;
  }
  let feito = false;
  let espera: ReturnType<typeof setTimeout> | undefined;
  const rodar = () => {
    if (feito) return;
    feito = true;
    sub.remove();
    clearTimeout(limite);
    espera = setTimeout(fn, ESPERA_ABAS_MS);
  };
  const sub = Keyboard.addListener('keyboardDidHide', rodar);
  const limite = setTimeout(rodar, LIMITE_TECLADO_MS);
  return () => {
    feito = true;
    sub.remove();
    clearTimeout(limite);
    clearTimeout(espera);
  };
}

export const LactacaoScreen = () => {
  const { t } = useTranslation('lactacao');
  const insets = useSafeAreaInsets();
  const { propriedadeSelecionada } = usePropriedade();
  const propriedadeId = propriedadeSelecionada ?? '';
  const { sync, isSyncing } = useSyncStatus();

  const [filtro, setFiltro] = useState<FiltroOrdenha>('falta');
  const [buscando, setBuscando] = useState(false);
  const [textoBusca, setTextoBusca] = useState('');
  const [busca, setBusca] = useState('');

  const lista = useListaOrdenha(propriedadeId, filtro, busca);
  const { itens, contagens, estados, carregandoMais, fim, carregou, carregarMais, recarregar } = lista;

  const [feitasAgora, setFeitasAgora] = useState<LinhaOrdenha[]>([]);
  const [tanque, setTanque] = useState<Tanque | null>(null);
  const [coletas, setColetas] = useState<Coleta[]>([]);
  const [estadosExtra, setEstadosExtra] = useState<Record<string, EstadoEnvio>>({});
  const [industrias, setIndustrias] = useState<Industria[]>([]);
  const [agora, setAgora] = useState(() => new Date());

  const [folha, setFolha] = useState<Folha | null>(null);
  const [erroSecar, setErroSecar] = useState<string | null>(null);
  const [barra, setBarra] = useState<{ id: string; texto: string } | null>(null);
  const [atualizando, setAtualizando] = useState(false);

  // apagarOrdenha abre uma transação: duas chamadas juntas quebram. Desfazer e Apagar
  // nunca rodam ao mesmo tempo: abrir uma folha tira a barra, e nada abre enquanto desfaz.
  const desfazendo = useRef(false);
  const listaRef = useRef<FlatList<LinhaOrdenha>>(null);
  // Cancela a barra "Desfazer" que ainda espera o teclado fechar.
  const cancelarBarra = useRef<() => void>(() => undefined);
  useEffect(() => () => cancelarBarra.current(), []);

  // Espera 300 ms depois da digitação.
  useEffect(() => {
    const id = setTimeout(() => setBusca(textoBusca.trim()), ESPERA_BUSCA_MS);
    return () => clearTimeout(id);
  }, [textoBusca]);

  useEffect(() => {
    listaRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [filtro, busca]);

  /** Tanque, coletas do dia, feitas agora e os risquinhos deles. */
  const carregarExtras = useCallback(async () => {
    if (!propriedadeId) return;
    const momento = new Date();
    setAgora(momento);
    try {
      const [ultimo, doDia, feitas] = await Promise.all([
        getUltimoTanque(propriedadeId),
        getColetasDoDia(propriedadeId, diaLocal(momento)),
        listarFeitasAgora(propriedadeId, momento),
      ]);
      const ids = [
        ...(ultimo ? [ultimo.id] : []),
        ...doDia.map((c) => c.id),
        ...feitas.map((l) => l.ordenhaDoTurno?.id).filter((id): id is string => !!id),
      ];
      const est = await getEstadoEnvio(ids);
      setTanque(ultimo ? { id: ultimo.id, quantidade: Number(ultimo.quantidade), dtRegistro: ultimo.dtRegistro } : null);
      setColetas(doDia.map((c) => ({ id: c.id, nomeIndustria: c.nomeIndustria, quantidade: Number(c.quantidade) })));
      setFeitasAgora(feitas);
      setEstadosExtra(est);
    } catch (e) {
      console.warn('[Lactacao] extras', e);
    }
  }, [propriedadeId]);

  const recarregarTudo = useCallback(async () => {
    await Promise.all([recarregar(), carregarExtras()]);
  }, [recarregar, carregarExtras]);

  // Ao entrar na aba: lista, tanque, coletas e laticínios.
  const recarregarRef = useRef(recarregarTudo);
  recarregarRef.current = recarregarTudo;
  useFocusEffect(
    useCallback(() => {
      if (!propriedadeId) return;
      recarregarRef.current();
      getIndustriasPorPropriedade(propriedadeId)
        .then((r) => setIndustrias(Array.isArray(r) ? r : []))
        .catch(() => setIndustrias([]));
    }, [propriedadeId]),
  );

  // Quando a sincronização termina, os risquinhos mudam.
  const sincronizava = useRef(isSyncing);
  useEffect(() => {
    if (sincronizava.current && !isSyncing) recarregarRef.current();
    sincronizava.current = isSyncing;
  }, [isSyncing]);

  const puxarParaAtualizar = async () => {
    setAtualizando(true);
    try {
      await recarregarTudo();
    } finally {
      setAtualizando(false);
    }
  };

  const abrir = (f: Folha) => {
    if (desfazendo.current) return;
    cancelarBarra.current();
    setBarra(null);
    setErroSecar(null);
    setFolha(f);
  };

  const abrirLinha = (linha: LinhaOrdenha) => {
    if (linha.situacao === 'seca') abrir({ tipo: 'seca', linha });
    else if (linha.situacao === 'feita' && linha.ordenhaDoTurno) abrir({ tipo: 'feita', linha });
    else abrir({ tipo: 'anotar', linha });
  };

  const fechar = useCallback(() => setFolha(null), []);

  // A seta "voltar" do Android fecha a folha aberta em vez de trocar de aba.
  useEffect(() => {
    if (!folha) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setFolha(null);
      return true;
    });
    return () => sub.remove();
  }, [folha]);

  const aoSalvarOrdenha = (linha: LinhaOrdenha) => (id: string, litros: number) => {
    setFolha(null);
    const texto = t('v2.salvos', { nome: linha.nome?.trim() || linha.brinco, litros: formatarLitros(litros) });
    cancelarBarra.current();
    cancelarBarra.current = depoisDoTeclado(() => setBarra({ id, texto }));
    recarregarTudo();
  };

  const desfazer = async () => {
    if (!barra || desfazendo.current) return;
    desfazendo.current = true;
    const { id } = barra;
    setBarra(null);
    try {
      await apagarOrdenha(id);
    } catch (e) {
      console.warn('[Lactacao] desfazer', e);
      Alert.alert('', t('v2.desfazerErro'));
    } finally {
      desfazendo.current = false;
    }
    recarregarTudo();
  };

  const tentarEnviar = async (recordId: string) => {
    try {
      await tentarDeNovo(recordId);
    } catch (e) {
      console.warn('[Lactacao] tentar de novo', e);
    }
    await recarregarTudo();
    sync();
  };

  const secar = async (linha: LinhaOrdenha) => {
    setErroSecar(null);
    try {
      await encerrarLactacao(linha.idCiclo);
      setFolha(null);
      recarregarTudo();
    } catch (e) {
      console.warn('[Lactacao] secar', e);
      setErroSecar(t('v2.secar.erro'));
    }
  };

  const fecharBusca = () => {
    setBuscando(false);
    setTextoBusca('');
    setBusca('');
  };

  // ---- o que aparece na lista ----
  const turno = turnoAtual(agora);
  const naFalta = filtro === 'falta' && !busca;
  const temFeitas = contagens.feitas > 0;
  const todasFeitas = naFalta && carregou && contagens.falta === 0 && contagens.emLactacao > 0;
  const proxima = naFalta && temFeitas && itens.length > 0 ? itens[0] : null;
  const dados = todasFeitas ? [] : proxima ? itens.slice(1) : itens;
  const mostrarFeitasAgora = naFalta && temFeitas && feitasAgora.length > 0;

  const cabecalho = (
    <View>
      <ResumoOrdenha
        turno={turno}
        feitas={contagens.feitas}
        emLactacao={contagens.emLactacao}
        tanque={
          tanque
            ? {
                id: tanque.id,
                quantidade: tanque.quantidade,
                quando: quandoRegistro(tanque.dtRegistro, agora, t),
                estado: estadosExtra[tanque.id] ?? 'enviado',
              }
            : null
        }
        coletasHoje={coletas.map((c) => ({
          id: c.id,
          nomeIndustria: c.nomeIndustria || t('v2.laticinioSemNome'),
          quantidade: c.quantidade,
          estado: estadosExtra[c.id] ?? 'enviado',
        }))}
        onTanque={() => abrir({ tipo: 'tanque' })}
        onTentarDeNovo={tentarEnviar}
      />
      <ChipsFiltro ativo={filtro} contagens={contagens} onMudar={setFiltro} />
      {proxima && (
        <TouchableOpacity
          style={styles.proxima}
          onPress={() => abrirLinha(proxima)}
          activeOpacity={0.7}
          accessibilityRole="button"
        >
          <EtiquetaBrinco
            brinco={proxima.brinco}
            situacao={proxima.situacao === 'atencao' ? 'atencao' : 'falta'}
            tamanho="proxima"
          />
          <View style={styles.proximaMeio}>
            <Text style={styles.proximaNome} numberOfLines={1}>
              {t('v2.lista.proxima', { nome: proxima.nome?.trim() || proxima.brinco })}
            </Text>
            <Text style={styles.proximaSub}>{t('v2.lista.toqueAnotar')}</Text>
          </View>
          <Text style={styles.proximaSeta}>›</Text>
        </TouchableOpacity>
      )}
      {todasFeitas && (
        <Text style={styles.todas}>{t(turno === 'M' ? 'v2.lista.todasManha' : 'v2.lista.todasTarde')}</Text>
      )}
    </View>
  );

  const secaoFeitasAgora = (
    <View>
      <Text style={styles.secao}>{t('v2.lista.feitasAgora')}</Text>
      {feitasAgora.map((l) => (
        <LinhaBufala
          key={l.idCiclo}
          linha={l}
          estadoEnvio={l.ordenhaDoTurno ? estadosExtra[l.ordenhaDoTurno.id] ?? 'enviado' : undefined}
          onPress={() => abrirLinha(l)}
          onTentarDeNovo={l.ordenhaDoTurno ? () => tentarEnviar(l.ordenhaDoTurno!.id) : undefined}
        />
      ))}
      <TouchableOpacity style={styles.verTodas} onPress={() => setFiltro('feitas')} accessibilityRole="button">
        <Text style={styles.verTodasTxt}>{t('v2.lista.verTodasFeitas')} ›</Text>
      </TouchableOpacity>
    </View>
  );

  let rodape: React.ReactNode = null;
  if (carregandoMais) {
    rodape = <ActivityIndicator style={styles.carregando} size="small" color={colors.text.muted} />;
  } else if (todasFeitas || (fim && mostrarFeitasAgora)) {
    rodape = mostrarFeitasAgora ? secaoFeitasAgora : null;
  } else if (fim && itens.length > 0) {
    rodape = <Text style={styles.fimLista}>{t('v2.lista.fim')}</Text>;
  }

  const vazio =
    !carregou || todasFeitas || proxima ? null : (
      <Text style={styles.vazio}>{busca ? t('v2.lista.buscaVazia') : t('v2.lista.vazia')}</Text>
    );

  return (
    <View style={styles.tela}>
      {/* Faixa da hora e das notificações num amarelo mais claro que o topo. */}
      <View style={{ height: insets.top, backgroundColor: colors.brand.statusBar }} />
      <View style={styles.topo}>
        {buscando ? (
          <View style={styles.buscaLinha}>
            <IconeBusca tamanho={20} cor={colors.text.muted} />
            <TextInput
              style={styles.buscaCampo}
              value={textoBusca}
              onChangeText={setTextoBusca}
              placeholder={t('v2.busca.placeholder')}
              placeholderTextColor={colors.text.placeholder}
              autoFocus
              autoCorrect={false}
              returnKeyType="search"
            />
            <TouchableOpacity
              style={styles.botaoTopo}
              onPress={fecharBusca}
              accessibilityRole="button"
              accessibilityLabel={t('v2.busca.fechar')}
            >
              <IconeX tamanho={22} cor={colors.text.accent} />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.tituloLinha}>
            <Text style={styles.titulo}>{t('v2.titulo')}</Text>
            <TouchableOpacity
              style={styles.botaoTopo}
              onPress={() => setBuscando(true)}
              accessibilityRole="button"
              accessibilityLabel={t('v2.busca.abrir')}
            >
              <IconeBusca tamanho={26} cor={colors.text.accent} />
            </TouchableOpacity>
          </View>
        )}
      </View>

      <FlatList
        ref={listaRef}
        style={styles.lista}
        contentContainerStyle={styles.listaConteudo}
        data={dados}
        keyExtractor={(l) => l.idCiclo}
        renderItem={({ item }) => (
          <LinhaBufala
            linha={item}
            estadoEnvio={item.ordenhaDoTurno ? estados[item.ordenhaDoTurno.id] ?? 'enviado' : undefined}
            onPress={() => abrirLinha(item)}
            onTentarDeNovo={item.ordenhaDoTurno ? () => tentarEnviar(item.ordenhaDoTurno!.id) : undefined}
          />
        )}
        ListHeaderComponent={cabecalho}
        ListEmptyComponent={vazio}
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

      {!barra && !folha && (
        <BotaoMais
          itens={[
            { chave: 'tanque', texto: t('v2.maisItens.tanque'), icone: <IconeTanque tamanho={28} cor={colors.text.accent} /> },
            { chave: 'coleta', texto: t('v2.maisItens.coleta'), icone: <IconeCaminhao tamanho={28} cor={colors.text.accent} /> },
          ]}
          onEscolher={(c) => abrir(c === 'tanque' ? { tipo: 'tanque' } : { tipo: 'coleta' })}
        />
      )}

      {barra && (
        <BarraDesfazer chave={barra.id} texto={barra.texto} onDesfazer={desfazer} onSumir={() => setBarra(null)} />
      )}

      {folha?.tipo === 'anotar' && (
        <FolhaAnotarOrdenha
          key={`anotar-${folha.linha.idCiclo}`}
          linha={folha.linha}
          propriedadeId={propriedadeId}
          onSalvo={aoSalvarOrdenha(folha.linha)}
          onSecar={() => setFolha({ tipo: 'secar', linha: folha.linha })}
          onFechar={fechar}
        />
      )}
      {folha?.tipo === 'secar' && (
        <FolhaConfirmar
          key={`secar-${folha.linha.idCiclo}`}
          brinco={folha.linha.brinco}
          titulo={t('v2.secar.titulo', { nome: folha.linha.nome?.trim() || folha.linha.brinco })}
          subtitulo={
            folha.linha.diasLactacao != null ? t('v2.secar.dias', { count: folha.linha.diasLactacao }) : undefined
          }
          texto={t('v2.secar.texto')}
          confirmar={t('v2.secar.sim')}
          onConfirmar={() => secar(folha.linha)}
          onVoltar={() => { setErroSecar(null); setFolha({ tipo: 'anotar', linha: folha.linha }); }}
          erro={erroSecar}
        />
      )}
      {folha?.tipo === 'feita' && (
        <FolhaOrdenhaFeita
          key={`feita-${folha.linha.idCiclo}`}
          linha={folha.linha}
          estadoEnvio={
            (folha.linha.ordenhaDoTurno &&
              (estados[folha.linha.ordenhaDoTurno.id] ?? estadosExtra[folha.linha.ordenhaDoTurno.id])) ||
            'enviado'
          }
          onApagada={() => { setFolha(null); recarregarTudo(); }}
          onFechar={fechar}
        />
      )}
      {folha?.tipo === 'seca' && (
        <FolhaSeca key={`seca-${folha.linha.idCiclo}`} linha={folha.linha} onFechar={fechar} />
      )}
      {folha?.tipo === 'tanque' && (
        <FolhaTanque
          propriedadeId={propriedadeId}
          ultimo={tanque ? { quantidade: tanque.quantidade, quando: quandoRegistro(tanque.dtRegistro, new Date(), t) } : null}
          onSalvo={() => { setFolha(null); recarregarTudo(); }}
          onFechar={fechar}
        />
      )}
      {folha?.tipo === 'coleta' && (
        <FolhaColeta
          propriedadeId={propriedadeId}
          industrias={industrias}
          onSalvo={() => { setFolha(null); recarregarTudo(); }}
          onFechar={fechar}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.bg.screen },
  topo: {
    backgroundColor: colors.brand.primary,
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 6,
    elevation: 4,
  },
  tituloLinha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52 },
  titulo: { fontSize: 26, fontWeight: '900', color: colors.text.accent },
  botaoTopo: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  buscaLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    backgroundColor: colors.white,
    borderRadius: 14,
    paddingLeft: 12,
    marginVertical: 2,
  },
  buscaCampo: { flex: 1, fontSize: 17, color: colors.text.accent, paddingHorizontal: 8, minHeight: 48 },
  lista: { flex: 1 },
  listaConteudo: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 110 },
  proxima: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.situacao.feita,
    borderRadius: 16,
    padding: 8,
    marginBottom: 6,
  },
  proximaMeio: { flex: 1 },
  proximaNome: { fontSize: 17, fontWeight: '800', color: colors.text.accent },
  proximaSub: { fontSize: 13, color: colors.text.muted, marginTop: 2 },
  proximaSeta: { fontSize: 28, fontWeight: '700', color: colors.situacao.feita, paddingHorizontal: 6 },
  todas: {
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '800',
    color: colors.situacao.feita,
    marginVertical: 18,
  },
  secao: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 14,
    marginBottom: 2,
  },
  verTodas: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 },
  verTodasTxt: { fontSize: 15, fontWeight: '800', color: colors.text.link },
  carregando: { marginVertical: 16 },
  fimLista: { textAlign: 'center', fontSize: 14, color: colors.text.muted, marginVertical: 18 },
  vazio: { textAlign: 'center', fontSize: 15, color: colors.text.muted, marginTop: 30 },
});
