import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { IconeAlerta, IconeCerca } from '../../icons/linha';
import type { OndeEsta } from '../../services/ondeEstaService';
import { getTileDataUri } from '../../services/tileDownloadService';
import { FolhaBase, estilosFolha as s } from '../lactacao/FolhaBase';
import { estilosLida as e } from './estilosLida';
import { mapaPiquetesHtml } from './mapaPiquetesHtml';
import { Ondas } from './Ondas';
import { dataCurta, quandoFoi } from './quandoFoi';

type Props = {
  nome: string;
  brinco: string;
  lote: string;
  propriedadeId: string;
  onde: OndeEsta;
  onMudarGrupo: () => void;
  onFechar: () => void;
};

type Fase = 'carregando' | 'todos' | 'piquete' | 'erro';

const ESPERA_MAXIMA = 15000;
const CENTRO = 84;

/** Onde o animal está: carrega o satélite, mostra os piquetes do lote e voa até o piquete atual. */
export const FolhaPiquete: React.FC<Props> = ({ nome, brinco, lote, propriedadeId, onde, onMudarGrupo, onFechar }) => {
  const { t } = useTranslation('rebanho');
  const { height } = useWindowDimensions();
  const [fase, setFase] = useState<Fase>('carregando');
  const [chegou, setChegou] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const web = useRef<WebView>(null);
  const abrir = useRef(new Animated.Value(0)).current;
  const { atual, piquetes } = onde;
  const html = useMemo(() => mapaPiquetesHtml(piquetes, atual?.id ?? null, brinco), [piquetes, atual?.id, brinco]);

  useEffect(() => {
    if (fase !== 'carregando') return;
    const limite = setTimeout(() => setFase('erro'), ESPERA_MAXIMA);
    return () => clearTimeout(limite);
  }, [fase, tentativa]);

  const rodar = (js: string) => web.current?.injectJavaScript(`${js}; true;`);

  const aoReceber = useCallback(
    async (ev: { nativeEvent: { data: string } }) => {
      const m = JSON.parse(ev.nativeEvent.data);
      if (m.type === 'TILE_REQUEST') {
        const uri = await getTileDataUri(propriedadeId, m.z, m.x, m.y).catch(() => null);
        web.current?.injectJavaScript(`receiveTile(${JSON.stringify(m.reqId)}, ${JSON.stringify(uri)}); true;`);
      } else if (m.type === 'ERRO') {
        setFase('erro');
      } else if (m.type === 'PRONTO') {
        setFase('todos');
        // o mapa se abre a partir do centro, por cima das ondas
        Animated.timing(abrir, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() =>
          web.current?.injectJavaScript('comecar(); true;'),
        );
      } else if (m.type === 'CHEGOU') {
        setChegou(true);
        if (atual) setFase('piquete');
      }
    },
    [abrir, atual, propriedadeId],
  );

  const deNovo = () => {
    abrir.setValue(0);
    setChegou(false);
    setFase('carregando');
    setTentativa(n => n + 1);
  };

  const alternar = () => {
    if (fase === 'piquete') {
      rodar('verTodos()');
      setFase('todos');
    } else {
      rodar('irAoPiquete()');
      setFase('piquete');
    }
  };

  const ha = atual?.desde ? quandoFoi(atual.desde.slice(0, 10), new Date()) : null;
  const desde = atual?.desde
    ? [t('v2.mapa.desde', { data: dataCurta(atual.desde.slice(0, 10), new Date()) }), ha && t(`v2.quando.${ha.chave}`, { n: ha.n })]
        .filter(Boolean)
        .join(' · ')
    : null;

  let frase = t('v2.mapa.procurando');
  let apoio: string | null = null;
  if (fase === 'erro') {
    frase = t('v2.mapa.erro');
    apoio = atual ? t('v2.mapa.erroOnde', { piquete: atual.nome }) : null;
  } else if (fase === 'piquete' && atual) {
    frase = atual.nome;
    apoio = desde;
  } else if (fase === 'todos') {
    frase = t('v2.mapa.todos', { n: piquetes.length });
    apoio = chegou && !atual ? t('v2.mapa.naoRegistrado') : lote;
  }

  return (
    <FolhaBase onFechar={onFechar}>
      <Text style={e.pergunta}>{t('v2.mapa.titulo', { nome })}</Text>
      <View style={[styles.area, { height: Math.min(400, Math.round(height * 0.48)) }]}>
        {fase === 'carregando' && <Ondas tamanho={CENTRO} />}
        <View style={[styles.centro, fase === 'erro' && styles.centroErro]}>
          {fase === 'erro' ? (
            <IconeAlerta tamanho={38} cor={colors.situacao.atencao} />
          ) : (
            <IconeCerca tamanho={38} cor={colors.text.accent} />
          )}
        </View>
        {fase !== 'erro' && (
          <Animated.View
            // o mapa não recebe toque: arrastar aqui continua fechando a folha
            pointerEvents="none"
            style={[
              styles.mapa,
              {
                opacity: abrir.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 1] }),
                transform: [{ scale: abrir.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }) }],
              },
            ]}
          >
            <WebView
              key={tentativa}
              ref={web}
              originWhitelist={['*']}
              source={{ html }}
              onMessage={aoReceber}
              scrollEnabled={false}
              style={styles.web}
            />
          </Animated.View>
        )}
      </View>
      <View style={styles.textos} accessibilityLiveRegion="polite">
        <Text style={styles.frase}>{frase}</Text>
        {!!apoio && <Text style={styles.apoio}>{apoio}</Text>}
      </View>
      {fase === 'erro' ? (
        <TouchableOpacity style={s.botao} onPress={deNovo} accessibilityRole="button">
          <Text style={s.botaoTxt}>{t('v2.leitura.deNovo')}</Text>
        </TouchableOpacity>
      ) : (
        !!atual && (
          <TouchableOpacity
            style={[s.botao, s.botaoVazado, !chegou && styles.invisivel]}
            disabled={!chegou}
            onPress={alternar}
            accessibilityRole="button"
          >
            <Text style={s.botaoTxt}>{fase === 'piquete' ? t('v2.mapa.verTodos') : t('v2.mapa.voltar', { piquete: atual.nome })}</Text>
          </TouchableOpacity>
        )
      )}
      <TouchableOpacity style={s.link} onPress={onMudarGrupo} accessibilityRole="button">
        <Text style={s.botaoTxt}>{t('v2.info.mudarGrupo', { nome })} ›</Text>
      </TouchableOpacity>
    </FolhaBase>
  );
};

const styles = StyleSheet.create({
  area: { marginTop: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 16, overflow: 'hidden', backgroundColor: colors.bg.screen },
  centro: {
    width: CENTRO,
    height: CENTRO,
    borderRadius: CENTRO / 2,
    borderWidth: 3,
    borderColor: colors.brand.primary,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centroErro: { borderColor: colors.situacao.atencao },
  mapa: { ...StyleSheet.absoluteFillObject, borderRadius: 16, overflow: 'hidden' },
  web: { flex: 1, backgroundColor: 'transparent' },
  textos: { minHeight: 60, justifyContent: 'center', marginTop: 8 },
  frase: { fontSize: 18, fontWeight: '800', color: colors.text.accent, textAlign: 'center' },
  apoio: { fontSize: 14, color: colors.text.muted, textAlign: 'center', marginTop: 2 },
  invisivel: { opacity: 0 },
});
