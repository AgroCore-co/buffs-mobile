import React, { useEffect, useRef, useState } from "react";
import { BackHandler, View, FlatList, RefreshControl, ScrollView, StyleSheet, Text, ToastAndroid, TouchableOpacity } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute, RouteProp, useNavigation } from "@react-navigation/native";
import { colors } from "../styles/colors";
import { Tabs } from "../components/Tabs";
import { ZootecnicoCard } from "../components/ZootecnicoCard";
import { SanitarioCard } from "../components/SanitarioCard";
import bufaloService from "../services/bufaloService";
import zootecnicoService from "../services/zootecnicoService";
import sanitarioService from "../services/sanitarioService";
import { MainLayout } from "../layouts/MainLayout";
import Button from "../components/Button";
import { FolhaRegistroPesagem } from "../components/rebanho/FolhaRegistroPesagem";
import { FolhaRegistroRemedio } from "../components/rebanho/FolhaRegistroRemedio";
import { AnimalEditBottomSheet } from "../components/AnimalEditBottomSheet";
import { usePropriedade } from "../context/PropriedadeContext";
import BuffaloLoader from "../components/BufaloLoader";
import ArrowLeftIcon from "../icons/arrowLeft";
import { useTranslation } from "react-i18next";
import { TopoFicha } from "../components/rebanho/TopoFicha";
import { SituacaoAnimal } from "../components/rebanho/SituacaoAnimal";
import { InformacoesAnimal } from "../components/rebanho/InformacoesAnimal";
import { FolhaPiquete } from "../components/rebanho/FolhaPiquete";
import { ondeEsta, type OndeEsta } from "../services/ondeEstaService";
import { FolhaTrocarLote } from "../components/rebanho/FolhaTrocarLote";
import { useGrupos } from "../hooks/useGrupos";
import { FolhaPesar } from "../components/rebanho/FolhaPesar";
import { FolhaMedicar } from "../components/rebanho/FolhaMedicar";
import { FolhaBaixa } from "../components/rebanho/FolhaBaixa";
import { BarraDesfazer } from "../components/lactacao/BarraDesfazer";
import { getAvisos, getFicha, listarRemedios, type Aviso, type Ficha, type Remedio } from "../services/rebanhoService";
import { desfazerBaixa, desfazerRegistro } from "../services/manejoService";

type RootStackParamList = {
  AnimalDetail: { id: string };
};

type NivelMaturidade = 'B' | 'N' | 'V' | 'T';

interface BufaloDetalhes {
    idBufalo: string;
    nome: string;
    brinco: string;
    sexo: 'F' | 'M';
    nivel_maturidade: NivelMaturidade;
    dt_nascimento: string;
    racaNome: string;
    id_raca: number;
    paiNome?: string;
    maeNome?: string;
    microchip?: string;
}

interface Grupo {
    id_grupo: string; 
    nome_grupo: string; 
    color: string;
}

type AnimalDetailRouteProp = RouteProp<RootStackParamList, "AnimalDetail">;

