import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { FolhaBase, RolarAoAbrir, estilosFolha as s } from '../lactacao/FolhaBase';
import { listarRemedios, type Remedio } from '../../services/rebanhoService';
import type { ConfigLida, TipoLida } from '../../services/lidaService';
import type { RegraDose } from '../../utils/rebanhoRegras';
import type { AnotarPesagem } from './FolhaPesar';
import { estilosLida as e } from './estilosLida';
import { textoRegra } from './textosLida';

export type ConfigSemSelecao = Omit<ConfigLida, 'selecao'>;

type Props = {
  tipo: TipoLida;
  propriedadeId: string;
  onContinuar: (c: ConfigSemSelecao) => void;
  onFechar: () => void;
};

const TOP = 3;
const ANOTAR: AnotarPesagem[] = ['pesoEscore', 'peso', 'escore'];
const TIPOS_PESAGEM = ['Semanal', 'Quinzenal', 'Mensal', 'Semestral'] as const;
type TipoPesagem = (typeof TIPOS_PESAGEM)[number];
const UNIDADES = ['mL', 'g', 'UI', 'comprimido'] as const;
type Unidade = (typeof UNIDADES)[number];

const numero = (txt: string): number | null => {
  const n = Number(txt.trim().replace(',', '.'));
  return txt.trim() && Number.isFinite(n) && n > 0 ? n : null;
};

