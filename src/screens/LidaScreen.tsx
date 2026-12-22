import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Keyboard, ScrollView, StyleSheet, Text, ToastAndroid, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';

import { colors } from '../styles/colors';
import { usePropriedade } from '../context/PropriedadeContext';
import { useSyncStatus } from '../context/SyncContext';
import { useLida } from '../hooks/useLida';
import { useGrupos } from '../hooks/useGrupos';
import { useAnimaisPorId } from '../hooks/useAnimaisPorId';
import { decidirAnimal, useEntradaTag, type DecisaoTag } from '../hooks/useEntradaTag';
import { desfechoSemRemedio, type EstadoLida, type RegistroFeito } from '../services/lidaService';
import { animaisPorIds, getAvisos, listarRemedios, type LinhaAnimal as Animal, type Remedio } from '../services/rebanhoService';
import { desfazerRegistro, registrarPesagem } from '../services/manejoService';
import { getEstadoEnvio, tentarDeNovo, type EstadoEnvio } from '../services/pendingOperationsService';
import { BarraDesfazer } from '../components/lactacao/BarraDesfazer';
import { FolhaConfirmar } from '../components/lactacao/FolhaConfirmar';
import { FolhaPesar, type PesagemPendente } from '../components/rebanho/FolhaPesar';
import { FolhaLeitura, type ResultadoLeitura } from '../components/rebanho/FolhaLeitura';
import { FolhaMedicar } from '../components/rebanho/FolhaMedicar';
import { EscolherEntreTags } from '../components/rebanho/EscolherEntreTags';
import { ListaQuemFalta } from '../components/rebanho/ListaQuemFalta';
import { FolhaEncerrarLida } from '../components/rebanho/FolhaEncerrarLida';
import { ResumoLida } from '../components/rebanho/ResumoLida';
import { CampoQualTag } from '../components/rebanho/CampoQualTag';
import { LinhaAnimal } from '../components/rebanho/LinhaAnimal';
import { detalheLida, tituloLida } from '../components/rebanho/textosLida';
import { aoFecharFolha, executarPassos, type FolhaLida } from '../components/rebanho/lidaPassos';
import type { RootStackParamList } from '../../App';

type Folha = FolhaLida;

type Barra = { chave: string; texto: string; desfazer: () => Promise<void> };

type Resumo = {
  tipo: EstadoLida['config']['tipo'];
  subtitulo: string;
  feitos: number;
  naoReceberam: Animal[];
  naoPassaram: Animal[];
  totalAplicado: number;
  unidade: string | null;
  registros: string[];
  envio: EstadoEnvio | null;
};

const ULTIMOS = 5;
const fmt = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');

const piorEnvio = (estados: EstadoEnvio[]): EstadoEnvio | null =>
  estados.length === 0 ? null : estados.includes('falhou') ? 'falhou' : estados.includes('pendente') ? 'pendente' : 'enviado';