export const AnimalDetailScreen = () => {
  const route = useRoute<AnimalDetailRouteProp>();
  const { id } = route.params;
  const navigation = useNavigation<{ goBack: () => void }>();
  const { t } = useTranslation("animalDetail");
  const { t: tc } = useTranslation("common");
  const [tab, setTab] = useState<"zootec" | "sanit">("zootec");
  const [detalhes, setDetalhes] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const { propriedadeSelecionada } = usePropriedade();
  const insets = useSafeAreaInsets();
  const { t: tr } = useTranslation("rebanho");

  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [remedios, setRemedios] = useState<Remedio[]>([]);
  const [folha, setFolha] = useState<"pesar" | "medicar" | "baixa" | "lote" | "piquete" | null>(null);
  const [onde, setOnde] = useState<OndeEsta | null>(null);
  const { grupos } = useGrupos(propriedadeSelecionada ?? null);
  const [historicoAberto, setHistoricoAberto] = useState(false);
  const [selectedZootec, setSelectedZootec] = useState<any>(null);
  const [selectedSanit, setSelectedSanit] = useState<any>(null);
  const [barra, setBarra] = useState<{ chave: string; texto: string; entidade: "pesagens" | "eventos_sanitarios" | "baixa"; idRegistro: string } | null>(null);

  const carregarFicha = async () => {
    try {
      const agora = new Date();
      const f = await getFicha(id, agora);
      setFicha(f);
      setAvisos(await getAvisos(id, agora));
      if (propriedadeSelecionada) setRemedios(await listarRemedios(propriedadeSelecionada));
    } catch (err) {
      console.error("Erro ao carregar a ficha:", err);
    }
  };

  // Depois de salvar numa folha: atualiza a ficha e as listas do histórico, e oferece desfazer.
  const aoSalvar = (entidade: "pesagens" | "eventos_sanitarios", idRegistro: string, texto: string) => {
    setFolha(null);
    setBarra({ chave: `${entidade}-${idRegistro}`, texto, entidade, idRegistro });
    carregarFicha();
    fetchData();
  };

  const desfazerUltimo = async () => {
    if (!barra) return;
    const b = barra;
    setBarra(null);
    try {
      if (b.entidade === "baixa") await desfazerBaixa(b.idRegistro);
      else await desfazerRegistro(b.entidade, b.idRegistro);
    } catch (err) {
      console.error("Erro ao desfazer:", err);
      ToastAndroid.show(tr("v2.ficha.erroDesfazer"), ToastAndroid.LONG);
    }
    carregarFicha();
    fetchData();
  };

  const reativar = async () => {
    try {
      await desfazerBaixa(id);
      ToastAndroid.show(tr("v2.ficha.reativado"), ToastAndroid.SHORT);
    } catch {
      ToastAndroid.show(tr("v2.ficha.erroReativar"), ToastAndroid.SHORT);
    }
    carregarFicha();
    fetchData();
  };

  const darBaixa = () => setFolha("baixa");

  // Baixa confirmada na folha: atualiza a ficha e oferece desfazer (reativa).
  const aoDarBaixa = () => {
    setFolha(null);
    setBarra({
      chave: `baixa-${id}-${Date.now()}`,
      texto: tr("v2.baixa.feita", { em: ficha?.animal.nome ?? ficha?.animal.brinco ?? "" }),
      entidade: "baixa",
      idRegistro: id,
    });
    carregarFicha();
    fetchData();
  };
  
  // Em qual piquete o lote do animal está. Vem depois da ficha: pode depender da internet.
  const voltarAoMapa = useRef(false);
  const idGrupoAnimal: string | null = detalhes?.idGrupo ?? null;
  useEffect(() => {
    let vale = true;
    setOnde(null);
    if (idGrupoAnimal) {
      ondeEsta(idGrupoAnimal)
        .then((o) => {
          if (!vale) return;
          setOnde(o);
          // mudou de grupo a partir do mapa: mostra onde ela está agora
          if (voltarAoMapa.current && o.piquetes.length > 0) setFolha((f) => f ?? "piquete");
          voltarAoMapa.current = false;
        })
        .catch((err) => console.error("Erro ao buscar o piquete:", err));
    }
    return () => { vale = false; };
  }, [idGrupoAnimal]);

  // A seta "voltar" do Android fecha a folha aberta em vez de sair da ficha.
  useEffect(() => {
    if (!folha && !selectedZootec && !selectedSanit) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      voltarAoMapa.current = false;
      setFolha(null);
      setSelectedZootec(null);
      setSelectedSanit(null);
      return true;
    });
    return () => sub.remove();
  }, [folha, selectedZootec, selectedSanit]);

  const PAGE_SIZE = 10;
  const [pageZootec, setPageZootec] = useState(1);
  const [totalPagesZootec, setTotalPagesZootec] = useState(1);
  const [pageSanit, setPageSanit] = useState(1); 
  const [totalPagesSanit, setTotalPagesSanit] = useState(1); 

  const [isEditingInfo, setIsEditingInfo] = useState(false);

  const fetchData = async (
    pageZootecToLoad = pageZootec,
    pageSanitToLoad = pageSanit
  ) => {
    setLoading(true);
    try {
      const base = await bufaloService.getBufaloDetalhes(id);
      
      const zootResp = await zootecnicoService.getHistorico(id, pageZootecToLoad, PAGE_SIZE);
      setTotalPagesZootec(zootResp.meta?.totalPages ?? 1);
      
      const sanitResp = await sanitarioService.getHistorico(id, pageSanitToLoad, PAGE_SIZE);
      setTotalPagesSanit(sanitResp.meta?.totalPages ?? 1);

      setDetalhes({
        ...base,
        dadosZootecnicos: zootResp.data || [],
        dadosSanitarios: sanitResp.data || [],
      });

    } catch (err: any) {
      console.error("Erro ao buscar dados do búfalo:", err);
      if (err?.message?.includes('não encontrado')) {
        setNotFound(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const changePageZootec = (newPage: number) => {
    setPageZootec(newPage);
    fetchData(newPage, pageSanit);
  }
  
  const changePageSanit = (newPage: number) => {
    setPageSanit(newPage);
    fetchData(pageZootec, newPage); 
  }

  const onRefresh = async () => {
    setRefreshing(true);
    setPageZootec(1);
    setPageSanit(1);
    await Promise.all([fetchData(1, 1), carregarFicha()]);
    setRefreshing(false);
  };

  useEffect(() => {
    fetchData();
    carregarFicha();
  }, [id, propriedadeSelecionada]);



  // Registro do histórico corrigido ou apagado: fecha a folha e atualiza a ficha e as listas.
  const aoMudarRegistro = (aviso: string) => {
    setSelectedZootec(null);
    setSelectedSanit(null);
    ToastAndroid.show(aviso, ToastAndroid.SHORT);
    carregarFicha();
    fetchData();
  };

  const handleSaveInfo = async (id_bufalo: string, dadosAtualizados: any) => {
    try {
      await bufaloService.updateBufalo(id_bufalo, dadosAtualizados); 
      setIsEditingInfo(false); // Fecha o BottomSheet usando o estado da tela
      await Promise.all([fetchData(), carregarFicha()]);
    } catch (error) {
      console.error("Erro ao salvar informações do animal AQUI:", error);
    }
  };

  const PaginationComponent = ({ 
    paginaAtual, 
    totalPaginas, 
    onPageChange,
    isLoading
  }: {
    paginaAtual: number,
    totalPaginas: number,
    onPageChange: (page: number) => void,
    isLoading: boolean
  }) => (
    <View style={styles.pagination}>
      <Button
          title={tc("pagination.previous")}
          onPress={() => onPageChange(paginaAtual - 1)}
          disabled={paginaAtual === 1 || isLoading}
        />
        <Text style={styles.pageInfo}>{tc("pagination.pageOf", { current: paginaAtual, total: totalPaginas })}</Text>
        <Button
          title={tc("pagination.next")}
          onPress={() => onPageChange(paginaAtual + 1)}
          disabled={paginaAtual === totalPaginas || isLoading}
        />
    </View>
  );

  if (loading && !detalhes) {
    return (
      <View style={styles.loadingContainer}>
        <BuffaloLoader />
      </View>
    );
  }

  if (notFound || (!loading && !detalhes)) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={{ fontSize: 16, color: '#666', textAlign: 'center', marginBottom: 16 }}>
          {t("notFound")}
        </Text>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ padding: 12 }}>
          <Text style={{ color: colors.yellow.dark, fontWeight: '600' }}>{tc("actions.back")}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const tabOptions = [
    { key: "zootec", label: t("tabs.zootechnical") },
    { key: "sanit", label: t("tabs.health") },
  ];

  return (
    <View style={styles.container}>
      <View style={{ height: insets.top, backgroundColor: colors.brand.statusBar }} />
      <View style={styles.header}>
        <View style={{ alignItems: 'center', flexDirection: 'row' }}>
          <TouchableOpacity style={styles.headerButton} onPress={() => navigation.goBack()}>
            <ArrowLeftIcon width={24} height={24} />
          </TouchableOpacity>
          <Text style={styles.header1Text} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{t("title")}</Text>
          {/* mesma largura da seta, para o título ficar no centro da tela */}
          <View style={styles.headerButton} />
        </View>
      </View>

      <MainLayout>
        {ficha && (
          <ScrollView
            style={historicoAberto ? styles.topoFixo : styles.topoRolavel}
            contentContainerStyle={[styles.topoConteudo, historicoAberto && styles.topoCompacto]}
            refreshControl={!historicoAberto ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
          >
            <TopoFicha
              ficha={ficha}
              agora={new Date()}
              onPesar={() => setFolha("pesar")}
              onMedicar={() => setFolha("medicar")}
              onBaixa={darBaixa}
              onReativar={reativar}
            />
            {historicoAberto ? (
              <TouchableOpacity
                style={styles.historicoLinha}
                onPress={() => setHistoricoAberto(false)}
                accessibilityRole="button"
              >
                <Text style={styles.historicoTxt}>{tr("v2.historicoCompleto")} ⌄</Text>
              </TouchableOpacity>
            ) : (
              <SituacaoAnimal ficha={ficha} agora={new Date()} onHistorico={() => setHistoricoAberto(true)} />
            )}
            {!historicoAberto && detalhes && (
              <InformacoesAnimal
                detalhes={detalhes}
                lote={ficha.animal.grupo ?? null}
                onEditar={() => setIsEditingInfo(true)}
                onde={onde}
                onTrocarLote={() => setFolha("lote")}
                onVerMapa={() => setFolha("piquete")}
              />
            )}
          </ScrollView>
        )}

        {(historicoAberto || !ficha) && (<>
        <Tabs 
          tabs={tabOptions} 
          activeTab={tab}   
          onChange={(key: string) => {
            if (key === "zootec" || key === "sanit") {
              setTab(key);
            }
          }} 
        />

        <View style={styles.cardContainer}>
          
          
          {tab === "zootec" && (
            <FlatList
              data={detalhes?.dadosZootecnicos || []}
              keyExtractor={(item) => item.idZootec}
              renderItem={({ item }) => (
                <ZootecnicoCard item={item} onPress={() => setSelectedZootec(item)} />
              )}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
              }
              ListEmptyComponent={<Text style={styles.emptyText}>{t("emptyZootechnical")}</Text>}
              ListFooterComponent={() =>
                (detalhes?.dadosZootecnicos.length > 0) && totalPagesZootec > 0 ? (
                  <PaginationComponent 
                    paginaAtual={pageZootec}
                    totalPaginas={totalPagesZootec}
                    onPageChange={changePageZootec}
                    isLoading={loading}
                  />
                ) : null
              }
            />
          )}
          
          {tab === "sanit" && (
              <FlatList
                data={detalhes?.dadosSanitarios || []}
                keyExtractor={(item) => item.idSanit}
                renderItem={({ item }) => (
                  <SanitarioCard item={item} onPress={() => setSelectedSanit(item)} />
                )}
                refreshControl={
                  <RefreshControl refreshing={refreshing} onRefresh={onRefresh}/>
                }
                ListEmptyComponent={<Text style={styles.emptyText}>{t("emptyHealth")}</Text>}
                ListFooterComponent={() =>
                  (detalhes?.dadosSanitarios.length > 0) && totalPagesSanit > 0 ? (
                  <PaginationComponent 
                    paginaAtual={pageSanit}
                    totalPaginas={totalPagesSanit}
                    onPageChange={changePageSanit}
                    isLoading={loading}
                      />
                    ) : null
                }
              />
            )}
            
        </View>
        </>)}
      </MainLayout> 

        {!!isEditingInfo && detalhes && (
            <AnimalEditBottomSheet 
              key="edit-info-sheet"
              item={detalhes as BufaloDetalhes} 
              onClose={() => setIsEditingInfo(false)} 
              onEditSave={handleSaveInfo}
            />
        )}

        {folha === "pesar" && ficha && propriedadeSelecionada && (
          <FolhaPesar
            animal={ficha.animal}
            propriedadeId={propriedadeSelecionada}
            avisos={avisos}
            config={{ anotar: "pesoEscore", tipoPesagem: "Semanal" }}
            comOpcoes
            onSalvo={(r) => aoSalvar("pesagens", r.idPesagem, tr("v2.ficha.pesagemSalva"))}
            onFechar={() => setFolha(null)}
          />
        )}

        {!!selectedZootec && (
          <FolhaRegistroPesagem
            key={selectedZootec.idZootec}
            item={selectedZootec}
            bufaloId={id}
            brinco={detalhes?.brinco ?? ""}
            onMudou={aoMudarRegistro}
            onFechar={() => setSelectedZootec(null)}
          />
        )}

        {!!selectedSanit && (
          <FolhaRegistroRemedio
            key={selectedSanit.idSanit}
            item={selectedSanit}
            brinco={detalhes?.brinco ?? ""}
            remedios={remedios}
            onMudou={aoMudarRegistro}
            onFechar={() => setSelectedSanit(null)}
          />
        )}

        {folha === "piquete" && ficha && onde && propriedadeSelecionada && (
          <FolhaPiquete
            nome={ficha.animal.nome?.trim() || ficha.animal.brinco}
            brinco={ficha.animal.brinco}
            lote={ficha.animal.grupo ?? ""}
            propriedadeId={String(propriedadeSelecionada)}
            onde={onde}
            onMudarGrupo={() => { voltarAoMapa.current = true; setFolha("lote"); }}
            onFechar={() => setFolha(null)}
          />
        )}

        {folha === "lote" && ficha && (
          <FolhaTrocarLote
            idBufalo={id}
            nome={ficha.animal.nome ?? ficha.animal.brinco}
            grupos={grupos}
            atual={detalhes?.idGrupo ?? null}
            onMovido={(lote) => {
              setFolha(null);
              ToastAndroid.show(tr("v2.info.movido", { lote }), ToastAndroid.SHORT);
              carregarFicha();
              fetchData();
            }}
            onFechar={() => { voltarAoMapa.current = false; setFolha(null); }}
          />
        )}

        {folha === "baixa" && ficha && (
        <FolhaBaixa animal={ficha.animal} onConfirmado={aoDarBaixa} onFechar={() => setFolha(null)} />
      )}

      {folha === "medicar" && ficha && propriedadeSelecionada && (
          <FolhaMedicar
            animal={ficha.animal}
            propriedadeId={propriedadeSelecionada}
            remedio={null}
            remedios={remedios}
            pesoAgora={ficha.animal.ultimoPeso}
            comOpcoes
            avisos={avisos}
            onSalvo={(r) => aoSalvar("eventos_sanitarios", r.idMedicacao, tr("v2.ficha.remedioSalvo"))}
            onFechar={() => setFolha(null)}
          />
        )}

        {barra && (
          <BarraDesfazer chave={barra.chave} texto={barra.texto} onDesfazer={desfazerUltimo} onSumir={() => setBarra(null)} />
        )}

    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.border.default
  },
  headerButton: {
    width: 48,
    height: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  headerArrow: {
    fontSize: 28,
    fontWeight: '300',
    color: colors.text.accent,
  },
  topoFixo: { flexGrow: 0 },
  topoRolavel: { flex: 1 },
  topoConteudo: { padding: 16, paddingBottom: 96 },
  topoCompacto: { paddingBottom: 0 },
  historicoLinha: { minHeight: 48, justifyContent: "center", marginTop: 12 },
  historicoTxt: { fontSize: 15, fontWeight: "800", color: colors.text.accent },
  cardContainer: {
    paddingTop: 16,
    flex: 1
  },
  header: {
    height: 60,
    backgroundColor: colors.brand.primary,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderBottomColor: colors.brand.dark,
    borderBottomWidth: 2.5,
    shadowColor: colors.black,
    shadowOffset: {
      width: 0,
      height: 6,
    },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 6,
  },
  header1Text: {
    flex: 1,
    fontSize: 21,
    fontWeight: '900',
    textAlign: 'center',
    color: colors.text.accent,
  },
  loadingContainer: { 
    flex: 1, 
    justifyContent: "center", 
    alignItems: "center" 
  },
  emptyText: {
    textAlign: "center",
    color: colors.text.muted,
    marginTop: 20
  },
  pageInfo: {
    marginHorizontal: 12,
    fontWeight: "600",
    color: colors.text.body,
    textAlign: "center",
  },
  pagination: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
    gap: 8,
    marginBottom: 40
  },
});