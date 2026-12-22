import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { EtiquetaBrinco } from '../lactacao/EtiquetaBrinco';
import { CampoNumeroGrande } from '../lactacao/CampoNumeroGrande';
import { LinhaOpcional } from '../lactacao/LinhaOpcional';
import { FolhaBase, estilosFolha as s } from '../lactacao/FolhaBase';
import { DatePickerModal } from '../DatePickerModal';
import { registrarJunto, registrarMedicacao } from '../../services/manejoService';
import type { Aviso, LinhaAnimal, Remedio } from '../../services/rebanhoService';
import { calcularDose, diaDoRetorno, primeiroDiaRetorno, textoConta } from '../../utils/rebanhoRegras';
import { AvisosAnimal } from './AvisosAnimal';
import type { PesagemPendente } from './FolhaPesar';
import { validarDose, UNIDADES, quandoDoDia } from './validacaoManejo';
import { LinhaDia } from './LinhaDia';
import { EscolhaEmLinha } from './EscolhaEmLinha';

type Props = {
  animal: LinhaAnimal;
  propriedadeId: string;
  /** Remédio já escolhido; `null` mostra a escolha ("mais usados" + "Ver todos"). */
  remedio: Remedio | null;
  /** Todos os remédios da fazenda (de `listarRemedios`), mais usados primeiro. */
  remedios: Remedio[];
  /** Peso para a conta da dose: último peso, ou o digitado no fluxo "medicar junto". */
  pesoAgora: number | null;
  avisos?: Aviso[];
  /** Aviso da lida acima da folha (ex.: "Já registrado nesta lida", "Não está na lista"). */
  nota?: string;
  /** Na ficha do animal: deixa escolher o dia e, sem dose cadastrada, a unidade. */
  comOpcoes?: boolean;
  /** Fluxo "medicar junto": a pesagem ainda não gravada; grava as duas com registrarJunto. */
  pesagemPendente?: PesagemPendente;
  onSalvo: (r: { idMedicacao: string; dose: number; idPesagem?: string }) => void;
  /** Só na lida: "Este não vai receber agora". */
  onNaoRecebe?: () => void;
  onFechar: () => void;
};

const TOP = 3;
const fmt = (n: number) => String(n).replace('.', ',');