/** Lida no curral: tag após tag, cada uma abre a folha do animal; "Faltam N de M"; desfazer; resumo ao encerrar. */
export const LidaScreen = () => {
  const { t } = useTranslation('rebanho');
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { propriedadeSelecionada } = usePropriedade();
  const propriedadeId = propriedadeSelecionada ?? null;
  const { sync } = useSyncStatus();
  const lida = useLida(propriedadeId);
  const { estado } = lida;
  const entrada = useEntradaTag(propriedadeId, estado);
  const { grupos } = useGrupos(propriedadeId);

  const [digitado, setDigitado] = useState('');
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [lendo, setLendo] = useState(false);
  const [folha, setFolha] = useState<Folha | null>(null);
  const [barra, setBarra] = useState<Barra | null>(null);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [remedios, setRemedios] = useState<Remedio[]>([]);

  const podeSair = useRef(false);
  const encerrando = useRef(false);
  const saidaPendente = useRef<any>(null);
  // Trava de toque duplo das ações que gravam, e registros já marcados (o mesmo salvamento não marca duas vezes).
  const trava = useRef(false);
  const jaMarcados = useRef(new Set<string>());

  // A seta "voltar" do Android com uma folha aberta faz o mesmo que fechar a folha (não pergunta "Encerrar?").
  useEffect(() => {
    if (!folha) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (folha.tipo === 'encerrar') saidaPendente.current = null;
      setFolha(aoFecharFolha(folha));
      return true;
    });
    return () => sub.remove();
  }, [folha]);

  useEffect(() => {
    if (propriedadeId) listarRemedios(propriedadeId).then(setRemedios).catch(err => console.error('LidaScreen: remédios', err));
  }, [propriedadeId]);

  // Sem lida aberta (ex.: encerrada em outro lugar): volta para a aba.
  useEffect(() => {
    if (!lida.carregando && !estado && !resumo && !encerrando.current) {
      podeSair.current = true;
      navigation.goBack();
    }
  }, [lida.carregando, estado, resumo, navigation]);

  // Voltar do Android (ou gesto) pergunta "Encerrar a lida?".
  useEffect(
    () =>
      navigation.addListener('beforeRemove', e => {
        if (podeSair.current) return;
        e.preventDefault();
        saidaPendente.current = e.data.action;
        Keyboard.dismiss();
        setFolha({ tipo: 'encerrar' });
      }),
    [navigation],
  );

  const nomesLotes = useMemo(() => Object.fromEntries(grupos.map(g => [g.id, g.nome])), [grupos]);
  const feitosOrdenados = useMemo(
    () => (estado ? Object.entries(estado.feitos).sort((a, b) => b[1].hora.localeCompare(a[1].hora)) : []),
    [estado],
  );
  const animais = useAnimaisPorId(useMemo(() => [...feitosOrdenados.map(([id]) => id), ...lida.faltam], [feitosOrdenados, lida.faltam]));

  if (resumo) {
    return (
      <ResumoLida
        tipo={resumo.tipo}
        subtitulo={resumo.subtitulo}
        feitos={resumo.feitos}
        naoReceberam={resumo.naoReceberam}
        naoPassaram={resumo.naoPassaram}
        totalAplicado={resumo.totalAplicado}
        unidade={resumo.unidade}
        envio={resumo.envio}
        onTentarDeNovo={async () => {
          const estados = await getEstadoEnvio(resumo.registros);
          await Promise.all(resumo.registros.filter(id => estados[id] === 'falhou').map(id => tentarDeNovo(id)));
          sync();
          setResumo({ ...resumo, envio: piorEnvio(Object.values(await getEstadoEnvio(resumo.registros))) });
        }}
        onAnimal={id => navigation.navigate('AnimalDetail', { id } as any)}
        onVoltar={() => navigation.goBack()}
      />
    );
  }

  if (!estado || !propriedadeId) return <View style={styles.tela} />;

  const config = estado.config;
  const modoLista = config.selecao.modo === 'lista';
  const total = estado.ids.length;
  const faltamN = lida.faltam.length;
  const registrados = feitosOrdenados.length;
  const unidade = config.sanitario?.regra.unidade ?? 'mL';
  const unidadeTxt = t(`v2.lida.unidades.${unidade}`, { defaultValue: unidade });
  const remedioDaLida: Remedio | null = config.sanitario
    ? { id: config.sanitario.idMedicao, nome: config.sanitario.remedio, regra: config.sanitario.regra, usos: 0 }
    : null;

  const abrirAnimal = async (base: Animal, foraDaLista: boolean, jaFeito: boolean) => {
    Keyboard.dismiss();
    setMensagem(null);
    try {
      const [animal = base] = await animaisPorIds([base.id]);
      const avisos = await getAvisos(animal.id, new Date());
      const nota = jaFeito ? t('v2.lida.jaFeito') : foraDaLista ? t('v2.foraDaLista') : undefined;
      if (config.tipo === 'pesagem' || config.junto) setFolha({ tipo: 'pesar', animal, avisos, nota });
      else setFolha({ tipo: 'medicar', animal, avisos, nota, pesoAgora: animal.ultimoPeso });
    } catch (err) {
      console.error('LidaScreen: abrir animal', err);
    }
  };

  const seguir = (d: DecisaoTag | null) => {
    if (!d) return;
    if (d.tipo === 'naoAchei') setMensagem(t('v2.naoAchei'));
    else if (d.tipo === 'escolher') {
      Keyboard.dismiss();
      setFolha({ tipo: 'escolher', animais: d.animais });
    } else abrirAnimal(d.animal, d.foraDaLista, d.jaFeito);
  };

  const procurar = async () => seguir(await entrada.procurar(digitado));

  const ler = async () => {
    Keyboard.dismiss();
    setMensagem(null);
    if (await entrada.preparar()) setLendo(true);
  };

  const usarChip = async (chip: string): Promise<ResultadoLeitura> => {
    const d = await entrada.procurarChip(chip);
    if (d?.tipo !== 'abrir') return { erro: t('v2.leitura.chipSemAnimal') };
    return { texto: d.animal.nome || d.animal.brinco, seguir: () => seguir(d) };
  };

  const comTrava = async (acao: () => Promise<void>) => {
    if (trava.current) return;
    trava.current = true;
    try {
      await acao();
    } finally {
      trava.current = false;
    }
  };

  /** Desfazer: tenta cada passo sozinho; se algum falhar, avisa. */
  const desfazerPassos = (passos: (() => Promise<unknown>)[]) => async () => {
    const r = await executarPassos(passos);
    if (r.falhas > 0) ToastAndroid.show(t('v2.lida.erroDesfazer'), ToastAndroid.LONG);
  };

  const passosDosRegistros = (idPesagem?: string, idMedicacao?: string) => [
    ...(idPesagem ? [() => desfazerRegistro('pesagens', idPesagem)] : []),
    ...(idMedicacao ? [() => desfazerRegistro('eventos_sanitarios', idMedicacao)] : []),
  ];

  /** Registro já gravado: marca na lida e oferece desfazer. Se a marca falhar, avisa que o registro ficou salvo. */
  const marcarComBarra = async (animal: Animal, r: Omit<RegistroFeito, 'hora'>, valor: string) => {
    const anterior = estado.feitos[animal.id];
    setFolha(null);
    setDigitado('');
    try {
      await lida.marcarFeito(animal.id, { ...r, hora: new Date().toISOString() });
    } catch (err) {
      console.error('LidaScreen: marcar feito', err);
      ToastAndroid.show(t('v2.lida.salvoSemMarcar'), ToastAndroid.LONG);
    }
    setBarra({
      chave: `${animal.id}-${Date.now()}`,
      texto: t('v2.lida.salvoTxt', { tag: animal.brinco, valor }),
      desfazer: desfazerPassos([
        ...passosDosRegistros(r.idPesagem, r.idMedicacao),
        () => (anterior ? lida.marcarFeito(animal.id, anterior) : lida.desmarcarFeito(animal.id)),
      ]),
    });
  };

  /** Chamado pelas folhas depois de gravar: o mesmo registro nunca é marcado duas vezes. */
  const registrar = async (animal: Animal, r: Omit<RegistroFeito, 'hora'>, valor: string) => {
    const id = r.idMedicacao ?? r.idPesagem;
    if (id) {
      if (jaMarcados.current.has(id)) return;
      jaMarcados.current.add(id);
    }
    await marcarComBarra(animal, r, valor);
  };

  /** Marca "não vai receber" e oferece desfazer. `idPesagem` = peso do "junto" já gravado sozinho. */
  const marcarNaoRecebeu = async (animal: Animal, idPesagem?: string) => {
    const anterior = estado.feitos[animal.id];
    setFolha(null);
    setDigitado('');
    try {
      await lida.marcarNaoRecebeu(animal.id);
    } catch (err) {
      console.error('LidaScreen: não recebeu', err);
      ToastAndroid.show(t(idPesagem ? 'v2.lida.salvoSemMarcar' : 'v2.erroSalvar'), ToastAndroid.LONG);
      if (!idPesagem) return;
    }
    setBarra({
      chave: `${animal.id}-${Date.now()}`,
      texto: t('v2.lida.naoRecebeuTxt', { tag: animal.brinco }),
      desfazer: desfazerPassos([
        ...passosDosRegistros(idPesagem),
        () => (anterior ? lida.marcarFeito(animal.id, anterior) : lida.desmarcarNaoRecebeu(animal.id)),
      ]),
    });
  };

  const naoRecebe = (animal: Animal) => comTrava(() => marcarNaoRecebeu(animal));

  const textoPesagem = (p: { peso: number | null; escore: number | null }) =>
    p.peso != null ? `${fmt(p.peso)} kg` : `${t('v2.escore')} ${p.escore ?? ''}`;

  /**
   * "Junto" sem o remédio: grava só a pesagem digitada. Gravar e marcar são passos separados:
   * se a gravação falha, a folha fica aberta para tentar de novo; se só a marca falha, o aviso diz que ficou salvo.
   */
  const salvarSoPesagem = (animal: Animal, pendente: PesagemPendente) =>
    comTrava(async () => {
      let idPesagem: string;
      try {
        idPesagem = await registrarPesagem({ propriedadeId, bufaloId: animal.id, ...pendente, quando: new Date() });
      } catch (err) {
        console.error('LidaScreen: salvar só a pesagem', err);
        ToastAndroid.show(t('v2.erroSalvar'), ToastAndroid.LONG);
        return;
      }
      if (desfechoSemRemedio(config.tipo) === 'feito') {
        await marcarComBarra(animal, { idPesagem, peso: pendente.peso ?? undefined }, textoPesagem(pendente));
      } else {
        await marcarNaoRecebeu(animal, idPesagem);
      }
    });

  const encerrar = async () => {
    encerrando.current = true;
    const copia = estado;
    try {
      const r = await lida.encerrar(new Date());
      if (!r) return;
      const linhas = await animaisPorIds([...r.naoReceberam, ...r.naoPassaram]);
      const porId = Object.fromEntries(linhas.map(a => [a.id, a]));
      const registros = Object.values(copia.feitos).flatMap(f => [f.idPesagem, f.idMedicacao]).filter((x): x is string => !!x);
      setFolha(null);
      setBarra(null);
      podeSair.current = true;
      setResumo({
        tipo: copia.config.tipo,
        subtitulo: `${tituloLida(t, copia.config, nomesLotes)} · ${detalheLida(t, copia.config)}`,
        feitos: r.feitos,
        naoReceberam: r.naoReceberam.map(id => porId[id]).filter(Boolean),
        naoPassaram: r.naoPassaram.map(id => porId[id]).filter(Boolean),
        totalAplicado: r.totalAplicado,
        unidade: r.unidade,
        registros,
        envio: piorEnvio(Object.values(await getEstadoEnvio(registros))),
      });
    } catch (err) {
      encerrando.current = false;
      throw err;
    }
  };

  const sairSemEncerrar = () => {
    podeSair.current = true;
    setFolha(null);
    if (saidaPendente.current) navigation.dispatch(saidaPendente.current);
    else navigation.goBack();
  };

  const textoDoFeito = (f: RegistroFeito) => {
    const valor = f.dose != null ? `${fmt(f.dose)} ${unidadeTxt}` : f.peso != null ? `${fmt(f.peso)} kg` : null;
    const hora = dayjs(f.hora).format('HH:mm');
    return valor ? `${valor} · ${hora}` : hora;
  };

  const pct = total > 0 ? Math.round(((total - faltamN) / total) * 100) : 0;
  const configPesar = config.pesagem ?? { anotar: 'pesoEscore' as const, tipoPesagem: 'Mensal' };

  return (
    <View style={styles.tela}>
      <View style={{ height: insets.top, backgroundColor: colors.brand.statusBar }} />
      <View style={styles.topo}>
        <Text style={styles.titulo} numberOfLines={1}>{tituloLida(t, config, nomesLotes)}</Text>
        <Text style={styles.detalhe} numberOfLines={2}>{detalheLida(t, config)}</Text>
      </View>

      <ScrollView style={styles.corpo} contentContainerStyle={styles.corpoConteudo} keyboardShouldPersistTaps="handled">
        <TouchableOpacity
          style={styles.faltam}
          disabled={!modoLista}
          onPress={() => setFolha({ tipo: 'faltam' })}
          accessibilityRole="button"
        >
          <Text style={styles.faltamTxt}>
            {modoLista ? t('v2.faltam', { n: faltamN, total }) : t('v2.lida.registrados', { n: registrados })}
          </Text>
          {modoLista && (
            <View style={styles.prog}>
              <View style={[styles.progCheia, { width: `${pct}%` }]} />
            </View>
          )}
        </TouchableOpacity>

        <CampoQualTag
          valor={digitado}
          onMudar={v => { setDigitado(v); setMensagem(null); }}
          prefixo={entrada.prefixo}
          onAbrir={procurar}
          onLer={ler}
          mensagem={mensagem}
        />

        {feitosOrdenados.length > 0 && <Text style={styles.secao}>{t('v2.lida.ultimos')}</Text>}
        {feitosOrdenados.slice(0, ULTIMOS).map(([id, f]) =>
          animais[id] ? (
            <LinhaAnimal
              key={id}
              animal={animais[id]}
              situacao="feita"
              fim={textoDoFeito(f)}
              onPress={() => seguir(decidirAnimal(animais[id], estado))}
            />
          ) : null,
        )}
      </ScrollView>

      {barra && (
        <View style={[styles.areaBarra, { bottom: 64 + insets.bottom }]} pointerEvents="box-none">
          <BarraDesfazer
            chave={barra.chave}
            texto={barra.texto}
            onDesfazer={async () => {
              const b = barra;
              setBarra(null);
              try {
                await b.desfazer();
              } catch (err) {
                console.error('LidaScreen: desfazer', err);
              }
            }}
            onSumir={() => setBarra(null)}
          />
        </View>
      )}

      <View style={[styles.rodape, { paddingBottom: 8 + insets.bottom }]}>
        {modoLista && (
          <TouchableOpacity style={styles.rodapeBotao} onPress={() => setFolha({ tipo: 'faltam' })} accessibilityRole="button">
            <Text style={styles.rodapeTxt}>{t('v2.verQuemFalta')}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.rodapeBotao} onPress={() => { Keyboard.dismiss(); setFolha({ tipo: 'encerrar' }); }} accessibilityRole="button">
          <Text style={[styles.rodapeTxt, styles.encerrarTxt]}>{t('v2.encerrarLida')}</Text>
        </TouchableOpacity>
      </View>

      {lendo && <FolhaLeitura titulo={t('v2.leitura.titulo.busca')} aoLer={usarChip} onFechar={() => setLendo(false)} />}
      {folha?.tipo === 'pesar' && (
        <FolhaPesar
          key={`p-${folha.animal.id}`}
          animal={folha.animal}
          propriedadeId={propriedadeId}
          avisos={folha.avisos}
          nota={folha.nota}
          config={configPesar}
          onSalvo={
            config.junto
              ? undefined
              : r => registrar(folha.animal, { idPesagem: r.idPesagem, peso: r.peso ?? undefined },
                  textoPesagem(r))
          }
          aoContinuar={
            config.junto
              ? p => setFolha({ ...folha, tipo: 'medicar', pesoAgora: p.peso ?? folha.animal.ultimoPeso, pendente: p })
              : undefined
          }
          onFechar={() => setFolha(null)}
        />
      )}
      {folha?.tipo === 'medicar' && (
        <FolhaMedicar
          key={`m-${folha.animal.id}`}
          animal={folha.animal}
          propriedadeId={propriedadeId}
          remedio={remedioDaLida}
          remedios={remedios}
          pesoAgora={folha.pesoAgora}
          avisos={folha.avisos}
          nota={folha.nota}
          pesagemPendente={folha.pendente}
          onSalvo={r =>
            registrar(
              folha.animal,
              { idMedicacao: r.idMedicacao, idPesagem: r.idPesagem, dose: r.dose, peso: folha.pendente?.peso ?? undefined },
              `${fmt(r.dose)} ${unidadeTxt}`,
            )
          }
          onNaoRecebe={
            folha.pendente
              ? () => salvarSoPesagem(folha.animal, folha.pendente!)
              : config.tipo === 'sanitario'
                ? () => naoRecebe(folha.animal)
                : undefined
          }
          // Fechar com o peso do "junto" ainda não gravado pergunta antes de perder.
          onFechar={() => setFolha(aoFecharFolha(folha))}
        />
      )}
      {folha?.tipo === 'escolher' && (
        <EscolherEntreTags
          animais={folha.animais}
          estado={estado}
          onEscolher={a => seguir(decidirAnimal(a, estado))}
          onFechar={() => setFolha(null)}
        />
      )}
      {folha?.tipo === 'faltam' && (
        <ListaQuemFalta
          animais={lida.faltam.map(id => animais[id]).filter(Boolean)}
          onEscolher={a => seguir(decidirAnimal(a, estado))}
          onFechar={() => setFolha(null)}
        />
      )}
      {folha?.tipo === 'soPesagem' && (
        <FolhaConfirmar
          brinco={folha.animal.brinco}
          titulo={t('v2.lida.salvarSoPesagem')}
          subtitulo={folha.animal.nome ?? undefined}
          texto={t('v2.lida.soPesagemTexto', { valor: textoPesagem(folha.pendente) })}
          confirmar={t('v2.lida.simSalvarPesagem')}
          onConfirmar={() => salvarSoPesagem(folha.animal, folha.pendente)}
          onVoltar={() => setFolha(null)}
        />
      )}
      {folha?.tipo === 'encerrar' && (
        <FolhaEncerrarLida
          faltam={modoLista ? faltamN : null}
          registrados={registrados}
          onEncerrar={encerrar}
          onContinuar={() => { saidaPendente.current = null; setFolha(null); }}
          onSair={sairSemEncerrar}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.bg.screen },
  topo: { backgroundColor: colors.brand.primary, paddingHorizontal: 16, paddingVertical: 10, elevation: 4 },
  titulo: { fontSize: 19, fontWeight: '900', color: colors.text.accent },
  detalhe: { fontSize: 14, fontWeight: '600', color: colors.text.accent, marginTop: 2 },
  corpo: { flex: 1 },
  corpoConteudo: { padding: 12, paddingBottom: 90 },
  faltam: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: 12,
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  faltamTxt: { fontSize: 18, fontWeight: '800', color: colors.text.accent },
  prog: { width: 110, height: 6, borderRadius: 3, backgroundColor: colors.border.default, overflow: 'hidden' },
  progCheia: { height: 6, backgroundColor: colors.situacao.feita },
  secao: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 4,
  },
  areaBarra: { position: 'absolute', left: 0, right: 0, height: 76 },
  rodape: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 8,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border.default,
  },
  rodapeBotao: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border.default,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rodapeTxt: { fontSize: 15, fontWeight: '800', color: colors.text.accent },
  encerrarTxt: { color: colors.status.errorText },
});
