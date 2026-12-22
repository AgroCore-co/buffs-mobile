import React from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FolhaBase, estilosFolha as s } from '../lactacao/FolhaBase';
import type { LinhaAnimal as Animal } from '../../services/rebanhoService';
import { LinhaAnimal } from './LinhaAnimal';
import { estilosLida as e } from './estilosLida';

type Props = {
  /** Quem ainda falta, na ordem da lista fotografada. */
  animais: Animal[];
  onEscolher: (a: Animal) => void;
  onFechar: () => void;
};

/** "Ver quem falta": tocar num animal abre a folha dele. */
export const ListaQuemFalta: React.FC<Props> = ({ animais, onEscolher, onFechar }) => {
  const { t } = useTranslation('rebanho');
  return (
    <FolhaBase onFechar={onFechar}>
      <Text style={e.pergunta}>{t('v2.lida.quemFalta', { n: animais.length })}</Text>
      {animais.length === 0 && <Text style={[s.texto, e.dica]}>{t('v2.lida.ninguemFalta')}</Text>}
      {animais.map(a => (
        <LinhaAnimal
          key={a.id}
          animal={a}
          situacao="falta"
          fim={a.ativo ? undefined : t('v2.avisos.inativo')}
          onPress={() => onEscolher(a)}
        />
      ))}
    </FolhaBase>
  );
};
