import { useEffect, useState } from 'react';
import { animaisPorIds, type LinhaAnimal } from '../services/rebanhoService';

/** Linhas (tag, nome) dos animais pedidos, guardadas para não reler a cada mudança da lida. */
export function useAnimaisPorId(ids: string[]): Record<string, LinhaAnimal> {
  const [mapa, setMapa] = useState<Record<string, LinhaAnimal>>({});
  const chave = ids.join(',');

  useEffect(() => {
    const falta = chave ? chave.split(',').filter(id => !mapa[id]) : [];
    if (falta.length === 0) return;
    let vivo = true;
    animaisPorIds(falta)
      .then(rows => vivo && setMapa(m => ({ ...m, ...Object.fromEntries(rows.map(r => [r.id, r])) })))
      .catch(err => console.error('useAnimaisPorId', err));
    return () => {
      vivo = false;
    };
    // `mapa` fica de fora de propósito: só a lista de ids pede leitura nova.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  return mapa;
}
