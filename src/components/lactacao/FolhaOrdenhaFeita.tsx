import React, { useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import type { LinhaOrdenha } from '../../services/ordenhaListaService';
import type { EstadoEnvio } from '../../services/pendingOperationsService';
import { apagarOrdenha } from '../../services/lactacaoService';
import { normalizarDataHora } from '../../utils/lactacaoRegras';
import { formatarLitros } from '../../utils/numero';
import { EtiquetaBrinco } from './EtiquetaBrinco';
import { RisquinhoEnvio } from './RisquinhoEnvio';
import { FolhaBase, estilosFolha as s } from './FolhaBase';
import { FolhaConfirmar } from './FolhaConfirmar';

type Props = {
  linha: LinhaOrdenha;
  estadoEnvio: EstadoEnvio;
  onApagada: () => void;
  onFechar: () => void;
};

/** Mostra o que foi anotado no turno e deixa apagar (com confirmação). */
export const FolhaOrdenhaFeita: React.FC<Props> = ({ linha, estadoEnvio, onApagada, onFechar }) => {
  const { t } = useTranslation('lactacao');
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const trava = useRef(false);
  const feita = linha.ordenhaDoTurno;
  if (!feita) return null;

  const nome = linha.nome ?? linha.brinco;
  const litros = formatarLitros(feita.litros);
  const turno = t(feita.periodo === 'T' ? 'v2.turno.tarde' : 'v2.turno.manha');
  const hora = dayjs(new Date(normalizarDataHora(feita.dtOrdenha))).format('HH:mm');

  const apagar = async () => {
    if (trava.current) return;
    trava.current = true;
    setErro(null);
    try {
      await apagarOrdenha(feita.id);
      onApagada();
    } catch {
      setErro(t('v2.feita.erro'));
    } finally {
      trava.current = false;
    }
  };

  if (confirmando) {
    return (
      <FolhaConfirmar
        brinco={linha.brinco}
        titulo={t('v2.feita.apagarTitulo', { litros, nome })}
        texto={t('v2.feita.apagarTexto', { nome })}
        confirmar={t('v2.feita.apagarSim')}
        onConfirmar={apagar}
        onVoltar={() => { setErro(null); setConfirmando(false); }}
        erro={erro}
      />
    );
  }

  return (
    <FolhaBase onFechar={onFechar}>
      <View style={s.quem}>
        <EtiquetaBrinco brinco={linha.brinco} situacao="feita" tamanho="folha" />
        <View style={s.quemTxt}><Text style={s.nome}>{nome}</Text></View>
      </View>
      <View style={styles.feita}>
        <Text style={styles.feitaTxt}>{t('v2.feita.quando', { turno, litros, hora })}</Text>
        <RisquinhoEnvio estado={estadoEnvio} />
      </View>
      {feita.ocorrencia ? (
        <Text style={styles.ocorrencia}>{t('v2.feita.ocorrencia', { texto: feita.ocorrencia })}</Text>
      ) : null}
      <TouchableOpacity style={s.link} onPress={() => setConfirmando(true)} accessibilityRole="button">
        <Text style={s.linkTxt}>{t('v2.feita.apagar')}</Text>
      </TouchableOpacity>
    </FolhaBase>
  );
};

const styles = StyleSheet.create({
  feita: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    borderTopWidth: 1,
    borderTopColor: colors.border.default,
  },
  feitaTxt: { fontSize: 18, fontWeight: '800', color: colors.text.accent, flex: 1 },
  ocorrencia: { fontSize: 15, color: colors.text.muted, marginBottom: 6 },
});
