import * as fs from 'fs';
import * as path from 'path';

const fonte = fs.readFileSync(path.join(__dirname, '..', 'linha', 'index.tsx'), 'utf8');
const nomes = ['Casa','Bufalo','Leite','Repro','Cerca','Busca','Tanque','Caminhao','Sol','Lua','Relogio','Alerta','Check','X','Mais','Voltar','Lapis','Balanca','Seringa','Calendario','Nfc','Baixa'].map(n => `Icone${n}`);

describe('icones de linha', () => {
  it.each(nomes)('exporta %s', nome => {
    expect(fonte).toMatch(new RegExp(`export const ${nome}\\b`));
  });
  it('todo fill é none', () => {
    const fills = fonte.match(/fill=\S+/g) ?? [];
    expect(fills.length).toBeGreaterThan(0);
    fills.forEach(f => expect(f).toMatch(/^fill="none"$/));
  });
  it('strokeWidth só nos valores aprovados', () => {
    const ws = [...fonte.matchAll(/strokeWidth=\{([\d.]+)\}/g)].map(m => Number(m[1]));
    expect(ws.length).toBeGreaterThan(0);
    ws.forEach(w => expect([1.3, 1.4, 1.6, 2.2, 2.4, 2.6]).toContain(w));
  });
  it('sem emoji', () => {
    expect(fonte).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
