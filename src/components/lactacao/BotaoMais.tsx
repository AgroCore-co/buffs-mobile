import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { IconeMais } from '../../icons/linha';

type Item = { chave: string; texto: string; icone: React.ReactNode };
type Props = { itens: Item[]; onEscolher: (chave: string) => void };

export const BotaoMais: React.FC<Props> = ({ itens, onEscolher }) => {
  const { t } = useTranslation('lactacao');
  const [aberto, setAberto] = useState(false);
  const giro = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(giro, { toValue: aberto ? 1 : 0, duration: 200, useNativeDriver: true }).start();
  }, [aberto, giro]);

  const rotacao = giro.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] });

  return (
    <>
      {aberto && <Pressable style={styles.fundo} onPress={() => setAberto(false)} accessibilityLabel={t('v2.botaoMais.fechar')} />}
      <View style={styles.area} pointerEvents="box-none">
        {aberto && (
          <View style={styles.itens}>
            {itens.map((it) => (
              <TouchableOpacity
                key={it.chave}
                style={styles.item}
                activeOpacity={0.8}
                onPress={() => { setAberto(false); onEscolher(it.chave); }}
                accessibilityRole="button"
              >
                <View style={styles.caixinha}><Text style={styles.itemTxt}>{it.texto}</Text></View>
                <View style={styles.circulo}>{it.icone}</View>
              </TouchableOpacity>
            ))}
          </View>
        )}
        <TouchableOpacity
          style={styles.fab}
          activeOpacity={0.85}
          onPress={() => setAberto((a) => !a)}
          accessibilityRole="button"
          accessibilityLabel={t(aberto ? 'v2.botaoMais.fechar' : 'v2.botaoMais.abrir')}
        >
          <Animated.View style={{ transform: [{ rotate: rotacao }] }}>
            <IconeMais tamanho={30} cor={colors.text.accent} />
          </Animated.View>
        </TouchableOpacity>
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  fundo: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay.modalLight, zIndex: 4 },
  area: { position: 'absolute', right: 16, bottom: 16, alignItems: 'flex-end', zIndex: 5 },
  itens: { gap: 12, alignItems: 'flex-end', marginBottom: 14 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56 },
  caixinha: { backgroundColor: colors.white, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 },
  itemTxt: { fontSize: 16, fontWeight: '700', color: colors.text.accent },
  circulo: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  fab: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
});
