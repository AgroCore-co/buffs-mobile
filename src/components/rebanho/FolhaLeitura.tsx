import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { IconeAlerta, IconeCheck, IconeNfc } from '../../icons/linha';
import { useNfcScan } from '../../hooks/useNfcScan';
import { FolhaBase, estilosFolha as s, useFolha } from '../lactacao/FolhaBase';
import { estilosLida as e } from './estilosLida';
import { Ondas } from './Ondas';

/** O que fazer com o chip lido: recusar (a folha explica e deixa ler de novo) ou aceitar. */
export type ResultadoLeitura = { erro: string } | { texto: string; seguir: () => void };

type Props = {
  titulo: string;
  aoLer: (chip: string) => Promise<ResultadoLeitura>;
  onFechar: () => void;
};

const TEMPO_DO_CERTO = 700;
const SENSOR = 104;

type Estado = { tipo: 'esperando' } | { tipo: 'certo'; texto: string } | { tipo: 'erro'; texto: string };

const Leitor: React.FC<{ titulo: string; aoLer: Props['aoLer']; aceitar: (seguir: () => void) => void }> = ({
  titulo,
  aoLer,
  aceitar,
}) => {
  const { t } = useTranslation('rebanho');
  const { scan } = useNfcScan();
  const { fechar } = useFolha();
  const [estado, setEstado] = useState<Estado>({ tipo: 'esperando' });
  const vivo = useRef(true);
  const acao = useRef(aoLer);
  acao.current = aoLer;

  const ler = useCallback(async () => {
    setEstado({ tipo: 'esperando' });
    const chip = await scan();
    if (!vivo.current) return;
    if (!chip) {
      setEstado({ tipo: 'erro', texto: t('v2.leitura.falhou') });
      return;
    }
    try {
      const r = await acao.current(chip);
      if (!vivo.current) return;
      if ('erro' in r) {
        setEstado({ tipo: 'erro', texto: r.erro });
        return;
      }
      aceitar(r.seguir);
      setEstado({ tipo: 'certo', texto: r.texto });
      setTimeout(() => { if (vivo.current) fechar(); }, TEMPO_DO_CERTO);
    } catch (err) {
      console.error('FolhaLeitura: usar o chip', err);
      if (vivo.current) setEstado({ tipo: 'erro', texto: t('v2.leitura.falhou') });
    }
  }, [scan, aceitar, fechar, t]);

  const iniciar = useRef(ler);
  useEffect(() => {
    vivo.current = true;
    iniciar.current();
    return () => { vivo.current = false; };
  }, []);

  // Voltar do Android fecha só a leitura, não a folha ou a tela de trás.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      fechar();
      return true;
    });
    return () => sub.remove();
  }, [fechar]);

  const { tipo } = estado;
  return (
    <>
      <Text style={e.pergunta}>{titulo}</Text>
      <View style={styles.area}>
        {tipo === 'esperando' && <Ondas tamanho={SENSOR} />}
        <View style={[styles.sensor, tipo === 'certo' && styles.sensorCerto, tipo === 'erro' && styles.sensorErro]}>
          {tipo === 'esperando' && <IconeNfc tamanho={46} cor={colors.text.accent} />}
          {tipo === 'certo' && <IconeCheck tamanho={46} cor={colors.situacao.feita} />}
          {tipo === 'erro' && <IconeAlerta tamanho={46} cor={colors.situacao.atencao} />}
        </View>
      </View>
      <View style={styles.textos} accessibilityLiveRegion="polite">
        <Text style={styles.frase}>{tipo === 'esperando' ? t('v2.leitura.encoste') : estado.texto}</Text>
        {tipo === 'esperando' && <Text style={styles.dica}>{t('v2.leitura.dica')}</Text>}
      </View>
      {tipo === 'erro' && (
        <TouchableOpacity style={s.botao} onPress={ler} accessibilityRole="button">
          <Text style={s.botaoTxt}>{t('v2.leitura.deNovo')}</Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity
        style={[s.botao, s.botaoVazado, tipo === 'certo' && styles.invisivel]}
        disabled={tipo === 'certo'}
        onPress={fechar}
        accessibilityRole="button"
      >
        <Text style={s.botaoTxt}>{t('v2.leitura.cancelar')}</Text>
      </TouchableOpacity>
    </>
  );
};

/** Leitura do brinco por aproximação: sobe por cima do que estiver aberto e espera o chip. */
export const FolhaLeitura: React.FC<Props> = ({ titulo, aoLer, onFechar }) => {
  // Só segue depois que esta folha sumiu: o passo seguinte pode abrir outra folha.
  const depois = useRef<(() => void) | null>(null);
  const aceitar = useCallback((seguir: () => void) => { depois.current = seguir; }, []);
  return (
    <FolhaBase
      sobreposta
      onFechar={() => {
        onFechar();
        depois.current?.();
      }}
    >
      <Leitor titulo={titulo} aoLer={aoLer} aceitar={aceitar} />
    </FolhaBase>
  );
};

const styles = StyleSheet.create({
  area: { height: SENSOR * 2.2 + 12, alignItems: 'center', justifyContent: 'center' },
  sensor: {
    width: SENSOR,
    height: SENSOR,
    borderRadius: SENSOR / 2,
    borderWidth: 3,
    borderColor: colors.brand.primary,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sensorCerto: { borderColor: colors.situacao.feita },
  sensorErro: { borderColor: colors.situacao.atencao },
  textos: { minHeight: 52, justifyContent: 'center', marginBottom: 6 },
  frase: { fontSize: 18, fontWeight: '800', color: colors.text.accent, textAlign: 'center' },
  dica: { fontSize: 14, color: colors.text.muted, textAlign: 'center', marginTop: 4 },
  invisivel: { opacity: 0 },
});
