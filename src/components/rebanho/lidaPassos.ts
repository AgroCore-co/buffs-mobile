import type { Aviso, LinhaAnimal as Animal } from '../../services/rebanhoService';
import type { PesagemPendente } from './FolhaPesar';

type DoAnimal = { animal: Animal; avisos: Aviso[]; nota?: string };

/** Folhas que a tela da lida abre por cima. */
export type FolhaLida =
  | ({ tipo: 'pesar' } & DoAnimal)
  | ({ tipo: 'medicar'; pesoAgora: number | null; pendente?: PesagemPendente } & DoAnimal)
  | { tipo: 'escolher'; animais: Animal[] }
  | { tipo: 'faltam' }
  | { tipo: 'encerrar' }
  | { tipo: 'soPesagem'; animal: Animal; pendente: PesagemPendente };

/**
 * O que vem depois de fechar uma folha (arrastar, tocar fora ou voltar do Android):
 * com o peso do "junto" ainda não gravado, pergunta "Salvar só a pesagem?"; senão, nada.
 */
export const aoFecharFolha = (f: FolhaLida): FolhaLida | null =>
  f.tipo === 'medicar' && f.pendente ? { tipo: 'soPesagem', animal: f.animal, pendente: f.pendente } : null;

/** Roda cada passo em ordem, mesmo se um anterior falhar, e conta as falhas. */
export const executarPassos = async (passos: (() => Promise<unknown>)[]): Promise<{ falhas: number; total: number }> => {
  let falhas = 0;
  for (const passo of passos) {
    try {
      await passo();
    } catch (err) {
      falhas += 1;
      console.warn('executarPassos: passo falhou', err);
    }
  }
  return { falhas, total: passos.length };
};
