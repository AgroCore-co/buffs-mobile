import React, { useRef, useState } from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FolhaBase, estilosFolha as s } from '../lactacao/FolhaBase';
import { estilosLida as e } from './estilosLida';

type Props = {
  /** Quantos faltam; `null` no modo "vou escolhendo no curral". */
  faltam: number | null;
  registrados: number;
  onEncerrar: () => Promise<void>;
  onContinuar: () => void;
  /** Volta para a aba deixando a lida aberta (retoma depois). */
  onSair: () => void;
};

/** "Encerrar a lida?": Sim (resumo) · Não (fica) · Sair sem encerrar. */
export const FolhaEncerrarLida: React.FC<Props> = ({ faltam, registrados, onEncerrar, onContinuar, onSair }) => {
  const { t } = useTranslation('rebanho');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const trava = useRef(false);

  const encerrar = async () => {
    if (trava.current) return;
    trava.current = true;
    setOcupado(true);
    try {
      await onEncerrar();
    } catch {
      setErro(t('v2.lida.erroEncerrar'));
      trava.current = false;
      setOcupado(false);
    }
  };

  return (
    <FolhaBase onFechar={onContinuar}>
      <Text style={e.pergunta}>{t('v2.lida.encerrarPergunta')}</Text>
      <Text style={e.dica}>
        {faltam == null
          ? t('v2.lida.encerrarTextoCurral', { n: registrados })
          : t('v2.lida.encerrarTexto', { n: faltam })}
      </Text>
      <TouchableOpacity style={[s.botao, s.botaoVermelho, ocupado && s.botaoOff]} disabled={ocupado} onPress={encerrar} accessibilityRole="button">
        <Text style={[s.botaoTxt, s.botaoTxtBranco]}>{t('v2.lida.simEncerrar')}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={[s.botao, s.botaoVazado]} onPress={onContinuar} accessibilityRole="button">
        <Text style={s.botaoTxt}>{t('v2.lida.continuarAqui')}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={s.link} onPress={onSair} accessibilityRole="button">
        <Text style={[s.linkTxt, e.linkNeutro]}>{t('v2.lida.sairSemEncerrar')}</Text>
      </TouchableOpacity>
      {erro ? <Text style={s.erro}>{erro}</Text> : null}
    </FolhaBase>
  );
};
