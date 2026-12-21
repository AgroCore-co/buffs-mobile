import React, { useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { EtiquetaBrinco } from '../lactacao/EtiquetaBrinco';
import { CampoNumeroGrande } from '../lactacao/CampoNumeroGrande';
import { FolhaBase, estilosFolha as s } from '../lactacao/FolhaBase';
import { DatePickerModal } from '../DatePickerModal';
import { cumprirRetorno, encerrarRetorno } from '../../services/manejoService';
import type { LinhaRetorno } from '../../services/rebanhoService';
import { validarDose } from './validacaoManejo';
import { diaDoRetorno, primeiroDiaRetorno } from '../../utils/rebanhoRegras';

export type RetornoSalvo =
  | { tipo: 'aplicado'; idNovo: string; dose: number }
  | { tipo: 'curou' };

type Props = {
  retorno: LinhaRetorno;
  propriedadeId: string;
  onSalvo: (r: RetornoSalvo) => void;
  onFechar: () => void;
};

const fmt = (n: number) => String(n).replace('.', ',');

/** Retorno de um animal: remédio e dose da primeira vez, "Precisa voltar de novo?", Aplicado ou curou. */
export const FolhaRetorno: React.FC<Props> = ({ retorno, propriedadeId, onSalvo, onFechar }) => {
  const { t } = useTranslation('rebanho');
  const [doseTxt, setDoseTxt] = useState(fmt(retorno.dosagem));
  const [novoRetorno, setNovoRetorno] = useState<string | null>(null);
  const [pickerAberto, setPickerAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  // Trava de toque duplo: o estado só muda no próximo desenho, a ref muda na hora.
  const trava = useRef(false);
  const [erro, setErro] = useState<string | null>(null);

  const dose = validarDose(doseTxt);
  const animal = retorno.bufalo;

  const falhou = () => {
    setErro(t('v2.erroSalvar'));
    trava.current = false;
    setSalvando(false);
  };

  const aplicar = async () => {
    if (trava.current) return;
    if (!dose.ok) return setErro(t(dose.erro === 'vazio' ? 'v2.erroDose' : 'v2.erroDoseInvalida'));
    trava.current = true;
    setSalvando(true);
    try {
      const idNovo = await cumprirRetorno({
        idRegistroAntigo: retorno.idRegistro,
        nova: {
          propriedadeId,
          bufaloId: animal.id,
          idMedicao: retorno.idMedicao,
          dosagem: dose.valor,
          unidade: retorno.unidade,
          doenca: retorno.doenca ?? undefined,
          dtRetorno: novoRetorno,
          quando: new Date(),
        },
      });
      onSalvo({ tipo: 'aplicado', idNovo, dose: dose.valor });
    } catch {
      falhou();
    }
  };

  const curou = async () => {
    if (trava.current) return;
    trava.current = true;
    setSalvando(true);
    try {
      await encerrarRetorno(retorno.idRegistro);
      onSalvo({ tipo: 'curou' });
    } catch {
      falhou();
    }
  };

  return (
    <FolhaBase onFechar={onFechar}>
      <View style={s.quem}>
        <EtiquetaBrinco brinco={animal.brinco} situacao="neutra" tamanho="folha" />
        <View style={s.quemTxt}>
          <Text style={s.nome}>{animal.nome ?? animal.brinco}</Text>
          <Text style={s.sub}>{[retorno.doenca, retorno.remedio].filter(Boolean).join(' · ')}</Text>
        </View>
      </View>

      <Text style={styles.rotulo}>{t('v2.retornos.primeiraVez')}</Text>
      <CampoNumeroGrande valor={doseTxt} onMudar={v => { setDoseTxt(v); setErro(null); }} unidade={retorno.unidade} />

      <View style={styles.voltar}>
        <Text style={styles.rotulo}>{t('v2.precisaVoltarDeNovo')}</Text>
        <View style={styles.escolhas}>
          <TouchableOpacity style={[styles.escolha, novoRetorno == null && styles.escolhaOn]} onPress={() => setNovoRetorno(null)} accessibilityRole="button">
            <Text style={styles.escolhaTxt}>{t('v2.nao')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.escolha, novoRetorno != null && styles.escolhaOn]} onPress={() => setPickerAberto(true)} accessibilityRole="button">
            <Text style={styles.escolhaTxt}>{novoRetorno ? dayjs(novoRetorno).format('DD/MM/YYYY') : t('v2.dtRetorno')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <TouchableOpacity style={[s.botao, salvando && s.botaoOff]} disabled={salvando} onPress={aplicar} accessibilityRole="button">
        <Text style={s.botaoTxt}>
          {t('v2.aplicado', { valor: dose.ok ? `${fmt(dose.valor)} ${retorno.unidade}` : retorno.unidade })}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity style={s.link} disabled={salvando} onPress={curou} accessibilityRole="button">
        <Text style={[s.linkTxt, styles.linkNeutro]}>{t('v2.curou')}</Text>
      </TouchableOpacity>
      {erro ? <Text style={s.erro}>{erro}</Text> : null}

      <DatePickerModal
        visible={pickerAberto}
        onClose={() => setPickerAberto(false)}
        minDate={dayjs(primeiroDiaRetorno(new Date())).toDate()}
        onSelectDate={iso => setNovoRetorno(diaDoRetorno(iso, new Date()))}
      />
    </FolhaBase>
  );
};

const styles = StyleSheet.create({
  rotulo: { fontSize: 15, color: colors.text.muted, marginTop: 6, marginBottom: 6 },
  linkNeutro: { color: colors.text.muted },
  voltar: { marginBottom: 6 },
  escolhas: { flexDirection: 'row', gap: 8 },
  escolha: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border.default,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  escolhaOn: { borderColor: colors.brand.dark, backgroundColor: colors.brand.primary },
  escolhaTxt: { fontSize: 15, fontWeight: '800', color: colors.text.accent },
});