/** Medicação de um animal: conta da dose à vista, número já preenchido, "Precisa voltar?". */
export const FolhaMedicar: React.FC<Props> = ({
  animal, propriedadeId, remedio, remedios, pesoAgora, avisos, nota, comOpcoes, pesagemPendente, onSalvo, onNaoRecebe, onFechar,
}) => {
  const { t } = useTranslation('rebanho');
  const [escolhido, setEscolhido] = useState<Remedio | null>(remedio);
  const [trocando, setTrocando] = useState(remedio == null);
  const [verTodos, setVerTodos] = useState(false);
  const [doseTxt, setDoseTxt] = useState(() => {
    const d = remedio?.regra ? calcularDose(remedio.regra, pesoAgora) : null;
    return d == null ? '' : fmt(d);
  });
  const [doenca, setDoenca] = useState('');
  const [dia, setDia] = useState<string | null>(null);
  const [unidadeLivre, setUnidadeLivre] = useState<string>('mL');
  const [retorno, setRetorno] = useState<string | null>(null);
  const [pickerAberto, setPickerAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  // Trava de toque duplo: o estado só muda no próximo desenho, a ref muda na hora.
  const trava = useRef(false);
  const [erro, setErro] = useState<string | null>(null);

  const escolher = (r: Remedio) => {
    setEscolhido(r);
    setTrocando(false);
    const d = r.regra ? calcularDose(r.regra, pesoAgora) : null;
    setDoseTxt(d == null ? '' : fmt(d));
    setErro(null);
  };

  const unidade = escolhido?.regra?.unidade ?? unidadeLivre;
  const dose = validarDose(doseTxt);
  const conta = useMemo(
    () => (escolhido?.regra && pesoAgora != null ? textoConta(escolhido.regra, pesoAgora) : null),
    [escolhido, pesoAgora],
  );
  const lista = verTodos ? remedios : remedios.slice(0, TOP);

  const salvar = async () => {
    if (trava.current) return;
    if (!escolhido) return setErro(t('v2.erroRemedio'));
    if (!dose.ok) return setErro(t(dose.erro === 'vazio' ? 'v2.erroDose' : 'v2.erroDoseInvalida'));
    trava.current = true;
    setSalvando(true);
    const quando = quandoDoDia(dia, new Date());
    const medicacao = {
      propriedadeId, bufaloId: animal.id, idMedicao: escolhido.id, dosagem: dose.valor, unidade,
      doenca: doenca.trim() || undefined, dtRetorno: retorno, quando,
    };
    try {
      if (pesagemPendente) {
        const r = await registrarJunto({
          pesagem: { propriedadeId, bufaloId: animal.id, ...pesagemPendente, quando },
          medicacao,
        });
        onSalvo({ idMedicacao: r.idMedicacao, idPesagem: r.idPesagem, dose: dose.valor });
      } else {
        const idMedicacao = await registrarMedicacao(medicacao);
        onSalvo({ idMedicacao, dose: dose.valor });
      }
    } catch {
      setErro(t('v2.erroSalvar'));
      trava.current = false;
      setSalvando(false);
    }
  };

  return (
    <FolhaBase onFechar={onFechar}>
      <View style={s.quem}>
        <EtiquetaBrinco brinco={animal.brinco} situacao="neutra" tamanho="folha" />
        <View style={s.quemTxt}>
          <Text style={s.nome}>{animal.nome ?? animal.brinco}</Text>
          {escolhido && !trocando ? <Text style={s.sub}>{escolhido.nome}</Text> : null}
        </View>
      </View>
      {avisos ? <AvisosAnimal avisos={avisos} /> : null}
      {nota ? <Text style={styles.nota}>{nota}</Text> : null}

      {trocando ? (
        <View>
          <Text style={styles.rotulo}>{verTodos ? t('v2.qualRemedio') : t('v2.maisUsados')}</Text>
          {lista.length === 0 && <Text style={s.texto}>{t('v2.semRemedios')}</Text>}
          {lista.map(r => (
            <TouchableOpacity key={r.id} style={styles.opcao} onPress={() => escolher(r)} accessibilityRole="button">
              <Text style={styles.opcaoTxt}>{r.nome}</Text>
            </TouchableOpacity>
          ))}
          {!verTodos && remedios.length > TOP && (
            <TouchableOpacity style={s.link} onPress={() => setVerTodos(true)}>
              <Text style={[s.linkTxt, styles.linkNeutro]}>{t('v2.verTodos')}</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <>
          {conta ? <Text style={styles.conta}>{conta}</Text> : null}
          <CampoNumeroGrande valor={doseTxt} onMudar={v => { setDoseTxt(v); setErro(null); }} unidade={unidade} />

          <Text style={styles.rotulo}>{t('v2.doenca')}</Text>
          <BottomSheetTextInput
            style={styles.input}
            value={doenca}
            onChangeText={setDoenca}
            placeholder={t('v2.doenca')}
            placeholderTextColor={colors.text.placeholder}
            maxLength={80}
          />

          <View style={styles.voltar}>
            <Text style={styles.voltarRotulo}>{t('v2.precisaVoltar')}</Text>
            <View style={styles.escolhas}>
              <TouchableOpacity style={[styles.escolha, retorno == null && styles.escolhaOn]} onPress={() => setRetorno(null)} accessibilityRole="button">
                <Text style={styles.escolhaTxt}>{t('v2.nao')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.escolha, retorno != null && styles.escolhaOn]} onPress={() => setPickerAberto(true)} accessibilityRole="button">
                <Text style={styles.escolhaTxt}>{retorno ? dayjs(retorno).format('DD/MM/YYYY') : t('v2.dtRetorno')}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {comOpcoes && <LinhaDia dia={dia} onMudar={setDia} />}
          {comOpcoes && !escolhido?.regra && (
            <EscolhaEmLinha
              rotulo={t('v2.unidade')}
              opcoes={UNIDADES.map(u => ({ valor: u, texto: t(`v2.lida.unidades.${u}`) }))}
              atual={unidadeLivre}
              onMudar={setUnidadeLivre}
            />
          )}
          <LinhaOpcional rotulo={t('v2.trocarRemedio')} valor="" onPress={() => { setTrocando(true); setVerTodos(false); }} apagado />

          <TouchableOpacity style={[s.botao, salvando && s.botaoOff]} disabled={salvando} onPress={salvar} accessibilityRole="button">
            <Text style={s.botaoTxt}>
              {t('v2.aplicado', { valor: dose.ok ? `${fmt(dose.valor)} ${unidade}` : unidade })}
            </Text>
          </TouchableOpacity>
          {onNaoRecebe ? (
            <TouchableOpacity style={s.link} onPress={onNaoRecebe}>
              <Text style={[s.linkTxt, styles.linkNeutro]}>{t('v2.naoVaiReceber')}</Text>
            </TouchableOpacity>
          ) : null}
        </>
      )}
      {erro ? <Text style={s.erro}>{erro}</Text> : null}

      <DatePickerModal
        visible={pickerAberto}
        onClose={() => setPickerAberto(false)}
        minDate={dayjs(primeiroDiaRetorno(new Date())).toDate()}
        onSelectDate={iso => setRetorno(diaDoRetorno(iso, new Date()))}
      />
    </FolhaBase>
  );
};

const styles = StyleSheet.create({
  nota: { fontSize: 14, fontWeight: '700', color: colors.status.warningText, marginBottom: 8 },
  rotulo: { fontSize: 15, color: colors.text.muted, marginTop: 6, marginBottom: 6 },
  opcao: {
    minHeight: 52,
    justifyContent: 'center',
    paddingHorizontal: 14,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border.default,
    backgroundColor: colors.white,
  },
  opcaoTxt: { fontSize: 16, fontWeight: '800', color: colors.text.accent },
  linkNeutro: { color: colors.text.muted },
  conta: { textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.text.muted, marginTop: 4 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 15,
    color: colors.text.accent,
    marginBottom: 6,
  },
  voltar: { marginBottom: 6 },
  voltarRotulo: { fontSize: 15, color: colors.text.muted, marginBottom: 6 },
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
