import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { IconeBufalo, IconeCerca, IconeLapis } from '../../icons/linha';
import type { OndeEsta } from '../../services/ondeEstaService';
import { estilosFicha as s } from './estilosFicha';

type Props = {
  detalhes: any;
  lote: string | null;
  /** null enquanto procura; só mostra a linha se o lote tiver piquete no mapa. */
  onde: OndeEsta | null;
  onEditar: () => void;
  onTrocarLote: () => void;
  onVerMapa: () => void;
};

/** Onde o animal está e o cadastro dele. Só o que o topo da ficha ainda não diz. */
export const InformacoesAnimal: React.FC<Props> = ({ detalhes, lote, onde, onEditar, onTrocarLote, onVerMapa }) => {
  const { t } = useTranslation('rebanho');
  // o serviço devolve "Desconhecido(a)" quando não há registro
  const ou = (v?: string | null) => (v && !v.startsWith('Desconhecid') ? v : null);
  // nascimento é só o dia: não passa por fuso
  const dados = [
    { rotulo: t('v2.info.nascimento'), valor: detalhes.dtNascimento ? detalhes.dtNascimento.slice(0, 10).split('-').reverse().join('/') : null },
    { rotulo: t('v2.info.categoria'), valor: ou(detalhes.categoria) },
    { rotulo: t('v2.info.mae'), valor: ou(detalhes.maeNome) },
    { rotulo: t('v2.info.pai'), valor: ou(detalhes.paiNome) },
    { rotulo: t('v2.info.microchip'), valor: ou(detalhes.microchip) },
  ];
  const cheios = dados.filter(d => d.valor);
  const faltam = [
    ...(ou(detalhes.racaNome) ? [] : [t('v2.info.raca')]),
    ...dados.filter(d => !d.valor).map(d => d.rotulo),
  ];

  return (
    <View>
      <View style={s.quadro}>
        <TouchableOpacity style={s.linha} onPress={onTrocarLote} accessibilityRole="button">
          <IconeBufalo tamanho={26} cor={colors.text.accent} />
          <View style={s.meio}>
            <Text style={s.rotulo}>{t('v2.info.lote')}</Text>
            <Text style={s.forte} numberOfLines={1}>{lote ?? t('v2.info.semLote')}</Text>
          </View>
          <Text style={s.acao}>{t('v2.info.trocar')} ›</Text>
        </TouchableOpacity>
        {!!onde && onde.piquetes.length > 0 && (
          <TouchableOpacity style={[s.linha, s.divisa]} onPress={onVerMapa} accessibilityRole="button">
            <IconeCerca tamanho={26} cor={colors.text.accent} />
            <View style={s.meio}>
              <Text style={s.rotulo}>{t('v2.info.piquete')}</Text>
              <Text style={s.forte} numberOfLines={1}>{onde.atual?.nome ?? t('v2.mapa.semPiquete')}</Text>
            </View>
            <Text style={s.acao}>{t('v2.mapa.verNoMapa')} ›</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={s.quadro}>
        <View style={styles.titulo}>
          <Text style={s.forte}>{t('v2.info.cadastro')}</Text>
          <TouchableOpacity style={styles.editar} onPress={onEditar} accessibilityRole="button">
            <IconeLapis tamanho={18} cor={colors.text.accent} />
            <Text style={s.acao}>{t('v2.info.editar')}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.grade}>
          {cheios.map(d => (
            <View key={d.rotulo} style={styles.celula}>
              <Text style={s.rotulo}>{d.rotulo}</Text>
              <Text style={styles.valor} numberOfLines={1}>{d.valor}</Text>
            </View>
          ))}
        </View>
        {faltam.length > 0 && (
          <Text style={styles.faltam}>{t('v2.info.semRegistro', { campos: faltam.join(', ') })}</Text>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  titulo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  editar: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 16 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', paddingBottom: 4 },
  celula: { width: '50%', paddingRight: 8, paddingBottom: 12 },
  valor: { fontSize: 15, fontWeight: '800', color: colors.text.accent, marginTop: 1 },
  faltam: { fontSize: 13, color: colors.text.muted, paddingBottom: 14 },
});
