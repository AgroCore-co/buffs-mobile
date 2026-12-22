import React, { useRef, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { IconeSeringa } from '../../icons/linha';
import sanitarioService from '../../services/sanitarioService';
import { desfazerRegistro } from '../../services/manejoService';
import type { Remedio } from '../../services/rebanhoService';
import { diaLocal, meioDiaLocal } from '../../utils/lactacaoRegras';
import { diaDoRetorno, primeiroDiaRetorno, situacaoRetorno } from '../../utils/rebanhoRegras';
import { DatePickerModal } from '../DatePickerModal';
import { CampoNumeroGrande } from '../lactacao/CampoNumeroGrande';
import { FolhaBase } from '../lactacao/FolhaBase';
import { FolhaConfirmar } from '../lactacao/FolhaConfirmar';
import { LinhaOpcional } from '../lactacao/LinhaOpcional';
import { EscolhaEmLinha } from './EscolhaEmLinha';
import { estilosLida as e } from './estilosLida';
import { AcoesRegistro, LinhaRegistro, NumeroRegistro, p, SalvarRegistro, TopoRegistro } from './PecasRegistro';
import { dataCurta } from './quandoFoi';
import { numeroBR, unidadeTexto } from './registroTextos';
import { UNIDADES, validarDose } from './validacaoManejo';

type Props = {
  item: any;
  brinco: string;
  remedios: Remedio[];
  /** Corrigido ou apagado: atualiza a ficha e mostra o aviso. */
  onMudou: (aviso: string) => void;
  onFechar: () => void;
};

/** Um remédio do histórico: ver, corrigir ou apagar. */
export const FolhaRegistroRemedio: React.FC<Props> = ({ item, brinco, remedios, onMudou, onFechar }) => {
  const { t } = useTranslation('rebanho');
  const [modo, setModo] = useState<'ver' | 'corrigir' | 'apagar'>('ver');
  const [escolhendo, setEscolhendo] = useState(false);
  const [remedio, setRemedio] = useState<{ id: string | null; nome: string }>({ id: item.idMedicao ?? null, nome: item.nome_medicamento });
  const [doseTxt, setDoseTxt] = useState(numeroBR(item.dosagem, 2));
  const [unidade, setUnidade] = useState<string>(item.unidadeMedida ?? 'mL');
  const [doenca, setDoenca] = useState<string>(item.doenca ?? '');
  const retornoAtual: string | null = item.necessitaRetorno && item.dtRetorno ? diaLocal(item.dtRetorno) : null;
  const [retorno, setRetorno] = useState<string | null>(retornoAtual);
  const [calendario, setCalendario] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const trava = useRef(false);

  const salvar = async () => {
    if (trava.current) return;
    const dose = validarDose(doseTxt);
    if (!dose.ok) return setErro(t(dose.erro === 'vazio' ? 'v2.erroDose' : 'v2.erroDoseInvalida'));
    trava.current = true;
    setOcupado(true);
    try {
      await sanitarioService.update(item.idSanit, {
        ...(remedio.id ? { idMedicao: remedio.id } : {}),
        dosagem: dose.valor,
        unidadeMedida: unidade,
        ...(doenca.trim() !== (item.doenca ?? '') ? { doenca: doenca.trim() } : {}),
        // sem mudança no retorno, não mexe nele
        ...(retorno !== retornoAtual ? { necessitaRetorno: retorno != null, ...(retorno ? { dtRetorno: meioDiaLocal(retorno) } : {}) } : {}),
      });
      onMudou(t('v2.registro.corrigido'));
    } catch (err) {
      console.error('FolhaRegistroRemedio: salvar', err);
      setErro(t('v2.erroSalvar'));
      trava.current = false;
      setOcupado(false);
    }
  };

  if (modo === 'apagar') {
    return (
      <FolhaConfirmar
        brinco={brinco}
        titulo={t('v2.registro.apagarRemedio')}
        subtitulo={[item.nome_medicamento, item.dtAplicacao && dataCurta(item.dtAplicacao, new Date())].filter(Boolean).join(' · ')}
        texto={t('v2.registro.apagarTexto')}
        confirmar={t('v2.registro.apagarSim')}
        erro={erro}
        onVoltar={() => { setErro(null); setModo('ver'); }}
        onConfirmar={async () => {
          try {
            await desfazerRegistro('eventos_sanitarios', item.idSanit);
            onMudou(t('v2.registro.apagado'));
          } catch (err) {
            console.error('FolhaRegistroRemedio: apagar', err);
            setErro(t('v2.registro.erroApagar'));
          }
        }}
      />
    );
  }

  let textoRetorno: string = t('v2.registro.semRetorno');
  let corRetorno: string | undefined;
  if (retornoAtual) {
    const situacao = situacaoRetorno(retornoAtual, new Date());
    const data = dataCurta(retornoAtual, new Date());
    if (situacao === 'atrasado') {
      textoRetorno = `${t('v2.ficha.retornoAtrasado')} · ${data}`;
      corRetorno = colors.situacao.atencao;
    } else if (situacao === 'hoje') {
      textoRetorno = t('v2.ficha.retornoHoje');
      corRetorno = colors.situacao.falta;
    } else textoRetorno = data;
  }

  return (
    <FolhaBase onFechar={onFechar}>
      <TopoRegistro
        icone={<IconeSeringa tamanho={28} cor={colors.text.accent} />}
        titulo={modo === 'ver' ? item.nome_medicamento : t('v2.registro.corrigirRemedio')}
        dt={item.dtAplicacao}
      />
      {modo === 'ver' ? (
        <>
          <NumeroRegistro valor={numeroBR(item.dosagem, 2)} unidade={unidadeTexto(item.unidadeMedida)} />
          <LinhaRegistro rotulo={t('v2.registro.para')} valor={item.doenca || t('v2.registro.naoAnotado')} />
          <LinhaRegistro rotulo={t('v2.ficha.retorno')} valor={textoRetorno} cor={corRetorno} />
          {!!item.observacao && <LinhaRegistro rotulo={t('v2.registro.observacao')} valor={item.observacao} />}
          <AcoesRegistro onCorrigir={() => setModo('corrigir')} onApagar={() => setModo('apagar')} />
        </>
      ) : (
        <>
          <CampoNumeroGrande valor={doseTxt} onMudar={v => { setDoseTxt(v); setErro(null); }} unidade={unidadeTexto(unidade)} />
          <View style={{ height: 12 }} />
          <LinhaOpcional rotulo={t('v2.registro.remedio')} valor={remedio.nome} onPress={() => setEscolhendo(a => !a)} />
          {escolhendo && remedios.map(r => (
            <TouchableOpacity
              key={r.id}
              style={[e.opcao, r.id === remedio.id && e.opcaoOn]}
              onPress={() => { setRemedio({ id: r.id, nome: r.nome }); setEscolhendo(false); }}
              accessibilityRole="button"
              accessibilityState={{ selected: r.id === remedio.id }}
            >
              <Text style={e.opcaoTxt}>{r.nome}</Text>
            </TouchableOpacity>
          ))}
          <EscolhaEmLinha
            rotulo={t('v2.unidade')}
            opcoes={[
              ...(UNIDADES.some(u => u.toLowerCase() === unidade.toLowerCase()) ? [] : [{ valor: unidade, texto: unidadeTexto(unidade) }]),
              ...UNIDADES.map(u => ({ valor: u.toLowerCase() === unidade.toLowerCase() ? unidade : (u as string), texto: t(`v2.lida.unidades.${u}`) })),
            ]}
            atual={unidade}
            onMudar={setUnidade}
          />
          <View style={p.campo}>
            <Text style={p.rotulo}>{t('v2.registro.para')}</Text>
            <BottomSheetTextInput style={e.input} value={doenca} onChangeText={setDoenca} maxLength={80} />
          </View>
          <View style={p.campo}>
            <Text style={p.rotulo}>{t('v2.precisaVoltar')}</Text>
            <View style={e.linhaBotoes}>
              <TouchableOpacity style={[e.escolha, retorno == null && e.escolhaOn]} onPress={() => setRetorno(null)} accessibilityRole="button">
                <Text style={e.escolhaTxt}>{t('v2.nao')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[e.escolha, retorno != null && e.escolhaOn]} onPress={() => setCalendario(true)} accessibilityRole="button">
                <Text style={e.escolhaTxt}>{retorno ? dayjs(retorno).format('DD/MM/YYYY') : t('v2.dtRetorno')}</Text>
              </TouchableOpacity>
            </View>
          </View>
          <SalvarRegistro ocupado={ocupado} erro={erro} onSalvar={salvar} onVoltar={() => { setErro(null); setModo('ver'); }} />
          <DatePickerModal
            visible={calendario}
            onClose={() => setCalendario(false)}
            minDate={dayjs(primeiroDiaRetorno(new Date())).toDate()}
            onSelectDate={iso => setRetorno(diaDoRetorno(iso, new Date()))}
          />
        </>
      )}
    </FolhaBase>
  );
};
