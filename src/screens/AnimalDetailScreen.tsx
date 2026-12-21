import React, { useEffect, useState } from "react";
import { View, FlatList, RefreshControl, ScrollView, StyleSheet, Text, ToastAndroid, TouchableOpacity } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute, RouteProp, useNavigation } from "@react-navigation/native";
import { colors } from "../styles/colors";
import { Tabs } from "../components/Tabs";
import { AnimalInfoCard } from "../components/AnimalInfoCard";
import { ZootecnicoCard } from "../components/ZootecnicoCard";
import { SanitarioCard } from "../components/SanitarioCard";
import bufaloService from "../services/bufaloService";
import zootecnicoService from "../services/zootecnicoService";
import sanitarioService from "../services/sanitarioService";
import { MainLayout } from "../layouts/MainLayout";
import Button from "../components/Button";
import { ZootecnicoBottomSheet } from "../components/ZootecnicoBottomSheet"; 
import { SanitarioBottomSheet } from "../components/SanitarioBottomSheet";
import { AnimalEditBottomSheet } from "../components/AnimalEditBottomSheet";
import { usePropriedade } from "../context/PropriedadeContext";
import { SanitarioAddBottomSheet } from "../components/SanitarioAddBottomSheet";
import { ZootecnicoAddBottomSheet } from "../components/ZootecnicoAddBottomSheet";
import Plus from '../../assets/images/plus.svg';
import BuffaloLoader from "../components/BufaloLoader";
import ArrowLeftIcon from "../icons/arrowLeft";
import { piqueteService } from "../services/piqueteService";
import { useTranslation } from "react-i18next";
import { TopoFicha } from "../components/rebanho/TopoFicha";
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
  const [tab, setTab] = useState<"info" | "zootec" | "sanit">("info");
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
  const [folha, setFolha] = useState<"pesar" | "medicar" | "baixa" | null>(null);
  const [historicoAberto, setHistoricoAberto] = useState(false);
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
  
  const PAGE_SIZE = 10;
  const [pageZootec, setPageZootec] = useState(1);
  const [totalPagesZootec, setTotalPagesZootec] = useState(1);
  const [pageSanit, setPageSanit] = useState(1); 
  const [totalPagesSanit, setTotalPagesSanit] = useState(1); 

  const [selectedZootec, setSelectedZootec] = useState<any>(null);
  const [selectedSanit, setSelectedSanit] = useState<any>(null);
  const [isEditingInfo, setIsEditingInfo] = useState(false);

  const [isAddingZootecnico, setIsAddingZootecnico] = useState(false);
  const [isAddingSanitario, setIsAddingSanitario] = useState(false);

  const isAnyBottomSheetOpen =
  !!selectedZootec ||
  !!selectedSanit ||
  isEditingInfo ||
  isAddingZootecnico ||
  isAddingSanitario;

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

      let loteDoAnimal: any = null;
      try {
        const propId = base.idPropriedade ?? base.propriedadeId ?? String(propriedadeSelecionada ?? '');
        const lotes = await piqueteService.getAll(propId);
        loteDoAnimal = lotes.find((lote) => lote.idGrupo === base.idGrupo) ?? null;
      } catch {
        // sem rede — dados do lote ficam vazios, animal ainda carrega
      }

      setDetalhes({
        ...base,
        coords: loteDoAnimal ?? [],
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



  const handleSaveZootecnico = async (data: any) => {
    console.log("Salvando alterações do registro Zootec:", data);
    const { idZootec, ...payload } = data;
    if (!idZootec) {
        console.error("ID do registro zootécnico não encontrado.");
        return;
    }
    try {
        await zootecnicoService.update(idZootec, payload); 
        setSelectedZootec(null); 
        await fetchData(pageZootec, pageSanit);
    } catch (error) {
        console.error("Erro ao atualizar histórico Zootécnico:", error);
    }
  };

  const handleDeleteZootecnico = async (idZootec: any) => {
    try {
      if (!idZootec) {
        console.error("ID do registro zootécnico para exclusão não encontrado.");
        return;
      }
      await zootecnicoService.delete(idZootec); 
      setSelectedZootec(null); 
      setPageZootec(1);
      await fetchData(1, pageSanit); 
    } catch (error) {
      console.error("Erro ao excluir histórico Zootécnico:", error);
    }
  };

  const handleSaveSanitario = async (data: any) => {
    console.log("Salvando alterações do registro Sanit:", data);

    const { idSanit, ...payload } = data;

    if (!idSanit) {
      console.error("ID do registro sanitario não encontrado.");
      return;
    }

    try {
      await sanitarioService.update(idSanit, payload);
      setSelectedSanit(null);
      await fetchData(pageSanit, pageZootec);
    } catch (error) {
      console.error("Erro ao atualizar histórico Sanitário:", error);
    }
  };

  const handleDeleteSanitario = async (id_sanit: any) => {
    try {
      if (!id_sanit) {
        console.error("ID do registro sanitario para exclusão não encontrado.");
        return;
      }
      await sanitarioService.delete(id_sanit); 
      setSelectedSanit(null); 
      setPageSanit(1);
      await fetchData(1, pageZootec); 
    } catch (error) {
      console.error("Erro ao excluir histórico sanitario:", error);
    }
  };

  const handleSaveInfo = async (id_bufalo: string, dadosAtualizados: any) => {
    try {
      await bufaloService.updateBufalo(id_bufalo, dadosAtualizados); 
      setIsEditingInfo(false); // Fecha o BottomSheet usando o estado da tela
      await fetchData(); // Recarrega os dados para atualizar a tela
    } catch (error) {
      console.error("Erro ao salvar informações do animal AQUI:", error);
    }
  };

  const handleAddZootecnico = async (payload: any) => {
    try {
        await zootecnicoService.add(id, payload);
        setIsAddingZootecnico(false);
        setPageZootec(1);
        await fetchData(1, pageSanit);
    } catch (error) {
        console.error("Erro ao adicionar histórico Zootécnico:", error);
    }
  };

  const handleAddSanitario = async (payload: any) => {
    try {
        // id_bufalo deve ser incluído no payload para a API Sanitária
        await sanitarioService.add({ ...payload, id_bufalo: id });
        setIsAddingSanitario(false);
        setPageSanit(1);
        await fetchData(pageZootec, 1);
    } catch (error) {
        console.error("Erro ao adicionar histórico Sanitário:", error);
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
    { key: "info", label: t("tabs.info") },
    { key: "zootec", label: t("tabs.zootechnical") },
    { key: "sanit", label: t("tabs.health") },
  ];

  const showAddButton = tab === "zootec" || tab === "sanit";

  const onAddPress = () => {
      if (tab === "zootec") {
          setIsAddingZootecnico(true);
      } else if (tab === "sanit" && propriedadeSelecionada) {
          setIsAddingSanitario(true);
      }
  };

  return (
    <View style={styles.container}>
      <View style={{ height: insets.top, backgroundColor: colors.brand.statusBar }} />
      <View style={styles.header}>
        <View style={{ alignItems: 'center', flexDirection: 'row', alignContent: 'center', marginTop: 10, gap: 40 }}>
          <TouchableOpacity style={styles.headerButton} onPress={() => navigation.goBack()}>
            <ArrowLeftIcon width={24} height={24} />
          </TouchableOpacity>
          <Text style={styles.header1Text}>{t("title", { brinco: detalhes?.brinco || 'N/A' })}</Text>
        </View>
      </View>

      <MainLayout>
        {ficha && (
          <ScrollView
            style={historicoAberto ? styles.topoFixo : styles.topoRolavel}
            contentContainerStyle={styles.topoConteudo}
            refreshControl={!historicoAberto ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
          >
            <TopoFicha
              ficha={ficha}
              agora={new Date()}
              compacto={historicoAberto}
              onPesar={() => setFolha("pesar")}
              onMedicar={() => setFolha("medicar")}
              onBaixa={darBaixa}
              onReativar={reativar}
            />
            <TouchableOpacity
              style={styles.historicoLinha}
              onPress={() => setHistoricoAberto((a) => !a)}
              accessibilityRole="button"
            >
              <Text style={styles.historicoTxt}>
                {tr("v2.historicoCompleto")} {historicoAberto ? "⌄" : "›"}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        )}

        {(historicoAberto || !ficha) && (<>
        <Tabs 
          tabs={tabOptions} 
          activeTab={tab}   
          onChange={(key: string) => {
            if (key === "info" || key === "zootec" || key === "sanit") {
              setTab(key);
            }
          }} 
        />

        <View style={styles.cardContainer}>
          
          {tab === "info" && detalhes && <AnimalInfoCard detalhes={detalhes} onEdit={() => setIsEditingInfo(true)} onRefresh={fetchData} />}
          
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
        
        {/* Renderização do BottomSheet com a correção de boas práticas */}
        {!!selectedZootec && (
            <ZootecnicoBottomSheet 
                // A chave força a remontagem quando um NOVO item é selecionado, 
                // garantindo que o index={0} seja respeitado na montagem.
                key={selectedZootec.idZootec}
                item={selectedZootec} 
                onClose={() => setSelectedZootec(null)} 
                onEditSave={handleSaveZootecnico}
                onDelete={handleDeleteZootecnico}
            />
        )}
        
        {!!selectedSanit && propriedadeSelecionada &&(
        <SanitarioBottomSheet 
              key={selectedSanit.id_sanit}
              item={selectedSanit} 
              onClose={() => setSelectedSanit(null)} 
              onEditSave={handleSaveSanitario}
              propriedadeId={propriedadeSelecionada}
              onDelete={handleDeleteSanitario}
        />    
        )}

      </MainLayout> 

        {!!isEditingInfo && detalhes && (
            <AnimalEditBottomSheet 
              key="edit-info-sheet"
              item={detalhes as BufaloDetalhes} 
              onClose={() => setIsEditingInfo(false)} 
              onEditSave={handleSaveInfo}
            />
        )}

      {showAddButton && historicoAberto && !isAnyBottomSheetOpen && (
          <View style={styles.addButtonContainer}>
              <TouchableOpacity style={styles.floatingButton} onPress={onAddPress}>
                <Text style={{padding:18}}><Plus width={24} height={24} fill={'black'} /></Text>
              </TouchableOpacity>
          </View>
      )}

          {isAddingZootecnico && (
            <ZootecnicoAddBottomSheet
                id_bufalo={id}
                onClose={() => setIsAddingZootecnico(false)}
                onAddSave={handleAddZootecnico}
            />
        )}

        {folha === "pesar" && ficha && propriedadeSelecionada && (
          <FolhaPesar
            animal={ficha.animal}
            propriedadeId={propriedadeSelecionada}
            avisos={avisos}
            config={{ anotar: "pesoEscore", tipoPesagem: "Semanal" }}
            onSalvo={(r) => aoSalvar("pesagens", r.idPesagem, tr("v2.ficha.pesagemSalva"))}
            onFechar={() => setFolha(null)}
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
            avisos={avisos}
            onSalvo={(r) => aoSalvar("eventos_sanitarios", r.idMedicacao, tr("v2.ficha.remedioSalvo"))}
            onFechar={() => setFolha(null)}
          />
        )}

        {barra && (
          <BarraDesfazer chave={barra.chave} texto={barra.texto} onDesfazer={desfazerUltimo} onSumir={() => setBarra(null)} />
        )}

        {isAddingSanitario && propriedadeSelecionada && (
            <SanitarioAddBottomSheet
                id_bufalo={id}
                propriedadeId={propriedadeSelecionada}
                onClose={() => setIsAddingSanitario(false)}
                onAddSave={handleAddSanitario}
            />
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
  historicoLinha: { minHeight: 48, justifyContent: "center", marginTop: 12 },
  historicoTxt: { fontSize: 15, fontWeight: "800", color: colors.text.accent },
  cardContainer: {
    paddingTop: 16,
    marginTop: 10,
    flex: 1
  },
  header: {
    height: 60,
    backgroundColor: colors.brand.primary,
    justifyContent: 'center',
    paddingLeft: 16,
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
    fontSize: 25,
    fontWeight: '900',
    textAlign: 'center',
    color: colors.text.accent,
    marginBottom: 5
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
  addButtonContainer: {
    position: 'absolute', 
    bottom: 24, 
    right: 24, 

  },
  floatingButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.brand.primary,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3.84,
    elevation: 5,
    justifyContent: 'center',
    alignItems: 'center',
  },
});