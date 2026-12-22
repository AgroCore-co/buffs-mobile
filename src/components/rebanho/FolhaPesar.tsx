import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { EtiquetaBrinco } from '../lactacao/EtiquetaBrinco';
import { CampoNumeroGrande } from '../lactacao/CampoNumeroGrande';
import { LinhaOpcional } from '../lactacao/LinhaOpcional';
import { FolhaBase, RolarAoAbrir, estilosFolha as s } from '../lactacao/FolhaBase';
import { registrarPesagem } from '../../services/manejoService';
import type { Aviso, LinhaAnimal } from '../../services/rebanhoService';
import { AvisosAnimal } from './AvisosAnimal';
import { diferencaDoUltimo, validarPeso, TIPOS_PESAGEM, quandoDoDia } from './validacaoManejo';
import { LinhaDia } from './LinhaDia';
import { EscolhaEmLinha } from './EscolhaEmLinha';

/** O servidor exige peso e escore em toda pesagem; não há mais "só peso" nem "só escore". */
export type AnotarPesagem = 'pesoEscore';
export type ExtrasPesagem = { corPelagem?: string; formatoChifre?: string; porteCorporal?: string };

/** Pesagem digitada que ainda não foi gravada (fluxo "medicar junto"). */
export type PesagemPendente = {
  peso: number;
  escore: number;
  tipoPesagem: string;
  extras?: ExtrasPesagem;
};

type Props = {
  animal: LinhaAnimal;
  propriedadeId: string;
  avisos?: Aviso[];
  /** Aviso da lida acima da folha (ex.: "Já registrado nesta lida", "Não está na lista"). */
  nota?: string;
  config: { anotar: AnotarPesagem; tipoPesagem: string };
  /** Na ficha do animal: deixa escolher o dia e o tipo (na lida, os dois já vêm definidos). */
  comOpcoes?: boolean;
  /** Grava a pesagem sozinha e avisa. Não é chamado quando `aoContinuar` está presente. */
  onSalvo?: (r: { idPesagem: string; peso: number; escore: number }) => void;
  /**
   * Fluxo "medicar junto": NÃO grava. Entrega a pesagem digitada ao pai, que mostra a
   * FolhaMedicar com `pesoAgora` = peso digitado e `pesagemPendente` (gravação com registrarJunto).
   */
  aoContinuar?: (p: PesagemPendente) => void;
  onFechar: () => void;
};

const ESCORES = [1, 2, 3, 4, 5];

