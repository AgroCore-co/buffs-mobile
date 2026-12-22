import React, { useRef, useState } from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FolhaBase, estilosFolha as s } from '../lactacao/FolhaBase';
import bufaloService from '../../services/bufaloService';
import { estilosLida as e } from './estilosLida';

type Props = {
  idBufalo: string;
  nome: string;
  grupos: { id: string; nome: string }[];
  atual: string | null;
  onMovido: (lote: string) => void;
  onFechar: () => void;
};

/** Trocar o animal de lote: toca no lote e confirma no botão, que repete o nome. */
export const FolhaTrocarLote: React.FC<Props> = ({ idBufalo, nome, grupos, atual, onMovido, onFechar }) => {
  const { t } = useTranslation('rebanho');
  const [escolhido, setEscolhido] = useState<string | null>(atual);
  const [erro, setErro] = useState(false);
  const trava = useRef(false);
  const lote = grupos.find(g => g.id === escolhido);
  const mudou = !!lote && escolhido !== atual;

  const mover = async () => {
    if (!mudou || trava.current) return;
    trava.current = true;
    setErro(false);
    try {
      await bufaloService.moverBufaloDeGrupo(idBufalo, lote.id);
      onMovido(lote.nome);
    } catch (err) {
      console.error('FolhaTrocarLote: mover', err);
      setErro(true);
      trava.current = false;
    }
  };

  return (
    <FolhaBase onFechar={onFechar}>
      <Text style={e.pergunta}>{t('v2.info.qualLote', { nome })}</Text>
      {grupos.length === 0 ? <Text style={[s.texto, e.dica]}>{t('v2.info.semLotes')}</Text> : null}
      {grupos.map(g => (
        <TouchableOpacity
          key={g.id}
          style={[e.opcao, g.id === escolhido && e.opcaoOn]}
          onPress={() => setEscolhido(g.id)}
          accessibilityRole="button"
          accessibilityState={{ selected: g.id === escolhido }}
        >
          <Text style={e.opcaoTxt}>{g.nome}</Text>
          {g.id === atual ? <Text style={e.opcaoSub}>{t('v2.info.loteAtual')}</Text> : null}
        </TouchableOpacity>
      ))}
      <TouchableOpacity style={[s.botao, !mudou && s.botaoOff]} disabled={!mudou} onPress={mover} accessibilityRole="button">
        <Text style={s.botaoTxt}>{mudou ? t('v2.info.mover', { lote: lote.nome }) : t('v2.info.escolhaLote')}</Text>
      </TouchableOpacity>
      {erro ? <Text style={s.erro}>{t('v2.info.erroMover')}</Text> : null}
    </FolhaBase>
  );
};
