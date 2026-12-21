import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import type { LinhaOrdenha } from '../../services/ordenhaListaService';
import { EtiquetaBrinco } from './EtiquetaBrinco';
import { FolhaBase, estilosFolha as s } from './FolhaBase';

type Props = { linha: LinhaOrdenha; onFechar: () => void };

// Parto e secagem são datas sem hora: vale o dia escrito, como na lista (textos.ts).
const data = (d: string | null, vazio: string) =>
  d ? dayjs(d.slice(0, 10)).format('DD/MM/YYYY') : vazio;

/** Folha só de leitura de uma búfala seca. */
export const FolhaSeca: React.FC<Props> = ({ linha, onFechar }) => {
  const { t } = useTranslation('lactacao');
  const vazio = t('v2.seca.semData');
  return (
    <FolhaBase onFechar={onFechar}>
      <View style={s.quem}>
        <EtiquetaBrinco brinco={linha.brinco} situacao="neutra" tamanho="folha" />
        <View style={s.quemTxt}>
          <Text style={s.nome}>{linha.nome ?? linha.brinco}</Text>
          {linha.diasLactacao != null && (
            <Text style={s.sub}>{t('v2.seca.secouCom', { count: linha.diasLactacao })}</Text>
          )}
        </View>
      </View>
      <View style={styles.linha}>
        <Text style={styles.rotulo}>{t('v2.seca.parto')}</Text>
        <Text style={styles.valor}>{data(linha.dtParto, vazio)}</Text>
      </View>
      <View style={styles.linha}>
        <Text style={styles.rotulo}>{t('v2.seca.secagem')}</Text>
        <Text style={styles.valor}>{data(linha.dtSecagemReal, vazio)}</Text>
      </View>
    </FolhaBase>
  );
};

const styles = StyleSheet.create({
  linha: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    borderTopWidth: 1,
    borderTopColor: colors.border.default,
  },
  rotulo: { fontSize: 15, color: colors.text.muted },
  valor: { fontSize: 15, fontWeight: '800', color: colors.text.accent },
});
