import { useCallback, useEffect, useState } from 'react';
import {
  ConfigLida,
  desmarcarFeito,
  desmarcarNaoRecebeu,
  encerrarLida,
  EstadoLida,
  faltam as calcularFaltam,
  iniciarLida,
  lidaAberta,
  marcarFeito,
  marcarNaoRecebeu,
  RegistroFeito,
} from '../services/lidaService';

export function useLida(propriedadeId: string | null) {
  const [estado, setEstado] = useState<EstadoLida | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let vivo = true;
    setCarregando(true);
    (propriedadeId ? lidaAberta(propriedadeId) : Promise.resolve(null))
      .then(e => vivo && setEstado(e))
      .catch(err => console.error('useLida: erro ao carregar lida', err))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [propriedadeId]);

  const iniciar = useCallback(
    async (config: ConfigLida, agora: Date) => {
      if (!propriedadeId) throw new Error('sem_propriedade');
      const e = await iniciarLida(propriedadeId, config, agora);
      setEstado(e);
      return e;
    },
    [propriedadeId],
  );

  const marcar = useCallback(
    async (bufaloId: string, r: RegistroFeito) => {
      if (estado) setEstado(await marcarFeito(estado.id, bufaloId, r));
    },
    [estado],
  );
  const desmarcar = useCallback(
    async (bufaloId: string) => {
      if (estado) setEstado(await desmarcarFeito(estado.id, bufaloId));
    },
    [estado],
  );
  const naoRecebeu = useCallback(
    async (bufaloId: string) => {
      if (estado) setEstado(await marcarNaoRecebeu(estado.id, bufaloId));
    },
    [estado],
  );
  const voltarAFaltar = useCallback(
    async (bufaloId: string) => {
      if (estado) setEstado(await desmarcarNaoRecebeu(estado.id, bufaloId));
    },
    [estado],
  );
  const encerrar = useCallback(
    async (agora: Date) => {
      if (!estado) return null;
      const resumo = await encerrarLida(estado.id, agora);
      setEstado(null);
      return resumo;
    },
    [estado],
  );

  return {
    estado,
    carregando,
    iniciar,
    marcarFeito: marcar,
    desmarcarFeito: desmarcar,
    marcarNaoRecebeu: naoRecebeu,
    desmarcarNaoRecebeu: voltarAFaltar,
    encerrar,
    faltam: estado ? calcularFaltam(estado) : [],
  };
}
