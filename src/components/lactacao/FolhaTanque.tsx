import React, { useRef, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { IconeTanque } from '../../icons/linha';
import { colors } from '../../styles/colors';
import { registrarEstoqueApi } from '../../services/lactacaoService';
import { formatarLitros, lerNumero } from '../../utils/numero';
import { dataHoraRegistro, diaLocal } from '../../utils/lactacaoRegras';
import { DatePickerModal } from '../DatePickerModal';
import { CampoNumeroGrande } from './CampoNumeroGrande';
import { CampoObservacao } from './CampoObservacao';
import { FolhaBase, estilosFolha as s } from './FolhaBase';
import { LinhaOpcional } from './LinhaOpcional';
import { validarTanque } from './validacao';

type Props = {
  propriedadeId: string;
  ultimo: { quantidade: number; quando: string } | null;
  onSalvo: (id: string) => void;
  onFechar: () => void;
};

/** Leite no tanque: o número novo SUBSTITUI o anterior (é uma foto do tanque). */
export const FolhaTanque: React.FC<Props> = ({ propriedadeId, ultimo, onSalvo, onFechar }) => {
  const { t } = useTranslation('lactacao');
  const { user } = useAuth();
  const [texto, setTexto] = useState('');
  const [dia, setDia] = useState(() => diaLocal(new Date()));
  const [obs, setObs] = useState('');
  const [calendario, setCalendario] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const trava = useRef(false);

  const litros = lerNumero(texto);
  const hoje = diaLocal(new Date());
  const rotuloDia = dia === hoje ? t('v2.folha.hoje') : dayjs(dia).format('DD/MM');

  const salvar = async () => {
    if (trava.current) return;
    const r = validarTanque(texto, obs);
    if (!r.ok) { setErro(t(`v2.tanque.erro.${r.erro}`)); return; }
    const idUsuario = user?.id_usuario;
    if (!idUsuario) { setErro(t('v2.tanque.erro.semUsuario')); return; }
    trava.current = true;
    setSalvando(true);
    try {
      const id = await registrarEstoqueApi({
        id_propriedade: propriedadeId,
        id_usuario: idUsuario,
        quantidade: r.litros,
        dt_registro: dataHoraRegistro(dia, new Date()),
        observacao: obs.trim() || undefined,
      });
      onSalvo(id);
    } catch {
      setErro(t('v2.tanque.erro.falhou'));
      trava.current = false;
      setSalvando(false);
    }
  };

  return (
    <FolhaBase onFechar={onFechar}>
      <View style={s.quem}>
        <IconeTanque tamanho={28} cor={colors.text.accent} />
        <View style={s.quemTxt}>
          <Text style={s.nome}>{t('v2.tanque.titulo')}</Text>
          {ultimo && (
            <Text style={s.sub}>
              {t('v2.tanque.ultimo', { litros: formatarLitros(ultimo.quantidade), quando: ultimo.quando })}
            </Text>
          )}
        </View>
      </View>

      <CampoNumeroGrande
        valor={texto}
        onMudar={(v) => { setTexto(v); setErro(null); }}
        unidade={t('v2.folha.litrosUn')}
        dica={t('v2.tanque.dica')}
      />

      <LinhaOpcional rotulo={t('v2.folha.dia')} valor={rotuloDia} onPress={() => setCalendario(true)} />
      <CampoObservacao
        valor={obs}
        onMudar={(v) => { setObs(v); setErro(null); }}
        rotulo={t('v2.folha.diferente')}
        placeholder={t('v2.folha.ocorrenciaPlaceholder')}
      />

      {erro ? <Text style={s.erro}>{erro}</Text> : null}

      <TouchableOpacity
        style={[s.botao, salvando && s.botaoOff]}
        disabled={salvando}
        onPress={salvar}
        accessibilityRole="button"
      >
        <Text style={s.botaoTxt}>
          {salvando
            ? t('v2.folha.salvando')
            : litros != null && litros > 0
              ? t('v2.tanque.salvarLitros', { litros: formatarLitros(litros) })
              : t('v2.tanque.salvar')}
        </Text>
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