/** Montar a lida: Sanitário → remédio (e regra se não houver) + "Pesar junto?"; Pesagem → o que anotar, tipo, "Medicar junto?". */
export const FolhaNovaLida: React.FC<Props> = ({ tipo, propriedadeId, onContinuar, onFechar }) => {
  const { t } = useTranslation('rebanho');
  const [remedios, setRemedios] = useState<Remedio[]>([]);
  const [remedio, setRemedio] = useState<Remedio | null>(null);
  const [verTodos, setVerTodos] = useState(false);
  const [forma, setForma] = useState<'porPeso' | 'fixa'>('porPeso');
  const [qtdTxt, setQtdTxt] = useState('');
  const [kgTxt, setKgTxt] = useState('');
  const [unidade, setUnidade] = useState<Unidade>('mL');
  const [anotar, setAnotar] = useState<AnotarPesagem>('pesoEscore');
  const [tipoPesagem, setTipoPesagem] = useState<TipoPesagem>('Mensal');
  const [junto, setJunto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    listarRemedios(propriedadeId).then(setRemedios).catch(err => console.error('FolhaNovaLida: remédios', err));
  }, [propriedadeId]);

  const comRemedio = tipo === 'sanitario' || junto;

  const regraDigitada = (): RegraDose | null => {
    const q = numero(qtdTxt);
    if (q == null) return null;
    if (forma === 'fixa') return { tipo: 'fixa', quantidade: q, unidade };
    const kg = numero(kgTxt);
    return kg == null ? null : { tipo: 'porPeso', quantidade: q, cadaKg: kg, unidade };
  };

  const continuar = () => {
    let sanitario: ConfigLida['sanitario'];
    if (comRemedio) {
      if (!remedio) return setErro(t('v2.erroRemedio'));
      const regra = remedio.regra ?? regraDigitada();
      if (!regra) return setErro(t('v2.lida.erroRegra'));
      sanitario = { idMedicao: remedio.id, remedio: remedio.nome, regra };
    }
    // Sanitário com "pesar junto": só o peso, que é o que a dose usa.
    const pesagem = tipo === 'pesagem' ? { anotar, tipoPesagem } : junto ? { anotar: 'peso' as const, tipoPesagem } : undefined;
    onContinuar({ tipo, junto, pesagem, sanitario });
  };

  const botoes = <T extends string>(lista: readonly T[], atual: T, mudar: (v: T) => void, rotulo: (v: T) => string) => (
    <View style={e.linhaBotoes}>
      {lista.map(v => (
        <TouchableOpacity key={v} style={[e.escolha, atual === v && e.escolhaOn]} onPress={() => { mudar(v); setErro(null); }}
          accessibilityRole="button" accessibilityState={{ selected: atual === v }}>
          <Text style={e.escolhaTxt}>{rotulo(v)}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const simNao = (rotulo: string) => (
    <>
      <Text style={e.rotulo}>{rotulo}</Text>
      {botoes(['nao', 'sim'], junto ? 'sim' : 'nao', v => setJunto(v === 'sim'), v => t(v === 'sim' ? 'v2.lida.sim' : 'v2.nao'))}
    </>
  );

  const blocoRemedio = (
    <View>
      {tipo === 'pesagem' && <RolarAoAbrir />}
      <Text style={e.rotulo}>{remedio ? t('v2.qualRemedio') : t('v2.maisUsados')}</Text>
      {remedio ? (
        <TouchableOpacity style={[e.opcao, e.opcaoOn]} onPress={() => setRemedio(null)} accessibilityRole="button">
          <View style={e.encolhe}>
            <Text style={e.opcaoTxt}>{remedio.nome}</Text>
            <Text style={e.opcaoSub}>{textoRegra(t, remedio.regra)}</Text>
          </View>
          <Text style={e.opcaoFim}>{t('v2.lida.trocar')} ›</Text>
        </TouchableOpacity>
      ) : (
        <>
          {remedios.length === 0 && <Text style={s.texto}>{t('v2.semRemedios')}</Text>}
          {(verTodos ? remedios : remedios.slice(0, TOP)).map(r => (
            <TouchableOpacity key={r.id} style={e.opcao} onPress={() => { setRemedio(r); setErro(null); }} accessibilityRole="button">
              <View style={e.encolhe}>
                <Text style={e.opcaoTxt}>{r.nome}</Text>
                <Text style={e.opcaoSub}>{textoRegra(t, r.regra)}</Text>
              </View>
            </TouchableOpacity>
          ))}
          {!verTodos && remedios.length > TOP && (
            <TouchableOpacity style={s.link} onPress={() => setVerTodos(true)} accessibilityRole="button">
              <Text style={[s.linkTxt, e.linkNeutro]}>{t('v2.lida.verTodosN', { n: remedios.length })} ›</Text>
            </TouchableOpacity>
          )}
        </>
      )}

      {remedio && !remedio.regra && (
        <View>
          <RolarAoAbrir />
          <Text style={e.rotulo}>{t('v2.lida.perguntaRegra')}</Text>
          {botoes<'porPeso' | 'fixa'>(['porPeso', 'fixa'], forma, setForma, v => t(v === 'porPeso' ? 'v2.lida.peloPeso' : 'v2.lida.doseFixa'))}
          <View style={e.linhaBotoes}>
            <View style={e.metade}>
              <Text style={e.opcaoSub}>{t('v2.lida.quantidade')}</Text>
              <BottomSheetTextInput style={e.input} value={qtdTxt} onChangeText={v => { setQtdTxt(v); setErro(null); }}
                keyboardType="decimal-pad" maxLength={6} placeholder="1" placeholderTextColor={colors.text.placeholder} />
            </View>
            {forma === 'porPeso' && (
              <View style={e.metade}>
                <Text style={e.opcaoSub}>{t('v2.lida.cadaKg')}</Text>
                <BottomSheetTextInput style={e.input} value={kgTxt} onChangeText={v => { setKgTxt(v); setErro(null); }}
                  keyboardType="decimal-pad" maxLength={6} placeholder="50" placeholderTextColor={colors.text.placeholder} />
              </View>
            )}
          </View>
          <Text style={e.opcaoSub}>{t('v2.lida.unidade')}</Text>
          {botoes(UNIDADES, unidade, setUnidade, u => t(`v2.lida.unidades.${u}`))}
        </View>
      )}
    </View>
  );

  return (
    <FolhaBase onFechar={onFechar}>
      {tipo === 'sanitario' ? (
        <>
          <Text style={e.pergunta}>{t('v2.lida.medicar')} · {t('v2.qualRemedio')}</Text>
          {blocoRemedio}
          {simNao(t('v2.lida.pesarJunto'))}
          {junto && (
            <>
              <Text style={e.rotulo}>{t('v2.tipoPesagem')}</Text>
              {botoes(TIPOS_PESAGEM, tipoPesagem, setTipoPesagem, v => t(`v2.tiposPesagem.${v}`))}
            </>
          )}
        </>
      ) : (
        <>
          <Text style={e.pergunta}>{t('v2.lida.oQueAnotar')}</Text>
          {ANOTAR.map(a => (
            <TouchableOpacity key={a} style={[e.opcao, anotar === a && e.opcaoOn]} onPress={() => setAnotar(a)}
              accessibilityRole="button" accessibilityState={{ selected: anotar === a }}>
              <Text style={e.opcaoTxt}>{t(`v2.lida.anotar.${a}`)}</Text>
            </TouchableOpacity>
          ))}
          <Text style={e.rotulo}>{t('v2.tipoPesagem')}</Text>
          {botoes(TIPOS_PESAGEM, tipoPesagem, setTipoPesagem, v => t(`v2.tiposPesagem.${v}`))}
          {simNao(t('v2.lida.medicarJunto'))}
          {junto && blocoRemedio}
        </>
      )}

      <TouchableOpacity style={s.botao} onPress={continuar} accessibilityRole="button">
        <Text style={s.botaoTxt}>{t('v2.lida.continuar')}</Text>
      </TouchableOpacity>
      {erro ? <Text style={s.erro}>{erro}</Text> : null}
    </FolhaBase>
  );
};
