import React from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FolhaBase } from '../lactacao/FolhaBase';
import type { EstadoLida } from '../../services/lidaService';
import type { LinhaAnimal as Animal } from '../../services/rebanhoService';
import { LinhaAnimal } from './LinhaAnimal';
import { estilosLida as e } from './estilosLida';

type Props = {
  animais: Animal[];
  estado: EstadoLida;
  onEscolher: (a: Animal) => void;
  onFechar: () => void;
};

/** Tag digitada que casou com mais de um animal ("IZ-104" e "B-104"): escolhe qual. */
export const EscolherEntreTags: React.FC<Props> = ({ animais, estado, onEscolher, onFechar }) => {
  const { t } = useTranslation('rebanho');
  const situacao = (id: string) =>
    estado.feitos[id] ? 'feita' : estado.ids.includes(id) ? 'falta' : 'neutra';
  return (
    <FolhaBase onFechar={onFechar}>
      <Text style={e.pergunta}>{t('v2.lida.escolherTag')}</Text>
      {animais.map(a => (
        <LinhaAnimal key={a.id} animal={a} situacao={situacao(a.id)} onPress={() => onEscolher(a)} />
      ))}
    </FolhaBase>
  );
};
