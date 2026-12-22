import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { estilosFolha as s } from '../lactacao/FolhaBase';
import { dataCurta, quandoFoi } from './quandoFoi';

/** Topo da folha de um registro: ícone, o que foi e quando. */
export const TopoRegistro: React.FC<{ icone: React.ReactNode; titulo: string; dt?: string | null }> = ({ icone, titulo, dt }) => {
  const { t } = useTranslation('rebanho');
  const agora = new Date();
  const ha = dt ? quandoFoi(dt, agora) : null;
  return (
    <View style={s.quem}>
      <View style={p.icone}>{icone}</View>
      <View style={s.quemTxt}>
        <Text style={p.titulo} numberOfLines={2}>{titulo}</Text>
        {!!dt && (
          <Text style={p.quando}>{[dataCurta(dt, agora), ha && t(`v2.quando.${ha.chave}`, { n: ha.n })].filter(Boolean).join(' · ')}</Text>
        )}
      </View>
    </View>
  );
};

export const NumeroRegistro: React.FC<{ valor: string; unidade: string; apoio?: string | null }> = ({ valor, unidade, apoio }) => (
  <View style={p.numeroCaixa}>
    <Text style={p.numero} numberOfLines={1} adjustsFontSizeToFit>{valor || '—'} <Text style={p.unidade}>{valor ? unidade : ''}</Text></Text>
    {!!apoio && <Text style={p.apoio}>{apoio}</Text>}
  </View>
);

export const LinhaRegistro: React.FC<{ rotulo: string; valor: string; cor?: string }> = ({ rotulo, valor, cor }) => (
  <View style={p.linha}>
    <Text style={p.rotulo}>{rotulo}</Text>
    <Text style={[p.valor, cor ? { color: cor } : null]}>{valor}</Text>
  </View>
);

/** Corrigir é a ação comum; apagar fica menor e em vermelho, no fim. */
export const AcoesRegistro: React.FC<{ onCorrigir: () => void; onApagar: () => void }> = ({ onCorrigir, onApagar }) => {
  const { t } = useTranslation('rebanho');
  return (
    <>
      <TouchableOpacity style={[s.botao, { marginTop: 16 }]} onPress={onCorrigir} accessibilityRole="button">
        <Text style={s.botaoTxt}>{t('v2.registro.corrigir')}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={s.link} onPress={onApagar} accessibilityRole="button">
        <Text style={s.linkTxt}>{t('v2.registro.apagar')}</Text>
      </TouchableOpacity>
    </>
  );
};

/** Rodapé da correção: salvar e voltar para a leitura. */
export const SalvarRegistro: React.FC<{ ocupado: boolean; erro: string | null; onSalvar: () => void; onVoltar: () => void }> = ({
  ocupado, erro, onSalvar, onVoltar,
}) => {
  const { t } = useTranslation('rebanho');
  return (
    <>
      {erro ? <Text style={s.erro}>{erro}</Text> : null}
      <TouchableOpacity style={[s.botao, ocupado && s.botaoOff]} disabled={ocupado} onPress={onSalvar} accessibilityRole="button">
        <Text style={s.botaoTxt}>{t('v2.registro.salvar')}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={[s.botao, s.botaoVazado]} disabled={ocupado} onPress={onVoltar} accessibilityRole="button">
        <Text style={s.botaoTxt}>{t('v2.registro.voltar')}</Text>
      </TouchableOpacity>
    </>
  );
};

export const p = StyleSheet.create({
  icone: {
    width: 52, height: 52, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border.default,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white,
  },
  titulo: { fontSize: 20, fontWeight: '800', color: colors.text.accent },
  quando: { fontSize: 14, color: colors.text.muted, marginTop: 2 },
  numeroCaixa: { alignItems: 'center', paddingVertical: 10 },
  numero: { fontSize: 42, fontWeight: '800', color: colors.text.accent },
  unidade: { fontSize: 20, fontWeight: '700', color: colors.text.muted },
  apoio: { fontSize: 14, fontWeight: '700', color: colors.text.muted, marginTop: 2 },
  linha: {
    minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16,
    borderTopWidth: 1, borderTopColor: colors.border.default, paddingVertical: 8,
  },
  rotulo: { fontSize: 15, color: colors.text.muted },
  valor: { fontSize: 16, fontWeight: '800', color: colors.text.accent, flexShrink: 1, textAlign: 'right' },
  bloco: { borderTopWidth: 1, borderTopColor: colors.border.default, paddingVertical: 10, gap: 8 },
  blocoTopo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  campo: { marginTop: 10, marginBottom: 6, gap: 6 },
});
