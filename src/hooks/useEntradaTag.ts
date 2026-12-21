import { useCallback, useEffect, useState } from 'react';
import { useNfcScan } from './useNfcScan';
import type { EstadoLida } from '../services/lidaService';
import { buscarPorTag, prefixoDaFazenda, type LinhaAnimal } from '../services/rebanhoService';

export type DecisaoTag =
  | { tipo: 'naoAchei' }
  | { tipo: 'escolher'; animais: LinhaAnimal[] }
  | { tipo: 'abrir'; animal: LinhaAnimal; foraDaLista: boolean; jaFeito: boolean };

/** Um animal escolhido: abre a folha dele, avisando se está fora da lista ou já foi feito nesta lida. */
export const decidirAnimal = (animal: LinhaAnimal, estado: EstadoLida): DecisaoTag => ({
  tipo: 'abrir',
  animal,
  foraDaLista: estado.config.selecao.modo === 'lista' && !estado.ids.includes(animal.id),
  jaFeito: estado.feitos[animal.id] != null,
});

/** O que fazer com os animais que casaram com a tag digitada ou lida. */
export const decidirTag = (achados: LinhaAnimal[], estado: EstadoLida): DecisaoTag => {
  if (achados.length === 0) return { tipo: 'naoAchei' };
  if (achados.length > 1) return { tipo: 'escolher', animais: achados };
  return decidirAnimal(achados[0], estado);
};

/**
 * Entrada da tag na lida: prefixo da fazenda (para mostrar fixo no campo), busca do que
 * foi digitado e leitura pelo leitor. `semLeitor` = NFC ausente, desligado ou cancelado.
 */
export function useEntradaTag(propriedadeId: string | null, estado: EstadoLida | null) {
  const [prefixo, setPrefixo] = useState('');
  const { scan, scanning } = useNfcScan();

  useEffect(() => {
    let vivo = true;
    if (propriedadeId) {
      prefixoDaFazenda(propriedadeId)
        .then(p => vivo && setPrefixo(p))
        .catch(err => console.error('useEntradaTag: erro ao ler o prefixo', err));
    }
    return () => {
      vivo = false;
    };
  }, [propriedadeId]);

  const procurar = useCallback(
    async (digitado: string): Promise<DecisaoTag | null> => {
      if (!propriedadeId || !estado || !digitado.trim()) return null;
      return decidirTag(await buscarPorTag(propriedadeId, digitado), estado);
    },
    [propriedadeId, estado],
  );

  const lerLeitor = useCallback(async (): Promise<DecisaoTag | { tipo: 'semLeitor' } | null> => {
    const tag = await scan();
    if (!tag) return { tipo: 'semLeitor' };
    return procurar(tag);
  }, [scan, procurar]);

  return { prefixo, procurar, lerLeitor, lendo: scanning };
}
