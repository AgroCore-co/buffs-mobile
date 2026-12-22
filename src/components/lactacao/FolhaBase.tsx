import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, StyleSheet, TextInput } from 'react-native';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../styles/colors';

const ALTURA_MINIMA_TECLADO = 120;
type Props = {
  onFechar: () => void;
  children: React.ReactNode;
  /** Abre por cima de outra folha, que continua aberta atrás. */
  sobreposta?: boolean;
};

type FolhaCtx = { rolarAteOFim: () => void; fechar: () => void };
const FolhaContexto = createContext<FolhaCtx>({ rolarAteOFim: () => undefined, fechar: () => undefined });
/** Para quem está dentro da folha: rola até o botão Salvar (ex.: ao abrir a observação). */
export const useFolha = () => useContext(FolhaContexto);
/** Colocado num trecho que acabou de abrir (ex.: a observação), rola até o botão Salvar. */
export const RolarAoAbrir: React.FC = () => {
  const { rolarAteOFim } = useFolha();
  useEffect(() => {
    rolarAteOFim();
  }, [rolarAteOFim]);
  return null;
};

/**
 * Moldura comum das folhas da búfala: altura pelo conteúdo, fecha ao arrastar ou tocar fora.
 * É um BottomSheetModal: fica por cima da tela toda, inclusive da barra de abas.
 */
export const FolhaBase: React.FC<Props> = ({ onFechar, children, sobreposta }) => {
  const ref = useRef<BottomSheetModal>(null);
  const rolagem = useRef<any>(null);
  const insets = useSafeAreaInsets();
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  const [teclado, setTeclado] = useState(false);
  const reabriuTeclado = useRef(false);

  useEffect(() => {
    ref.current?.present();
  }, []);

  // Pedido de rolar até o fim: atende quando o conteúdo mudar de tamanho (o trecho novo já
  // medido) ou, se nada mudar, depois de um instante.
  const rolarPendente = useRef(false);
  const rolar = useCallback(() => {
    rolarPendente.current = false;
    rolagem.current?.scrollToEnd({ animated: true });
  }, []);
  const contexto = useMemo<FolhaCtx>(
    () => ({
      rolarAteOFim: () => {
        rolarPendente.current = true;
        setTimeout(() => { if (rolarPendente.current) rolar(); }, 400);
      },
      fechar: () => ref.current?.dismiss(),
    }),
    [rolar],
  );
  const aoMudarConteudo = useCallback(() => { if (rolarPendente.current) setTimeout(rolar, 50); }, [rolar]);

  useEffect(() => {
    // Fechar o teclado pela seta do Android não tira o foco do campo: garante a volta
    // da folha para a altura do conteúdo.
    const esconde = Keyboard.addListener('keyboardDidHide', () => {
      setTeclado(false);
      ref.current?.snapToIndex(0);
    });
    const mostra = Keyboard.addListener('keyboardDidShow', (e) => {
      setTeclado(true);
      if (e.endCoordinates.height < ALTURA_MINIMA_TECLADO && !reabriuTeclado.current) {
        // Na primeira vez que o teclado abre, o Android avisa a altura no meio da animação
        // (ex.: 32 em vez de 287) e a folha não sobe. Reabrir o teclado traz a altura certa.
        // Só uma vez por folha: teclado flutuante/dividido é baixo de verdade e entraria em laço.
        reabriuTeclado.current = true;
        const campo = TextInput.State.currentlyFocusedInput();
        campo?.blur();
        setTimeout(() => campo?.focus(), 120);
        return;
      }
      // Se o conteúdo não couber acima do teclado, rola até o botão Salvar.
      contexto.rolarAteOFim();
    });
    return () => {
      esconde.remove();
      mostra.remove();
    };
  }, [contexto]);

  // Trocar de folha (ex.: anotar -> secar) desmonta esta folha, mas a biblioteca ainda a
  // fecha com animação e só depois avisa onDismiss. Esse aviso atrasado não pode fechar
  // a folha nova: só avisa quem está montado.
  const montada = useRef(true);
  useEffect(() => () => { montada.current = false; }, []);
  const aoSumir = useCallback(() => { if (montada.current) fechar.current(); }, []);
  const fundo = useCallback(
    (p: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...p} disappearsOnIndex={-1} appearsOnIndex={0} pressBehavior="close" />
    ),
    [],
  );
  return (
    <BottomSheetModal
      ref={ref}
      enableDynamicSizing
      enablePanDownToClose
      stackBehavior={sobreposta ? 'push' : 'switch'}
      onDismiss={aoSumir}
      // Teclado aberto: a folha sobe só o quanto o teclado ocupa, mantém a altura do conteúdo
      // e fica logo acima dele; se não couber, o conteúdo rola. No Android 15+ a janela não
      // encolhe com o teclado (borda a borda), então quem move a folha é a biblioteca
      // (modo adjustPan dela, o mesmo do manifesto).
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustPan"
      topInset={insets.top}
      backgroundStyle={styles.fundo}
      handleIndicatorStyle={styles.grab}
      backdropComponent={fundo}
    >
      <BottomSheetScrollView
        ref={rolagem}
        onContentSizeChange={aoMudarConteudo}
        // Com o teclado aberto não precisa da folga da barra de gestos.
        contentContainerStyle={[styles.conteudo, { paddingBottom: 18 + (teclado ? 0 : insets.bottom) }]}
        keyboardShouldPersistTaps="handled"
      >
        <FolhaContexto.Provider value={contexto}>{children}</FolhaContexto.Provider>
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
};

export const estilosFolha = StyleSheet.create({
  quem: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  quemTxt: { flex: 1 },
  nome: { fontSize: 17, fontWeight: '800', color: colors.text.accent },
  sub: { fontSize: 13, color: colors.text.muted, marginTop: 1 },
  botao: {
    backgroundColor: colors.brand.primary,
    borderRadius: 13,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  botaoVermelho: { backgroundColor: colors.situacao.atencao },
  botaoVazado: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border.default },
  botaoOff: { opacity: 0.5 },
  botaoTxt: { fontSize: 16, fontWeight: '800', color: colors.text.accent },
  botaoTxtBranco: { color: colors.white },
  texto: { fontSize: 15, lineHeight: 22, color: colors.text.body, marginBottom: 6 },
  erro: { textAlign: 'center', fontSize: 13, color: colors.status.errorText, fontWeight: '700', marginTop: 8 },
  link: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  linkTxt: { fontSize: 14, fontWeight: '700', color: colors.status.errorText },
});

const styles = StyleSheet.create({
  fundo: { backgroundColor: colors.white, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  grab: { width: 34, height: 4, backgroundColor: colors.border.light },
  conteudo: { paddingHorizontal: 14 },
});
