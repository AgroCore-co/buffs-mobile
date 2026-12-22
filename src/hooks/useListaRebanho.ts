// Lista da aba Rebanho: 20 em 20 pela rolagem, com a contagem de retornos de hoje.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  contarRetornosHoje,
  listarRebanho,
  type FiltrosRebanho,
  type LinhaAnimal,
} from '../services/rebanhoService';

export function useListaRebanho(propriedadeId: string, filtros: FiltrosRebanho, busca: string) {
  const [itens, setItens] = useState<LinhaAnimal[]>([]);
  const [total, setTotal] = useState(0);
  const [retornos, setRetornos] = useState(0);
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [fim, setFim] = useState(false);
  const [carregou, setCarregou] = useState(false);

  // Cada recarga abre uma "geração": respostas de gerações antigas são descartadas.
  const geracao = useRef(0);
  const ocupado = useRef(false);
  const fimRef = useRef(false);
  const offset = useRef(0);

  const recarregar = useCallback(async () => {
    if (!propriedadeId) return;
    const g = ++geracao.current;
    ocupado.current = true;
    setCarregandoMais(false);
    try {
      const [pagina, ret] = await Promise.all([
        listarRebanho({ propriedadeId, busca, filtros, offset: 0 }),
        contarRetornosHoje(propriedadeId, new Date()),
      ]);
      if (g !== geracao.current) return;
      offset.current = pagina.itens.length;
      fimRef.current = !pagina.temMais;
      setItens(pagina.itens);
      setTotal(pagina.total);
      setFim(!pagina.temMais);
      setRetornos(ret);
    } catch (e) {
      console.warn('[useListaRebanho] recarregar', e);
    } finally {
      if (g === geracao.current) {
        ocupado.current = false;
        setCarregou(true);
      }
    }
  }, [propriedadeId, filtros, busca]);

  const carregarMais = useCallback(() => {
    if (fimRef.current || ocupado.current) return;
    const g = geracao.current;
    ocupado.current = true;
    setCarregandoMais(true);
    (async () => {
      try {
        const pagina = await listarRebanho({ propriedadeId, busca, filtros, offset: offset.current });
        if (g !== geracao.current) return;
        offset.current += pagina.itens.length;
        fimRef.current = !pagina.temMais;
        setItens((antes) => [...antes, ...pagina.itens]);
        setTotal(pagina.total);
        setFim(!pagina.temMais);
      } catch (e) {
        console.warn('[useListaRebanho] carregarMais', e);
      } finally {
        if (g === geracao.current) {
          ocupado.current = false;
          setCarregandoMais(false);
        }
      }
    })();
  }, [propriedadeId, filtros, busca]);

  useEffect(() => {
    recarregar();
  }, [recarregar]);

  return { itens, total, retornos, carregandoMais, fim, carregou, carregarMais, recarregar };
}
