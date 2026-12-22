import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinhaOpcional } from '../lactacao/LinhaOpcional';
import { estilosLida as e } from './estilosLida';

type Props = {
  rotulo: string;
  opcoes: { valor: string; texto: string }[];
  atual: string;
  onMudar: (valor: string) => void;
};

/** Linha "Tipo · Mensal ›" que abre as opções em botões e recolhe ao escolher. */
export const EscolhaEmLinha: React.FC<Props> = ({ rotulo, opcoes, atual, onMudar }) => {
  const [aberta, setAberta] = useState(false);
  return (
    <View>
      <LinhaOpcional rotulo={rotulo} valor={opcoes.find(o => o.valor === atual)?.texto ?? atual} onPress={() => setAberta(a => !a)} />
      {aberta && (
        <View style={e.linhaBotoes}>
          {opcoes.map(o => (
            <TouchableOpacity
              key={o.valor}
              style={[e.escolha, styles.dois, o.valor === atual && e.escolhaOn]}
              onPress={() => { onMudar(o.valor); setAberta(false); }}
              accessibilityRole="button"
              accessibilityState={{ selected: o.valor === atual }}
            >
              <Text style={e.escolhaTxt}>{o.texto}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({ dois: { flexBasis: '40%' } });
