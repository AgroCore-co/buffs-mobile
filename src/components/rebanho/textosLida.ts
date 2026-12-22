import type { TFunction as TF } from 'i18next';

type TFunction = TF<'rebanho'>;
import type { ConfigLida, SelecaoLida } from '../../services/lidaService';
import type { RegraDose } from '../../utils/rebanhoRegras';

const fmt = (n: number) => String(n).replace('.', ',');

/** Faixas de idade oferecidas em "Por idade" (meses). */
export const IDADES = [
  { chave: 'ate12', de: undefined, ate: 12 },
  { chave: 'de12a24', de: 12, ate: 24 },
  { chave: 'mais24', de: 24, ate: undefined },
] as const;

/** "1 ml a cada 50 kg", "5 ml por animal", "Dose por faixa de peso". */
export const textoRegra = (t: TFunction, regra: RegraDose | null): string => {
  if (!regra) return t('v2.lida.semRegra');
  const u = t(`v2.lida.unidades.${regra.unidade}`, { defaultValue: regra.unidade });
  if (regra.tipo === 'porPeso') return t('v2.lida.regraPorPeso', { q: fmt(regra.quantidade), u, kg: fmt(regra.cadaKg) });
  if (regra.tipo === 'fixa') return t('v2.lida.regraFixa', { q: fmt(regra.quantidade), u });
  return t('v2.lida.regraFaixas');
};

/** "Lote Bezerros · Fêmeas", "Vou escolhendo no curral", "Todo o rebanho". */
export const descreverSelecao = (t: TFunction, selecao: SelecaoLida, nomesLotes: Record<string, string>): string => {
  if (selecao.modo === 'curral') return t('v2.lida.curral');
  const partes: string[] = [];
  (selecao.lotes ?? []).forEach(id => partes.push(t('v2.lida.lote', { nome: nomesLotes[id] ?? '…' })));
  const idade = selecao.idadeMeses;
  if (idade && (idade.de != null || idade.ate != null)) {
    const faixa = IDADES.find(f => f.de === idade.de && f.ate === idade.ate);
    partes.push(faixa ? t(`v2.lida.idades.${faixa.chave}`) : t('v2.lida.idadeMeses', { de: idade.de ?? 0, ate: idade.ate ?? '∞' }));
  }
  if (selecao.sexo) partes.push(t(selecao.sexo === 'F' ? 'v2.lida.femeas' : 'v2.lida.machos'));
  if (selecao.comRetornoHoje) partes.push(t('v2.lida.comRetornoHoje'));
  return partes.length ? partes.join(' · ') : t('v2.lida.todoRebanho');
};

/** Linha de cima: "Medicar · Lote Bezerros". */
export const tituloLida = (t: TFunction, config: ConfigLida, nomesLotes: Record<string, string>): string =>
  `${t(config.tipo === 'sanitario' ? 'v2.lida.medicar' : 'v2.lida.pesar')} · ${descreverSelecao(t, config.selecao, nomesLotes)}`;

/** Linha de baixo: "Ivermectina · 1 ml a cada 50 kg" ou "Pesagem Mensal · Peso e escore". */
export const detalheLida = (t: TFunction, config: ConfigLida): string => {
  const partes: string[] = [];
  if (config.pesagem && config.tipo === 'pesagem') {
    partes.push(`${t('v2.tipoPesagem')}: ${t(`v2.tiposPesagem.${config.pesagem.tipoPesagem}`, { defaultValue: config.pesagem.tipoPesagem })}`);
    // Lidas antigas podem guardar "peso"/"escore", mas toda pesagem agora pede os dois.
    partes.push(t('v2.lida.anotar.pesoEscore'));
  }
  if (config.sanitario) partes.push(`${config.sanitario.remedio} · ${textoRegra(t, config.sanitario.regra)}`);
  if (config.junto && config.tipo === 'sanitario') partes.push(t('v2.lida.comPesagem'));
  return partes.join(' · ');
};
