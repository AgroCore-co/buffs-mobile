import React, { useEffect, useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FolhaBase, estilosFolha as s } from '../lactacao/FolhaBase';
import { useGrupos } from '../../hooks/useGrupos';
import { contarPorLote, idsDaSelecao, type SelecaoLida } from '../../services/lidaService';
import { contarRetornosHoje } from '../../services/rebanhoService';
import { estilosLida as e } from './estilosLida';
import { IDADES } from './textosLida';

type Props = {
  /** "Ivermectina em quem?" */
  titulo: string;
  propriedadeId: string;
  onComecar: (selecao: SelecaoLida) => Promise<void>;
  onFechar: () => void;
};

type ChaveIdade = (typeof IDADES)[number]['chave'];
type Aberto = 'lote' | 'idade' | 'sexo' | null;

/** "Em quem?": lote, idade, sexo, com retorno hoje (combináveis) ou "Vou escolhendo no curral". */
export const FolhaEmQuem: React.FC<Props> = ({ titulo, propriedadeId, onComecar, onFechar }) => {
  const { t } = useTranslation('rebanho');
  const { grupos } = useGrupos(propriedadeId);
  const [porLote, setPorLote] = useState<Record<string, number>>({});
  const [retornosHoje, setRetornosHoje] = useState(0);
  const [curral, setCurral] = useState(false);
  const [lotes, setLotes] = useState<string[]>([]);
  const [idade, setIdade] = useState<ChaveIdade | null>(null);
  const [sexo, setSexo] = useState<'M' | 'F' | null>(null);
  const [comRetorno, setComRetorno] = useState(false);
  const [aberto, setAberto] = useState<Aberto>(null);
  const [n, setN] = useState<number | null>(null);
  const [comecando, setComecando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const agora = new Date();
    contarPorLote(propriedadeId).then(setPorLote).catch(err => console.error('FolhaEmQuem: lotes', err));
    contarRetornosHoje(propriedadeId, agora).then(setRetornosHoje).catch(err => console.error('FolhaEmQuem: retornos', err));
  }, [propriedadeId]);

  const selecao = useMemo<SelecaoLida>(() => {
    if (curral) return { modo: 'curral' };
    const faixa = IDADES.find(f => f.chave === idade);
    return {
      modo: 'lista',
      lotes: lotes.length ? lotes : undefined,
      idadeMeses: faixa ? { de: faixa.de, ate: faixa.ate } : undefined,
      sexo: sexo ?? undefined,
      comRetornoHoje: comRetorno || undefined,
    };
  }, [curral, lotes, idade, sexo, comRetorno]);

  useEffect(() => {
    let vivo = true;
    if (selecao.modo === 'curral') {
      setN(null);
    } else {
      idsDaSelecao(propriedadeId, selecao, new Date())
        .then(ids => vivo && setN(ids.length))
        .catch(err => console.error('FolhaEmQuem: contagem', err));
    }
    return () => {
      vivo = false;
    };
  }, [propriedadeId, selecao]);

  const listar = () => setCurral(false);
  const alternar = (qual: Exclude<Aberto, null>) => setAberto(a => (a === qual ? null : qual));
  const nomesLotes = grupos.filter(g => lotes.includes(g.id)).map(g => g.nome).join(', ');
  const faixaTxt = idade ? t(`v2.lida.idades.${idade}`) : '';
  const sexoTxt = sexo ? t(sexo === 'F' ? 'v2.lida.femeas' : 'v2.lida.machos') : '';

  const linha = (rotulo: string, valor: string, ativo: boolean, onPress: () => void) => (
    <TouchableOpacity style={[e.opcao, ativo && e.opcaoOn]} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: ativo }}>
      <Text style={e.opcaoTxt}>{rotulo}</Text>
      <Text style={e.opcaoFim} numberOfLines={1}>{valor} ›</Text>
    </TouchableOpacity>
  );

  const escolha = (key: string, texto: string, on: boolean, onPress: () => void) => (
    <TouchableOpacity key={key} style={[e.escolha, on && e.escolhaOn]} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={e.escolhaTxt}>{texto}</Text>
    </TouchableOpacity>
  );

  const comecar = async () => {
    if (comecando) return;
    setComecando(true);
    setErro(null);
    try {
      await onComecar(selecao);
    } catch {
      setErro(t('v2.lida.erroComecar'));
      setComecando(false);
    }
  };

  const semNinguem = !curral && !n;

  return (
    <FolhaBase onFechar={onFechar}>
      <Text style={e.pergunta}>{titulo}</Text>
      <Text style={e.dica}>{t('v2.lida.podeJuntar')}</Text>

      {linha(t('v2.lida.umLote'), nomesLotes, !curral && lotes.length > 0, () => { listar(); alternar('lote'); })}
      {aberto === 'lote' && !curral && (
        <View style={e.linhaBotoes}>
          {grupos.map(g =>
            escolha(g.id, `${g.nome} · ${porLote[g.id] ?? 0}`, lotes.includes(g.id), () =>
              setLotes(l => (l.includes(g.id) ? l.filter(x => x !== g.id) : [...l, g.id]))))}
        </View>
      )}

      {linha(t('v2.lida.porIdade'), faixaTxt, !curral && idade != null, () => { listar(); alternar('idade'); })}
      {aberto === 'idade' && !curral && (
        <View style={e.linhaBotoes}>
          {IDADES.map(f => escolha(f.chave, t(`v2.lida.idades.${f.chave}`), idade === f.chave, () => setIdade(i => (i === f.chave ? null : f.chave))))}
        </View>
      )}

      {linha(t('v2.lida.porSexo'), sexoTxt, !curral && sexo != null, () => { listar(); alternar('sexo'); })}
      {aberto === 'sexo' && !curral && (
        <View style={e.linhaBotoes}>
          {escolha('F', t('v2.lida.femeas'), sexo === 'F', () => setSexo(x => (x === 'F' ? null : 'F')))}
          {escolha('M', t('v2.lida.machos'), sexo === 'M', () => setSexo(x => (x === 'M' ? null : 'M')))}
        </View>
      )}

      {linha(t('v2.lida.comRetornoHoje'), String(retornosHoje), !curral && comRetorno, () => { listar(); setComRetorno(c => !c); setAberto(null); })}
      {linha(t('v2.lida.curral'), '', curral, () => { setCurral(c => !c); setAberto(null); })}

      <TouchableOpacity
        style={[s.botao, (comecando || semNinguem) && s.botaoOff]}
        disabled={comecando || semNinguem}
        onPress={comecar}
        accessibilityRole="button"
      >
        <Text style={s.botaoTxt}>
          {curral ? t('v2.lida.comecar') : n == null ? '…' : t('v2.lida.comecarCom', { n })}
        </Text>
      </TouchableOpacity>
      {erro ? <Text style={s.erro}>{erro}</Text> : null}
    </FolhaBase>
  );
};
