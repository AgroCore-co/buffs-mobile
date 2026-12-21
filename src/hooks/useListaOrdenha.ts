// Lista da aba Lactação: 20 em 20 pela rolagem, com contagens e risquinhos de envio.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  contarOrdenha,
  listarOrdenha,
  type FiltroOrdenha,
  type LinhaOrdenha,
} from '../services/ordenhaListaService';
import { getEstadoEnvio, type EstadoEnvio } from '../services/pendingOperationsService';

export type ContagensOrdenha = {
  falta: number;
  feitas: number;
  pertoDeSecar: number;
  secas: number;
  emLactacao: number;
};

const SEM_CONTAGEM: ContagensOrdenha = { falta: 0, feitas: 0, pertoDeSecar: 0, secas: 0, emLactacao: 0 };

const idsDoTurno = (linhas: LinhaOrdenha[]): string[] =>
  linhas.map((l) => l.ordenhaDoTurno?.id).filter((id): id is string => !!id);

export function useListaOrdenha(propriedadeId: string, filtro: FiltroOrdenha, busca: string) {
  const [itens, setItens] = useState<LinhaOrdenha[]>([]);
  const [contagens, setContagens] = useState<ContagensOrdenha>(SEM_CONTAGEM);
  const [estados, setEstados] = useState<Record<string, EstadoEnvio>>({});
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [fim, setFim] = useState(false);
  const [carregou, setCarregou] = useState(false);

  // Cada recarga abre uma "geração": respostas de gerações antigas são descartadas.
  const geracao = useRef(0);
  const ocupado = useRef(false);
  const fimRef = useRef(false);
  const offset = useRef(0);
  const agoraRef = useRef(new Date());

  const recarregar = useCallback(async () => {
    const g = ++geracao.current;
    const agora = new Date();
    agoraRef.current = agora;
    ocupado.current = true;
    setCarregandoMais(false);
    try {
      const [pagina, cont] = await Promise.all([
        listarOrdenha({ propriedadeId, filtro, busca, offset: 0, agora }),
        contarOrdenha(propriedadeId, agora),
      ]);
      const est = await getEstadoEnvio(idsDoTurno(pagina.itens));
      if (g !== geracao.current) return;
      offset.current = pagina.itens.length;
      fimRef.current = !pagina.temMais;
      setItens(pagina.itens);
      setFim(!pagina.temMais);
      setContagens(cont);
      setEstados(est);
    } catch (e) {
      console.warn('[useListaOrdenha] recarregar', e);
    } finally {
      if (g === geracao.current) {
        ocupado.current = false;
        setCarregou(true);
      }
    }
  }, [propriedadeId, filtro, busca]);

  const carregarMais = useCallback(() => {
    if (fimRef.current || ocupado.current) return;
    const g = geracao.current;
    ocupado.current = true;
    setCarregandoMais(true);
    (async () => {
      try {
        const pagina = await listarOrdenha({
          propriedadeId, filtro, busca, offset: offset.current, agora: agoraRef.current,
        });
        const est = await getEstadoEnvio(idsDoTurno(pagina.itens));
        if (g !== geracao.current) return;
        offset.current += pagina.itens.length;
        fimRef.current = !pagina.temMais;
        setItens((antes) => [...antes, ...pagina.itens]);
        setFim(!pagina.temMais);
        setEstados((antes) => ({ ...antes, ...est }));
      } catch (e) {
        console.warn('[useListaOrdenha] carregarMais', e);
      } finally {
        if (g === geracao.current) {
          ocupado.current = false;
          setCarregandoMais(false);
        }
      }
    })();
  }, [propriedadeId, filtro, busca]);

  useEffect(() => {
    recarregar();
  }, [recarregar]);

  return { itens, contagens, estados, carregandoMais, fim, carregou, carregarMais, recarregar };
}
