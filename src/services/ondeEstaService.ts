import AsyncStorage from '@react-native-async-storage/async-storage';
import { queryAll, queryFirst } from '../database/db';
import { apiFetch } from '../lib/apiClient';

export type PiqueteMapa = { id: string; nome: string; coords: [number, number][] };
export type PiqueteAtual = { id: string; nome: string; desde: string | null };
export type OndeEsta = { piquetes: PiqueteMapa[]; atual: PiqueteAtual | null };

type Posicao = { idLote: string; desde: string | null };

const chave = (idGrupo: string) => `piqueteAtual:${idGrupo}`;

/** Última movimentação do grupo: a feita neste celular e ainda não enviada, a do servidor ou a última que ele informou. */
const posicaoDoGrupo = async (idGrupo: string): Promise<Posicao | null> => {
  const local = (soPendente: boolean) =>
    queryFirst<{ idLoteAtual: string | null; dtEntrada: string | null }>(
      `SELECT idLoteAtual, dtEntrada FROM mov_lote
       WHERE idGrupo = ? AND deletedAt IS NULL ${soPendente ? 'AND _synced = 0' : ''}
       ORDER BY julianday(dtEntrada) DESC LIMIT 1`,
      [idGrupo],
    );
  const pendente = await local(true);
  if (pendente?.idLoteAtual) return { idLote: pendente.idLoteAtual, desde: pendente.dtEntrada };

  try {
    const r = await apiFetch(`/mov-lote/status/grupo/${idGrupo}`);
    const l = r?.localizacao_atual;
    if (l?.id_lote) {
      const posicao = { idLote: l.id_lote, desde: l.desde ?? null };
      await AsyncStorage.setItem(chave(idGrupo), JSON.stringify(posicao));
      return posicao;
    }
  } catch {
    // sem internet ou grupo sem movimentação: usa o que o celular souber
  }
  const guardada = await AsyncStorage.getItem(chave(idGrupo));
  if (guardada) return JSON.parse(guardada);
  const antiga = await local(false);
  return antiga?.idLoteAtual ? { idLote: antiga.idLoteAtual, desde: antiga.dtEntrada } : null;
};

/** Piquetes do grupo e em qual ele está. Sem movimentação conhecida, `atual` é null: não adivinha. */
export const ondeEsta = async (idGrupo: string): Promise<OndeEsta> => {
  const posicao = await posicaoDoGrupo(idGrupo);
  const linhas = await queryAll<{ id: string; _raw: string }>(
    `SELECT id, _raw FROM lotes WHERE deletedAt IS NULL AND (idGrupo = ? OR id = ?)`,
    [idGrupo, posicao?.idLote ?? ''],
  );
  const lidos = linhas.map(l => {
    const raw = JSON.parse(l._raw);
    const anel: number[][] = raw.geoMapa?.coordinates?.[0] ?? [];
    return { id: l.id, nome: String(raw.nomeLote ?? ''), coords: anel.map(([lng, lat]) => [lat, lng] as [number, number]) };
  });
  const achado = lidos.find(l => l.id === posicao?.idLote);
  return {
    piquetes: lidos
      .filter(l => l.coords.length >= 3)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true })),
    atual: achado ? { id: achado.id, nome: achado.nome, desde: posicao?.desde ?? null } : null,
  };
};
