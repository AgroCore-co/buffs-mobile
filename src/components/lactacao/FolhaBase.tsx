import React, { useCallback, useEffect, useRef } from 'react';
import { Keyboard, StyleSheet } from 'react-native';
import BottomSheet, { BottomSheetBackdrop, BottomSheetView, type BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../styles/colors';

type Props = { onFechar: () => void; children: React.ReactNode };

/** Moldura comum das folhas da búfala: altura pelo conteúdo, fecha ao arrastar ou tocar fora. */
export const FolhaBase: React.FC<Props> = ({ onFechar, children }) => {
  const ref = useRef<BottomSheet>(null);
  const insets = useSafeAreaInsets();
  // Fechar o teclado pela seta do Android não tira o foco do campo: a folha voltaria
  // a ficar esticada até o topo. Volta para a altura do conteúdo.
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidHide', () => ref.current?.snapToIndex(0));
    return () => sub.remove();
  }, []);
  const aoMudar = useCallback((i: number) => { if (i === -1) onFechar(); }, [onFechar]);
  const fundo = useCallback(
    (p: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...p} disappearsOnIndex={-1} appearsOnIndex={0} pressBehavior="close" />
    ),
    [],
  );
  return (
    <BottomSheet
      ref={ref}
      index={0}
      enableDynamicSizing
      enablePanDownToClose
      onChange={aoMudar}
      // Com o teclado aberto a folha ocupa a altura toda: o botão Salvar fica à vista.
      // O manifesto usa adjustPan, então o modo da folha precisa ser o mesmo.
      keyboardBehavior="fillParent"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustPan"
      topInset={insets.top}
      backgroundStyle={styles.fundo}
      handleIndicatorStyle={styles.grab}
      backdropComponent={fundo}
    >
      <BottomSheetView style={styles.conteudo}>{children}</BottomSheetView>
    </BottomSheet>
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
  conteudo: { paddingHorizontal: 14, paddingBottom: 18 },
});
