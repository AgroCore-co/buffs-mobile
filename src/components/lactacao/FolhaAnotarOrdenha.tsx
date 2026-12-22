import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { IconeLua, IconeSol } from '../../icons/linha';
import type { LinhaOrdenha } from '../../services/ordenhaListaService';
import { getMediaBufala, registrarLactacaoApi } from '../../services/lactacaoService';
import { formatarLitros, lerNumero } from '../../utils/numero';
import {
  dataHoraRegistro, diaLocal, LIMITE_OCORRENCIA, turnoAtual, valorForaDoComum, type Turno,
} from '../../utils/lactacaoRegras';
import { DatePickerModal } from '../DatePickerModal';
import { CampoNumeroGrande } from './CampoNumeroGrande';
import { EtiquetaBrinco } from './EtiquetaBrinco';
import { FolhaBase, RolarAoAbrir, estilosFolha as s } from './FolhaBase';
import { LinhaOpcional } from './LinhaOpcional';
import { validarOrdenha } from './validacao';

type Props = {
  linha: LinhaOrdenha;
  propriedadeId: string;
  onSalvo: (id: string, litros: number) => void;
  onSecar: () => void;
  onFechar: () => void;
};

export const FolhaAnotarOrdenha: React.FC<Props> = ({
  linha, propriedadeId, onSalvo, onSecar, onFechar,
}) => {
  const { t } = useTranslation('lactacao');
  const [texto, setTexto] = useState('');
  const [turno, setTurno] = useState<Turno>(() => turnoAtual(new Date()));
  const [dia, setDia] = useState(() => diaLocal(new Date()));
  const [ocorrencia, setOcorrencia] = useState('');
  const [escrevendo, setEscrevendo] = useState(false);
  const [calendario, setCalendario] = useState(false);
  const [media, setMedia] = useState<{ media: number | null; qtdOrdenhas: number }>({
    media: null, qtdOrdenhas: 0,
  });
  const [estranho, setEstranho] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const trava = useRef(false);
  const campoRef = useRef<any>(null);

  useEffect(() => {
    let vivo = true;
    getMediaBufala(linha.idCiclo)
      .then((m) => { if (vivo) setMedia(m); })
      .catch(() => undefined);
    return () => { vivo = false; };
  }, [linha.idCiclo]);

  const nome = linha.nome ?? linha.brinco;
  const litrosDigitado = lerNumero(texto);
  const hoje = diaLocal(new Date());

  const partes = [
    linha.numeroCiclo != null ? t('v2.folha.parto', { n: linha.numeroCiclo }) : null,
    linha.diasLactacao != null ? t('v2.folha.diasLact', { count: linha.diasLactacao }) : null,
    media.media != null && media.qtdOrdenhas > 0
      ? t('v2.folha.media', { litros: formatarLitros(media.media) })
      : null,
  ].filter(Boolean);

  const mudarTexto = (v: string) => { setTexto(v); setErro(null); setEstranho(false); };

  const gravar = async (litros: number) => {
    if (trava.current) return;
    trava.current = true;
    setSalvando(true);
    try {
      const id = await registrarLactacaoApi({
        id_bufala: linha.idBufala,
        id_propriedade: propriedadeId,
        id_ciclo_lactacao: linha.idCiclo,
        qt_ordenha: litros,
        periodo: turno,
        ocorrencia: ocorrencia.trim(),
        dt_ordenha: dataHoraRegistro(dia, new Date()),
      });
      onSalvo(id, litros);
    } catch {
      setErro(t('v2.folha.erro.falhou'));
      trava.current = false;
      setSalvando(false);
    }
  };

  const salvar = () => {
    if (trava.current) return;
    const r = validarOrdenha(texto, ocorrencia);
    if (!r.ok) { setErro(t(`v2.folha.erro.${r.erro}`)); return; }
    if (valorForaDoComum(r.litros, media.media, media.qtdOrdenhas)) { setEstranho(true); return; }
    gravar(r.litros);
  };

  const rotuloDia = dia === hoje ? t('v2.folha.hoje') : dayjs(dia).format('DD/MM');

  return (
    <FolhaBase onFechar={onFechar}>
      <View style={s.quem}>
        <EtiquetaBrinco brinco={linha.brinco} situacao={linha.situacao === 'atencao' ? 'atencao' : 'falta'} tamanho="folha" />
        <View style={s.quemTxt}>
          <Text style={s.nome}>{nome}</Text>
          {partes.length > 0 && <Text style={s.sub}>{partes.join(' · ')}</Text>}
        </View>
      </View>

      <CampoNumeroGrande
        inputRef={campoRef}
        valor={texto}
        onMudar={mudarTexto}
        unidade={t('v2.folha.litrosUn')}
        dica={t('v2.folha.dica')}
      />

      <View style={styles.seg}>
        {(['M', 'T'] as Turno[]).map((tn) => {
          const on = turno === tn;
          const cor = on ? colors.text.accent : colors.text.muted;
          return (
            <TouchableOpacity
              key={tn}
              style={[styles.segItem, on && styles.segOn]}
              onPress={() => setTurno(tn)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              {tn === 'M' ? <IconeSol tamanho={20} cor={cor} /> : <IconeLua tamanho={20} cor={cor} />}
              <Text style={[styles.segTxt, { color: cor }]}>
                {t(tn === 'M' ? 'v2.turno.manha' : 'v2.turno.tarde')}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <LinhaOpcional rotulo={t('v2.folha.dia')} valor={rotuloDia} onPress={() => setCalendario(true)} />
      {escrevendo ? (
        <View style={styles.ocorrenciaBox}>
          <RolarAoAbrir />
          <Text style={styles.rotuloOc}>{t('v2.folha.diferente')}</Text>
          <BottomSheetTextInput
            style={styles.ocorrenciaInput}
            value={ocorrencia}
            onChangeText={setOcorrencia}
            maxLength={LIMITE_OCORRENCIA}
            placeholder={t('v2.folha.ocorrenciaPlaceholder')}
            placeholderTextColor={colors.text.placeholder}
            autoFocus
          />
          <Text style={styles.contador}>{ocorrencia.length}/{LIMITE_OCORRENCIA}</Text>
        </View>
      ) : (
        <LinhaOpcional
          rotulo={t('v2.folha.diferente')}
          valor={ocorrencia ? ocorrencia : t('v2.folha.escrever')}
          apagado={!ocorrencia}
          onPress={() => setEscrevendo(true)}
        />
      )}

      {erro ? <Text style={s.erro}>{erro}</Text> : null}

      {estranho && litrosDigitado != null ? (
        <View style={styles.aviso}>
          <RolarAoAbrir />
          <Text style={styles.avisoTxt}>
            {t('v2.folha.estranho.pergunta', {
              litros: formatarLitros(litrosDigitado),
              nome,
              media: formatarLitros(media.media ?? 0),
            })}
          </Text>
          <TouchableOpacity
            style={[s.botao, salvando && s.botaoOff]}
            disabled={salvando}
            onPress={() => gravar(litrosDigitado)}
            accessibilityRole="button"
          >
            <Text style={s.botaoTxt}>{t('v2.folha.estranho.sim')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.botao, s.botaoVazado]}
            onPress={() => { setEstranho(false); setTimeout(() => campoRef.current?.focus(), 50); }}
            accessibilityRole="button"
          >
            <Text style={s.botaoTxt}>{t('v2.folha.estranho.corrigir')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          style={[s.botao, salvando && s.botaoOff]}
          disabled={salvando}
          onPress={salvar}
          accessibilityRole="button"
        >
          <Text style={s.botaoTxt}>
            {salvando
              ? t('v2.folha.salvando')
              : litrosDigitado != null && litrosDigitado > 0
                ? t('v2.folha.salvarLitros', { litros: formatarLitros(litrosDigitado) })
                : t('v2.folha.salvar')}
          </Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity style={s.link} onPress={onSecar} accessibilityRole="button">
        <Text style={s.linkTxt}>{t('v2.folha.secarEsta')}</Text>
      </TouchableOpacity>

      <DatePickerModal
        visible={calendario}
        date={dia}
        onClose={() => setCalendario(false)}
        onSelectDate={(d) => setDia(diaLocal(d))}
      />
    </FolhaBase>
  );
};

const styles = StyleSheet.create({
  seg: {
    flexDirection: 'row',
    backgroundColor: colors.bg.input,
    borderRadius: 12,
    padding: 3,
    marginBottom: 8,
  },
  segItem: {
    flex: 1,
    minHeight: 48,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  segOn: { backgroundColor: colors.white, elevation: 2 },
  segTxt: { fontSize: 15, fontWeight: '700' },
  ocorrenciaBox: { borderTopWidth: 1, borderTopColor: colors.border.default, paddingVertical: 8 },
  rotuloOc: { fontSize: 15, color: colors.text.muted, marginBottom: 4, paddingHorizontal: 2 },
  ocorrenciaInput: {
    minHeight: 48,
    backgroundColor: colors.bg.input,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.text.accent,
  },
  contador: { alignSelf: 'flex-end', fontSize: 12, color: colors.text.muted, marginTop: 2 },
  aviso: { marginTop: 6 },
  avisoTxt: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.status.warningText,
    backgroundColor: colors.status.warningBg,
    borderRadius: 10,
    padding: 10,
    textAlign: 'center',
  },
});
