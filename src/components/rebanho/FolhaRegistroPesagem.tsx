import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { IconeBalanca } from '../../icons/linha';
import zootecnicoService from '../../services/zootecnicoService';
import { desfazerRegistro } from '../../services/manejoService';
import { pesagemAnterior } from '../../services/rebanhoService';
import { CampoNumeroGrande } from '../lactacao/CampoNumeroGrande';
import { FolhaBase } from '../lactacao/FolhaBase';
import { FolhaConfirmar } from '../lactacao/FolhaConfirmar';
import { EscalaEscore } from './EscalaEscore';
import { EscolhaEmLinha } from './EscolhaEmLinha';
import { estilosLida as e } from './estilosLida';
import { AcoesRegistro, LinhaRegistro, NumeroRegistro, p, SalvarRegistro, TopoRegistro } from './PecasRegistro';
import { dataCurta } from './quandoFoi';
import { numeroBR } from './registroTextos';
import { diferencaDoUltimo, TIPOS_PESAGEM, validarPeso } from './validacaoManejo';

type Props = {
  item: any;
  bufaloId: string;
  brinco: string;
  /** Corrigido ou apagado: atualiza a ficha e mostra o aviso. */
  onMudou: (aviso: string) => void;
  onFechar: () => void;
};

const EXTRAS = [['corPelagem', 'pelagem'], ['formatoChifre', 'chifre'], ['porteCorporal', 'porte']] as const;

