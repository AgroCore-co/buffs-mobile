import React, { useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { EtiquetaBrinco } from '../lactacao/EtiquetaBrinco';
import { LinhaOpcional } from '../lactacao/LinhaOpcional';
import { FolhaBase, estilosFolha as s } from '../lactacao/FolhaBase';
import { DatePickerModal } from '../DatePickerModal';
import { darBaixa, type MotivoBaixa } from '../../services/manejoService';
import { dataBaixaValida } from './validacaoNovo';
import { DETALHE_BAIXA_MAX } from '../../utils/rebanhoRegras';

const MOTIVOS: MotivoBaixa[] = ['Morte', 'Venda', 'Abate', 'Descarte'];

type Props = {
  animal: { id: string; brinco: string; nome: string | null };
  onConfirmado: () => void;
  onFechar: () => void;
};

/** Confirmação de baixa: motivo em botões, quando (nunca no futuro), detalhe opcional. */
export const FolhaBaixa: React.FC<Props> = ({ animal, onConfirmado, onFechar }) => {
  const { t } = useTranslation('rebanho');
  const [motivo, setMotivo] = useState<MotivoBaixa>('Morte');
  const [data, setData] = useState(() => new Date());
  const [detalhe, setDetalhe] = useState('');
  const [pickerAberto, setPickerAberto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const trava = useRef(false);

  const ehHoje = dayjs(data).isSame(new Date(), 'day');

  const confirmar = async () => {
    if (trava.current) return;
    if (!dataBaixaValida(data, new Date())) return;
    trava.current = true;
    setOcupado(true);
    setErro(null);
    try {
      await darBaixa({ bufaloId: animal.id, motivo, detalhe, data });
      onConfirmado();
    } catch {
      setErro(t('v2.baixa.erro'));
      trava.current = false;
      setOcupado(false);
    }
  };

  return (
    <FolhaBase onFechar={onFechar}>
      <View style={s.quem}>
        <EtiquetaBrinco brinco={animal.brinco} situacao="atencao" tamanho="folha" />
        <View style={s.quemTxt}>
          <Text style={s.nome}>{t('v2.baixa.titulo', { em: animal.nome ?? animal.brinco })}</Text>
        </View>
      </View>

      <View style={styles.motivos}>
        {MOTIVOS.map(m => (
          <TouchableOpacity
            key={m}
            style={[styles.motivo, motivo === m && styles.motivoOn]}
            onPress={() => setMotivo(m)}
            accessibilityRole="button"
            accessibilityState={{ selected: motivo === m }}
          >
            <Text style={styles.motivoTxt}>{t(`v2.baixa.motivos.${m}`)}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <LinhaOpcional
        rotulo={t('v2.baixa.quando')}
        valor={ehHoje ? t('v2.baixa.hoje') : dayjs(data).format('DD/MM/YYYY')}
        onPress={() => setPickerAberto(true)}
      />
      <BottomSheetTextInput
        style={styles.input}
        value={detalhe}
        onChangeText={setDetalhe}
        placeholder={t('v2.baixa.detalhe')}
        placeholderTextColor={colors.text.placeholder}
        maxLength={DETALHE_BAIXA_MAX}
      />

      {erro ? <Text style={s.erro}>{erro}</Text> : null}
      <TouchableOpacity
        style={[s.botao, s.botaoVermelho, ocupado && s.botaoOff]}
        onPress={confirmar}
        disabled={ocupado}
        accessibilityRole="button"
      >
        <Text style={[s.botaoTxt, s.botaoTxtBranco]}>{ocupado ? t('v2.baixa.aguarde') : t('v2.baixa.sim')}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={[s.botao, s.botaoVazado]} onPress={onFechar} accessibilityRole="button">
        <Text style={s.botaoTxt}>{t('v2.baixa.voltar')}</Text>
      </TouchableOpacity>

      <DatePickerModal
        visible={pickerAberto}
        date={dayjs(data).format('YYYY-MM-DD')}
        maxDate={new Date()}
        onClose={() => setPickerAberto(false)}
        onSelectDate={iso => {
          const d = new Date(iso);
          // Nunca no futuro, mesmo que o seletor deixe passar.
          setData(dataBaixaValida(d, new Date()) ? d : new Date());
        }}
      />
    </FolhaBase>
  );
};

const styles = StyleSheet.create({
  motivos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  motivo: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 52,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border.default,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  motivoOn: { borderColor: colors.brand.dark, backgroundColor: colors.brand.primary },
  motivoTxt: { fontSize: 16, fontWeight: '800', color: colors.text.accent },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.text.accent,
    backgroundColor: colors.white,
    marginTop: 8,
  },
});
