import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { colors } from '../../styles/colors';

const ONDAS = [0, 1, 2];
const DURACAO = 2700;

/** Círculos que saem do centro e somem, um atrás do outro. `tamanho` é o do círculo do meio. */
export const Ondas: React.FC<{ tamanho: number }> = ({ tamanho }) => {
  const valores = useRef(ONDAS.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    const ciclos = valores.map(v =>
      Animated.loop(Animated.timing(v, { toValue: 1, duration: DURACAO, easing: Easing.out(Easing.quad), useNativeDriver: true })),
    );
    const esperas = ciclos.map((c, i) => setTimeout(() => c.start(), (i * DURACAO) / ONDAS.length));
    return () => {
      esperas.forEach(clearTimeout);
      ciclos.forEach(c => c.stop());
    };
  }, [valores]);
  return (
    <>
      {valores.map((v, i) => (
        <Animated.View
          key={ONDAS[i]}
          style={[
            styles.onda,
            { width: tamanho, height: tamanho, borderRadius: tamanho / 2 },
            {
              opacity: v.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.9, 0] }),
              transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.2] }) }],
            },
          ]}
        />
      ))}
    </>
  );
};

const styles = StyleSheet.create({
  onda: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: colors.brand.dark,
    backgroundColor: colors.brand.primaryLight,
  },
});
