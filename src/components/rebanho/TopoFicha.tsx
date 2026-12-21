import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { diaLocal } from '../../utils/lactacaoRegras';
import { idadeTexto } from '../../utils/rebanhoRegras';
import type { Ficha } from '../../services/rebanhoService';
import { EtiquetaBrinco } from '../lactacao/EtiquetaBrinco';
import { IconeBaixa, IconeBalanca, IconeSeringa, IconeVoltar } from '../../icons/linha';

type Props = {
  ficha: Ficha;
  agora: Date;
  /** Esconde "Último de cada" (quando o histórico completo está aberto). */
  compacto?: boolean;
  onPesar: () => void;
  onMedicar: () => void;
  /** Animal ativo: dar baixa. */
  onBaixa: () => void;
  /** Animal inativo: reativar. */
  onReativar: () => void;
};

const dataCurta = (valor: string): string => {
  const [, m, d] = diaLocal(valor).split('-');
  return `${d}/${m}`;
};

const kg = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');

export const TopoFicha: React.FC<Props> = ({ ficha, agora, compacto, onPesar, onMedicar, onBaixa, onReativar }) => {
  const { t } = useTranslation('rebanho');
  const { animal } = ficha;
  const nome = animal.nome?.trim() || animal.brinco;
  const categoria = animal.maturidade
    ? animal.maturidade === 'B' && animal.sexo === 'F'
      ? t('v2.bezerra')
      : t(`maturity.${animal.maturidade}` as 'maturity.V')
    : null;
  const contexto = [categoria, animal.raca, idadeTexto(animal.dtNascimento, agora), animal.grupo]
    .filter(Boolean)
    .join(' · ');

  const semDado = t('v2.ficha.semDado');
  const peso =
    animal.ultimoPeso != null && animal.dtUltimoPeso
      ? `${kg(animal.ultimoPeso)} kg · ${dataCurta(animal.dtUltimoPeso)}`
      : semDado;
  const escore = ficha.ultimoEscore != null ? String(ficha.ultimoEscore) : semDado;
  const remedio = ficha.ultimoRemedio
    ? `${ficha.ultimoRemedio.nome} · ${dataCurta(ficha.ultimoRemedio.dt)}`
    : semDado;

  let retorno = semDado;
  let corRetorno: string = colors.text.accent;
  if (ficha.retorno) {
    const r = ficha.retorno;
    if (r.situacao === 'atrasado') {
      retorno = `${t('v2.ficha.retornoAtrasado')} · ${dataCurta(r.dt)}`;
      corRetorno = colors.situacao.atencao;
    } else if (r.situacao === 'hoje') {
      retorno = t('v2.ficha.retornoHoje');
      corRetorno = colors.situacao.falta;
    } else {
      retorno = dataCurta(r.dt);
    }
  }

  const linhas: { rotulo: string; valor: string; cor?: string }[] = [
    { rotulo: t('v2.ficha.peso'), valor: peso },
    { rotulo: t('v2.ficha.escore'), valor: escore },
    { rotulo: t('v2.ficha.remedio'), valor: remedio },
    { rotulo: t('v2.ficha.retorno'), valor: retorno, cor: corRetorno },
  ];

  return (
    <View>
      <View style={styles.quem}>
        <EtiquetaBrinco brinco={animal.brinco} situacao={animal.ativo ? 'feita' : 'neutra'} tamanho="folha" />
        <View style={styles.quemTexto}>
          <Text style={styles.nome} numberOfLines={1}>{nome}</Text>
          {contexto !== '' && <Text style={styles.contexto} numberOfLines={2}>{contexto}</Text>}
        </View>
      </View>

      <View style={styles.botoes}>
        {/* Animal inativo não recebe pesagem nem remédio: só reativar. */}
        <TouchableOpacity
          style={[styles.botao, !animal.ativo && styles.botaoOff]}
          onPress={onPesar}
          disabled={!animal.ativo}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityState={{ disabled: !animal.ativo }}
        >
          <IconeBalanca tamanho={26} cor={colors.text.accent} />
          <Text style={styles.botaoTxt}>{t('v2.acoes.pesar')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.botao, !animal.ativo && styles.botaoOff]}
          onPress={onMedicar}
          disabled={!animal.ativo}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityState={{ disabled: !animal.ativo }}
        >
          <IconeSeringa tamanho={26} cor={colors.text.accent} />
          <Text style={styles.botaoTxt}>{t('v2.acoes.medicar')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.botao}
          onPress={animal.ativo ? onBaixa : onReativar}
          activeOpacity={0.7}
          accessibilityRole="button"
        >
          {animal.ativo
            ? <IconeBaixa tamanho={26} cor={colors.text.accent} />
            : <IconeVoltar tamanho={26} cor={colors.text.accent} />}
          <Text style={styles.botaoTxt}>{animal.ativo ? t('v2.acoes.darBaixa') : t('v2.acoes.reativar')}</Text>
        </TouchableOpacity>
      </View>

      {!compacto && (
        <View>
          <Text style={styles.secao}>{t('v2.ultimoDeCada')}</Text>
          {linhas.map((l) => (
            <View key={l.rotulo} style={styles.linha}>
              <Text style={styles.rotulo}>{l.rotulo}</Text>
              <Text style={[styles.valor, l.cor ? { color: l.cor } : null]} numberOfLines={1}>{l.valor}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  quem: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  quemTexto: { flex: 1, minWidth: 0 },
  nome: { fontSize: 20, fontWeight: '800', color: colors.text.accent },
  contexto: { fontSize: 14, color: colors.text.muted, marginTop: 2 },
  botoes: { flexDirection: 'row', gap: 8, marginTop: 16 },
  botao: {
    flex: 1,
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.border.default,
    borderRadius: 14,
    paddingHorizontal: 4,
  },
  botaoOff: { opacity: 0.5 },
  botaoTxt: { fontSize: 14, fontWeight: '800', color: colors.text.accent },
  secao: { fontSize: 13, fontWeight: '800', color: colors.text.muted, letterSpacing: 0.4, marginTop: 20, marginBottom: 4 },
  linha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 44,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.default,
    gap: 12,
  },
  rotulo: { fontSize: 15, color: colors.text.muted },
  valor: { fontSize: 15, fontWeight: '800', color: colors.text.accent, flexShrink: 1 },
});