/** Pesagem de um animal: peso grande, diferença da última, escore 1-5 (os dois obrigatórios) e extras opcionais. */
export const FolhaPesar: React.FC<Props> = ({ animal, propriedadeId, avisos, nota, config, comOpcoes, onSalvo, aoContinuar, onFechar }) => {
  const { t } = useTranslation('rebanho');
  const [pesoTxt, setPesoTxt] = useState('');
  const [escore, setEscore] = useState<number | null>(null);
  const [dia, setDia] = useState<string | null>(null);
  const [tipoPesagem, setTipoPesagem] = useState(config.tipoPesagem);
  const [extrasAbertos, setExtrasAbertos] = useState(false);
  const [extras, setExtras] = useState({ corPelagem: '', formatoChifre: '', porteCorporal: '' });
  const [confirmando, setConfirmando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  // Trava de toque duplo: o estado só muda no próximo desenho, a ref muda na hora.
  const trava = useRef(false);
  const [erro, setErro] = useState<string | null>(null);

  const peso = useMemo(() => validarPeso(pesoTxt, animal.ultimoPeso), [pesoTxt, animal.ultimoPeso]);
  const dif = peso.ok ? diferencaDoUltimo(peso.valor, animal.ultimoPeso) : null;

  const textoBotao = (): string => {
    if (aoContinuar) return t('v2.continuarMedicar');
    if (peso.ok && escore != null) return t('v2.salvarPesagem', { peso: String(peso.valor).replace('.', ','), escore });
    return t('v2.salvarSemValor');
  };

  const mudarPeso = (v: string) => {
    setPesoTxt(v);
    setConfirmando(false);
    setErro(null);
  };

  const montar = (): PesagemPendente | null => {
    if (!peso.ok) {
      setErro(t(peso.erro === 'vazio' ? 'v2.erroPeso' : 'v2.erroPesoInvalido'));
      return null;
    }
    if (escore == null) {
      setErro(t('v2.erroEscore'));
      return null;
    }
    const limpo = Object.fromEntries(Object.entries(extras).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, v.trim()]));
    return {
      peso: peso.valor,
      escore,
      tipoPesagem,
      extras: Object.keys(limpo).length ? limpo : undefined,
    };
  };

  const salvar = async (jaConfirmado: boolean) => {
    if (trava.current) return;
    const p = montar();
    if (!p) return;
    if (peso.ok && peso.estranho && !jaConfirmado) {
      setConfirmando(true);
      return;
    }
    trava.current = true;
    if (aoContinuar) {
      aoContinuar(p);
      return;
    }
    setSalvando(true);
    try {
      const idPesagem = await registrarPesagem({ propriedadeId, bufaloId: animal.id, ...p, quando: quandoDoDia(dia, new Date()) });
      onSalvo?.({ idPesagem, peso: p.peso, escore: p.escore });
    } catch {
      setErro(t('v2.erroSalvar'));
      trava.current = false;
      setSalvando(false);
    }
  };

  return (
    <FolhaBase onFechar={onFechar}>
      <View style={s.quem}>
        <EtiquetaBrinco brinco={animal.brinco} situacao="neutra" tamanho="folha" />
        <View style={s.quemTxt}>
          <Text style={s.nome}>{animal.nome ?? animal.brinco}</Text>
        </View>
      </View>
      {avisos ? <AvisosAnimal avisos={avisos} /> : null}
      {nota ? <Text style={styles.nota}>{nota}</Text> : null}

      <CampoNumeroGrande valor={pesoTxt} onMudar={mudarPeso} unidade="kg" />
      {dif != null && (
        <Text style={styles.dif}>
          {t('v2.kgDesdeUltima', { sinal: dif >= 0 ? '+' : '−', kg: String(Math.abs(dif)).replace('.', ',') })}
        </Text>
      )}

      <View style={styles.bloco}>
        <Text style={styles.rotulo}>{t('v2.escore')}</Text>
        <View style={styles.escores}>
          {ESCORES.map(n => (
            <TouchableOpacity
              key={n}
              style={[styles.escore, escore === n && styles.escoreOn]}
              onPress={() => { setEscore(escore === n ? null : n); setErro(null); }}
              accessibilityRole="button"
              accessibilityState={{ selected: escore === n }}
            >
              <Text style={styles.escoreTxt}>{n}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {comOpcoes && (
        <>
          <LinhaDia dia={dia} onMudar={setDia} />
          <EscolhaEmLinha
            rotulo={t('v2.tipoPesagem')}
            opcoes={TIPOS_PESAGEM.map(v => ({ valor: v, texto: t(`v2.tiposPesagem.${v}`) }))}
            atual={tipoPesagem}
            onMudar={setTipoPesagem}
          />
        </>
      )}
      <LinhaOpcional rotulo={t('v2.pelagemChifrePorte')} valor="" onPress={() => setExtrasAbertos(v => !v)} apagado />
      {extrasAbertos && (
        <View style={styles.extras}>
          <RolarAoAbrir />
          <BottomSheetTextInput style={styles.input} placeholder={t('v2.pelagem')} placeholderTextColor={colors.text.placeholder}
            value={extras.corPelagem} onChangeText={v => setExtras(e => ({ ...e, corPelagem: v }))} />
          <BottomSheetTextInput style={styles.input} placeholder={t('v2.chifre')} placeholderTextColor={colors.text.placeholder}
            value={extras.formatoChifre} onChangeText={v => setExtras(e => ({ ...e, formatoChifre: v }))} />
          <BottomSheetTextInput style={styles.input} placeholder={t('v2.porte')} placeholderTextColor={colors.text.placeholder}
            value={extras.porteCorporal} onChangeText={v => setExtras(e => ({ ...e, porteCorporal: v }))} />
        </View>
      )}

      {confirmando ? (
        <View style={styles.estranho}>
          <Text style={styles.estranhoTxt}>{t('v2.pesoEstranho', { ultimo: String(animal.ultimoPeso ?? '').replace('.', ',') })}</Text>
          <TouchableOpacity style={[s.botao, salvando && s.botaoOff]} disabled={salvando} onPress={() => salvar(true)}>
            <Text style={s.botaoTxt}>{t('v2.simSalvar')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.botao, s.botaoVazado]} onPress={() => setConfirmando(false)}>
            <Text style={s.botaoTxt}>{t('v2.corrigir')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity style={[s.botao, salvando && s.botaoOff]} disabled={salvando} onPress={() => salvar(false)} accessibilityRole="button">
          <Text style={s.botaoTxt}>{textoBotao()}</Text>
        </TouchableOpacity>
      )}
      {erro ? <Text style={s.erro}>{erro}</Text> : null}
    </FolhaBase>
  );
};

const styles = StyleSheet.create({
  nota: { fontSize: 14, fontWeight: '700', color: colors.status.warningText, marginBottom: 8 },
  dif: { textAlign: 'center', fontSize: 14, fontWeight: '700', color: colors.text.muted, marginTop: 4, marginBottom: 8 },
  bloco: { marginTop: 6, marginBottom: 6 },
  rotulo: { fontSize: 15, color: colors.text.muted, marginBottom: 6 },
  escores: { flexDirection: 'row', gap: 8 },
  escore: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border.default,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  escoreOn: { borderColor: colors.brand.dark, backgroundColor: colors.brand.primary },
  escoreTxt: { fontSize: 18, fontWeight: '800', color: colors.text.accent },
  extras: { gap: 8, paddingBottom: 6 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 15,
    color: colors.text.accent,
  },
  estranho: { marginTop: 8 },
  estranhoTxt: { fontSize: 15, fontWeight: '700', color: colors.status.warningText, textAlign: 'center' },
});
