import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { IconeCaminhao, IconeCheck, IconeX } from '../../icons/linha';
import { colors } from '../../styles/colors';
import type { Industria } from '../../services/lactacaoService';
import {
  escolherLaticiniosVisiveis, getUsoLaticinios, registrarColetaApi, type UsoLaticinio,
} from '../../services/coletaService';
import { dataHoraRegistro, diaLocal } from '../../utils/lactacaoRegras';
import { DatePickerModal } from '../DatePickerModal';
import { CampoNumeroGrande } from './CampoNumeroGrande';
import { CampoObservacao } from './CampoObservacao';
import { FolhaBase, estilosFolha as s } from './FolhaBase';
import { LinhaOpcional } from './LinhaOpcional';
import { TelaEscolherLaticinio } from './TelaEscolherLaticinio';
import { validarColeta } from './validacao';

type Props = {
  propriedadeId: string;
  industrias: Industria[];
  onSalvo: (id: string) => void;
  onFechar: () => void;
};

export const FolhaColeta: React.FC<Props> = ({ propriedadeId, industrias, onSalvo, onFechar }) => {
  const { t } = useTranslation('lactacao');
  const [usos, setUsos] = useState<UsoLaticinio[]>([]);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [todos, setTodos] = useState(false);
  const [texto, setTexto] = useState('');
  const [passou, setPassou] = useState<boolean | null>(null);
  const [dia, setDia] = useState(() => diaLocal(new Date()));
  const [obs, setObs] = useState('');
  const [calendario, setCalendario] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const trava = useRef(false);

  useEffect(() => {
    let vivo = true;
    getUsoLaticinios(propriedadeId, new Date())
      .then((u) => { if (vivo) setUsos(u); })
      .catch(() => undefined);
    return () => { vivo = false; };
  }, [propriedadeId]);

  const vis = useMemo(() => escolherLaticiniosVisiveis(industrias, usos), [industrias, usos]);
  const idMarcado = escolhido ?? vis.marcado;
  // Escolhido na tela "Ver todos" e fora dos 3 mais usados: aparece junto, marcado.
  const lista = useMemo(() => {
    if (!idMarcado || vis.visiveis.some((i) => i.id_industria === idMarcado)) return vis.visiveis;
    const extra = industrias.find((i) => i.id_industria === idMarcado);
    return extra ? [extra, ...vis.visiveis] : vis.visiveis;
  }, [vis, idMarcado, industrias]);

  const limpar = () => setErro(null);
  const hoje = diaLocal(new Date());
  const rotuloDia = dia === hoje ? t('v2.folha.hoje') : dayjs(dia).format('DD/MM');

  const salvar = async () => {
    if (trava.current) return;
    const r = validarColeta({ texto, idIndustria: idMarcado, passou, obs });
    if (!r.ok) { setErro(t(`v2.coleta.erro.${r.erro}`)); return; }
    trava.current = true;
    setSalvando(true);
    try {
      const id = await registrarColetaApi({
        idIndustria: r.idIndustria,
        idPropriedade: propriedadeId,
        resultadoTeste: r.passou,
        observacao: obs.trim() || undefined,
        quantidade: r.litros,
        dtColeta: dataHoraRegistro(dia, new Date()),
      });
      onSalvo(id);
    } catch {
      setErro(t('v2.coleta.erro.falhou'));
      trava.current = false;
      setSalvando(false);
    }
  };

  const botaoTeste = (valor: boolean, rotulo: string) => {
    const on = passou === valor;
    const cor = colors.text.accent;
    return (
      <TouchableOpacity
        key={String(valor)}
        style={[styles.teste, on && styles.testeOn]}
        onPress={() => { setPassou(valor); limpar(); }}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
      >
        {valor ? <IconeCheck tamanho={20} cor={cor} /> : <IconeX tamanho={20} cor={cor} />}
        <Text style={styles.testeTxt}>{rotulo}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <FolhaBase onFechar={onFechar}>
      <View style={s.quem}>
        <IconeCaminhao tamanho={28} cor={colors.text.accent} />
        <View style={s.quemTxt}>
          <Text style={s.nome}>{t('v2.coleta.titulo')}</Text>
        </View>
      </View>

      {!vis.esconderEscolha && (
        <View>
          {vis.verTodos && <Text style={styles.rotulo}>{t('v2.coleta.maisUsados')}</Text>}
          {lista.map((i) => {
            const on = i.id_industria === idMarcado;
            return (
              <TouchableOpacity
                key={i.id_industria}
                style={[styles.opcao, on && styles.opcaoOn]}
                onPress={() => { setEscolhido(i.id_industria); limpar(); }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={styles.opcaoTxt} numberOfLines={1}>{i.nome}</Text>
                <View style={[styles.radio, on && styles.radioOn]} />
              </TouchableOpacity>
            );
          })}
          {vis.verTodos && (
            <TouchableOpacity style={styles.verTodos} onPress={() => setTodos(true)} accessibilityRole="button">
              <Text style={styles.verTodosTxt}>{t('v2.coleta.verTodos', { count: industrias.length })} ›</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      <CampoNumeroGrande
        valor={texto}
        onMudar={(v) => { setTexto(v); limpar(); }}
        unidade={t('v2.folha.litrosUn')}
        dica={t('v2.coleta.dica')}
      />

      <View style={styles.dois}>
        {botaoTeste(true, t('v2.coleta.passou'))}
        {botaoTeste(false, t('v2.coleta.naoPassou'))}
      </View>

      <LinhaOpcional rotulo={t('v2.folha.dia')} valor={rotuloDia} onPress={() => setCalendario(true)} />
      <CampoObservacao
        valor={obs}
        onMudar={(v) => { setObs(v); limpar(); }}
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
        <Text style={s.botaoTxt}>{salvando ? t('v2.folha.salvando') : t('v2.coleta.salvar')}</Text>
      </TouchableOpacity>

      <DatePickerModal
        visible={calendario}
        date={dia}
        onClose={() => setCalendario(false)}
        onSelectDate={(d) => setDia(diaLocal(d))}
      />
      {todos && (
        <TelaEscolherLaticinio
          industrias={industrias}
          usos={usos}
          marcado={idMarcado}
          onEscolher={(id) => { setEscolhido(id); limpar(); setTodos(false); }}
          onVoltar={() => setTodos(false)}
        />
      )}
    </FolhaBase>
  );
};

const styles = StyleSheet.create({
  rotulo: { fontSize: 13, fontWeight: '800', color: colors.text.muted, marginBottom: 4 },
  opcao: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border.default,
    marginBottom: 6,
  },
  opcaoOn: { borderColor: colors.brand.primary, backgroundColor: colors.brand.warningFade },
  opcaoTxt: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text.accent },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.border.light },
  radioOn: { borderColor: colors.text.accent, backgroundColor: colors.brand.primary },
  verTodos: {
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.border.light,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  verTodosTxt: { fontSize: 15, fontWeight: '700', color: colors.text.accent },
  dois: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  teste: {
    flex: 1,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border.default,
  },
  testeOn: { borderColor: colors.brand.primary, backgroundColor: colors.brand.warningFade },
  testeTxt: { fontSize: 16, fontWeight: '800', color: colors.text.accent },
});
