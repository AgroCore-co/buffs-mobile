import { aoFecharFolha, executarPassos, type FolhaLida } from '../lidaPassos';
import type { LinhaAnimal } from '../../../services/rebanhoService';

const animal: LinhaAnimal = {
  id: 'a', brinco: 'IZ-104', nome: null, sexo: 'F', maturidade: null, ativo: true, ultimoPeso: 180, dtUltimoPeso: null,
};
const pendente = { peso: 190, escore: null, tipoPesagem: 'Mensal' };

describe('aoFecharFolha', () => {
  it('medicar com peso do junto ainda não gravado pergunta "Salvar só a pesagem?"', () => {
    const f: FolhaLida = { tipo: 'medicar', animal, avisos: [], pesoAgora: 190, pendente };
    expect(aoFecharFolha(f)).toEqual({ tipo: 'soPesagem', animal, pendente });
  });

  it('qualquer outra folha só fecha', () => {
    expect(aoFecharFolha({ tipo: 'medicar', animal, avisos: [], pesoAgora: 180 })).toBeNull();
    expect(aoFecharFolha({ tipo: 'pesar', animal, avisos: [] })).toBeNull();
    expect(aoFecharFolha({ tipo: 'soPesagem', animal, pendente })).toBeNull();
    expect(aoFecharFolha({ tipo: 'encerrar' })).toBeNull();
    expect(aoFecharFolha({ tipo: 'faltam' })).toBeNull();
  });
});

describe('executarPassos', () => {
  it('roda todos em ordem, mesmo depois de uma falha, e conta as falhas', async () => {
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const ordem: string[] = [];
    const r = await executarPassos([
      async () => { ordem.push('pesagem'); throw new Error('x'); },
      async () => { ordem.push('medicacao'); },
      async () => { ordem.push('marca'); },
    ]);
    expect(ordem).toEqual(['pesagem', 'medicacao', 'marca']);
    expect(r).toEqual({ falhas: 1, total: 3 });
    expect(aviso).toHaveBeenCalledTimes(1);
    aviso.mockRestore();
  });

  it('sem falhas → 0', async () => {
    expect(await executarPassos([async () => undefined])).toEqual({ falhas: 0, total: 1 });
  });
});
