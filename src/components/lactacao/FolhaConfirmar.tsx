import React, { useRef, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { EtiquetaBrinco } from './EtiquetaBrinco';
import { FolhaBase, estilosFolha as s } from './FolhaBase';

type Props = {
  brinco: string;
  titulo: string;
  subtitulo?: string;
  texto: string;
  confirmar: string;
  onConfirmar: () => void | Promise<void>;
  onVoltar: () => void;
  erro?: string | null;
};

/** Folha de confirmação (secar, apagar): dois botões grandes, um embaixo do outro. */
export const FolhaConfirmar: React.FC<Props> = ({
  brinco, titulo, subtitulo, texto, confirmar, onConfirmar, onVoltar, erro,
}) => {
  const { t } = useTranslation('lactacao');
  const [ocupado, setOcupado] = useState(false);
  const trava = useRef(false);

  const confirmarAgora = async () => {
    if (trava.current) return;
    trava.current = true;
    setOcupado(true);
    try {
      await onConfirmar();
    } finally {
      trava.current = false;
      setOcupado(false);
    }
  };

  return (
    <FolhaBase onFechar={onVoltar}>
      <View style={s.quem}>
        <EtiquetaBrinco brinco={brinco} situacao="atencao" tamanho="folha" />
        <View style={s.quemTxt}>
          <Text style={s.nome}>{titulo}</Text>
          {subtitulo ? <Text style={s.sub}>{subtitulo}</Text> : null}
        </View>
      </View>
      <Text style={s.texto}>{texto}</Text>
      {erro ? <Text style={s.erro}>{erro}</Text> : null}
      <TouchableOpacity
        style={[s.botao, s.botaoVermelho, ocupado && s.botaoOff]}
        onPress={confirmarAgora}
        disabled={ocupado}
        accessibilityRole="button"
      >
        <Text style={[s.botaoTxt, s.botaoTxtBranco]}>{ocupado ? t('v2.confirmar.aguarde') : confirmar}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={[s.botao, s.botaoVazado]} onPress={onVoltar} accessibilityRole="button">
        <Text style={s.botaoTxt}>{t('v2.confirmar.voltar')}</Text>
      </TouchableOpacity>
    </FolhaBase>
  );
};