/** Uma pesagem do histórico: ver, corrigir ou apagar. */
export const FolhaRegistroPesagem: React.FC<Props> = ({ item, bufaloId, brinco, onMudou, onFechar }) => {
  const { t } = useTranslation('rebanho');
  const [modo, setModo] = useState<'ver' | 'corrigir' | 'apagar'>('ver');
  const [anterior, setAnterior] = useState<{ peso: number; dt: string } | null>(null);
  const escoreAtual = item.condicaoCorporal == null || item.condicaoCorporal === '' ? null : Number(item.condicaoCorporal);
  const [pesoTxt, setPesoTxt] = useState(numeroBR(item.peso, 2));
  const [escore, setEscore] = useState<number | null>(escoreAtual);
  const [tipo, setTipo] = useState<string>(item.tipoPesagem ?? '');
  const [extras, setExtras] = useState<Record<string, string>>(() => Object.fromEntries(EXTRAS.map(([k]) => [k, item[k] ?? ''])));
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const trava = useRef(false);

  useEffect(() => {
    let vale = true;
    if (item.dtRegistro) {
      pesagemAnterior(bufaloId, item.dtRegistro)
        .then(a => { if (vale) setAnterior(a); })
        .catch(err => console.error('FolhaRegistroPesagem: pesagem anterior', err));
    }
    return () => { vale = false; };
  }, [bufaloId, item.dtRegistro]);

  const textoDiferenca = (peso: number | null) => {
    if (peso == null || !anterior) return null;
    const dif = diferencaDoUltimo(peso, anterior.peso) as number;
    return t('v2.registro.desde', { kg: `${dif >= 0 ? '+' : '−'}${numeroBR(Math.abs(dif))}`, data: dataCurta(anterior.dt, new Date()) });
  };

  const nomeTipo = (v: string) => ((TIPOS_PESAGEM as readonly string[]).includes(v) ? t(`v2.tiposPesagem.${v as (typeof TIPOS_PESAGEM)[number]}`) : v);

  const salvar = async () => {
    if (trava.current) return;
    const peso = validarPeso(pesoTxt, null);
    if (!peso.ok) return setErro(t(peso.erro === 'vazio' ? 'v2.erroPeso' : 'v2.erroPesoInvalido'));
    if (escore == null) return setErro(t('v2.erroEscore'));
    trava.current = true;
    setOcupado(true);
    try {
      await zootecnicoService.update(item.idZootec, {
        peso: peso.valor,
        condicaoCorporal: escore,
        ...(tipo ? { tipoPesagem: tipo } : {}),
        ...Object.fromEntries(EXTRAS.filter(([k]) => extras[k].trim() !== (item[k] ?? '')).map(([k]) => [k, extras[k].trim()])),
      });
      onMudou(t('v2.registro.corrigido'));
    } catch (err) {
      console.error('FolhaRegistroPesagem: salvar', err);
      setErro(t('v2.erroSalvar'));
      trava.current = false;
      setOcupado(false);
    }
  };

  if (modo === 'apagar') {
    return (
      <FolhaConfirmar
        brinco={brinco}
        titulo={t('v2.registro.apagarPesagem')}
        subtitulo={[`${numeroBR(item.peso)} kg`, item.dtRegistro && dataCurta(item.dtRegistro, new Date())].filter(Boolean).join(' · ')}
        texto={t('v2.registro.apagarTexto')}
        confirmar={t('v2.registro.apagarSim')}
        erro={erro}
        onVoltar={() => { setErro(null); setModo('ver'); }}
        onConfirmar={async () => {
          try {
            await desfazerRegistro('pesagens', item.idZootec);
            onMudou(t('v2.registro.apagado'));
          } catch (err) {
            console.error('FolhaRegistroPesagem: apagar', err);
            setErro(t('v2.registro.erroApagar'));
          }
        }}
      />
    );
  }

  const digitado = validarPeso(pesoTxt, null);
  const comDado = EXTRAS.filter(([k]) => item[k]);
  return (
    <FolhaBase onFechar={onFechar}>
      <TopoRegistro
        icone={<IconeBalanca tamanho={28} cor={colors.text.accent} />}
        titulo={t(modo === 'ver' ? 'v2.registro.pesagem' : 'v2.registro.corrigirPesagem')}
        dt={item.dtRegistro}
      />
      {modo === 'ver' ? (
        <>
          <NumeroRegistro valor={numeroBR(item.peso)} unidade="kg" apoio={textoDiferenca(item.peso == null ? null : Number(item.peso))} />
          <View style={p.bloco}>
            <View style={p.blocoTopo}>
              <Text style={p.rotulo}>{t('v2.ficha.escore')}</Text>
              <Text style={p.valor}>{numeroBR(escoreAtual) || t('v2.ficha.semDado')}</Text>
            </View>
            {escoreAtual != null && <EscalaEscore valor={escoreAtual} />}
          </View>
          {!!item.tipoPesagem && <LinhaRegistro rotulo={t('v2.tipoPesagem')} valor={nomeTipo(item.tipoPesagem)} />}
          {comDado.map(([k, rotulo]) => <LinhaRegistro key={k} rotulo={t(`v2.${rotulo}`)} valor={item[k]} />)}
          <AcoesRegistro onCorrigir={() => setModo('corrigir')} onApagar={() => setModo('apagar')} />
        </>
      ) : (
        <>
          <CampoNumeroGrande
            valor={pesoTxt}
            onMudar={v => { setPesoTxt(v); setErro(null); }}
            unidade="kg"
            dica={textoDiferenca(digitado.ok ? digitado.valor : null) ?? undefined}
          />
          <View style={p.campo}>
            <Text style={p.rotulo}>{t('v2.ficha.escore')}</Text>
            <EscalaEscore valor={escore} onMudar={n => { setEscore(n); setErro(null); }} />
          </View>
          <EscolhaEmLinha
            rotulo={t('v2.tipoPesagem')}
            opcoes={[...new Set<string>([...(item.tipoPesagem ? [item.tipoPesagem] : []), ...TIPOS_PESAGEM])].map(v => ({ valor: v, texto: nomeTipo(v) }))}
            atual={tipo}
            onMudar={setTipo}
          />
          {EXTRAS.map(([k, rotulo]) => (
            <View key={k} style={p.campo}>
              <Text style={p.rotulo}>{t(`v2.${rotulo}`)}</Text>
              <BottomSheetTextInput style={e.input} value={extras[k]} onChangeText={v => setExtras(x => ({ ...x, [k]: v }))} />
            </View>
          ))}
          <SalvarRegistro ocupado={ocupado} erro={erro} onSalvar={salvar} onVoltar={() => { setErro(null); setModo('ver'); }} />
        </>
      )}
    </FolhaBase>
  );
};
