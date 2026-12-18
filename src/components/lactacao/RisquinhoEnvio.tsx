import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { colors } from '../../styles/colors';
import { IconeAlerta, IconeCheck, IconeRelogio } from '../../icons/linha';
import type { EstadoEnvio } from '../../services/pendingOperationsService';

type Props = { estado: EstadoEnvio; onTentarDeNovo?: () => void; tamanho?: number };

export const RisquinhoEnvio: React.FC<Props> = ({ estado, onTentarDeNovo, tamanho = 16 }) => {
  if (estado === 'falhou') {
    return (
      <TouchableOpacity
        onPress={onTentarDeNovo}
        hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}
        accessibilityRole="button"
      >
        <IconeAlerta tamanho={tamanho + 2} cor={colors.envio.falhou} />
      </TouchableOpacity>
    );
  }
  if (estado === 'enviado') {
    const t = tamanho * 0.85;
    return (
      <View style={[styles.duplo, { width: t * 1.5, height: t }]}>
        <View style={styles.pos0}><IconeCheck tamanho={t} cor={colors.envio.enviado} /></View>
        <View style={[styles.pos0, { left: t * 0.5 }]}>
          <IconeCheck tamanho={t} cor={colors.envio.enviado} />
        </View>
      </View>
    );
  }
  return <IconeRelogio tamanho={tamanho} cor={colors.envio.pendente} />;
};

const styles = StyleSheet.create({
  duplo: { position: 'relative' },
  pos0: { position: 'absolute', left: 0, top: 0 },
});
