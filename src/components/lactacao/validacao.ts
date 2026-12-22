import { lerNumero } from '../../utils/numero';
import { LIMITE_OCORRENCIA } from '../../utils/lactacaoRegras';

export type ResultadoValidacao =
  | { ok: true; litros: number }
  | { ok: false; erro: 'numeroInvalido' | 'zero' | 'ocorrenciaLonga' };

export function validarOrdenha(texto: string, ocorrencia: string): ResultadoValidacao {
  const litros = lerNumero(texto);
  if (litros == null) return { ok: false, erro: 'numeroInvalido' };
  if (litros === 0) return { ok: false, erro: 'zero' };
  if (ocorrencia.length > LIMITE_OCORRENCIA) return { ok: false, erro: 'ocorrenciaLonga' };
  return { ok: true, litros };
}

export type ResultadoTanque =
  | { ok: true; litros: number }
  | { ok: false; erro: 'numeroInvalido' | 'zero' | 'obsLonga' };

export function validarTanque(texto: string, obs: string): ResultadoTanque {
  const litros = lerNumero(texto);
  if (litros == null) return { ok: false, erro: 'numeroInvalido' };
  if (litros === 0) return { ok: false, erro: 'zero' };
  if (obs.length > LIMITE_OCORRENCIA) return { ok: false, erro: 'obsLonga' };
  return { ok: true, litros };
}

export type ResultadoColeta =
  | { ok: true; litros: number; idIndustria: string; passou: boolean }
  | { ok: false; erro: 'numeroInvalido' | 'zero' | 'semLaticinio' | 'semTeste' | 'obsLonga' };

export function validarColeta(c: {
  texto: string;
  idIndustria: string | null;
  passou: boolean | null;
  obs: string;
}): ResultadoColeta {
  if (!c.idIndustria) return { ok: false, erro: 'semLaticinio' };
  const litros = lerNumero(c.texto);
  if (litros == null) return { ok: false, erro: 'numeroInvalido' };
  if (litros === 0) return { ok: false, erro: 'zero' };
  if (c.passou == null) return { ok: false, erro: 'semTeste' };
  if (c.obs.length > LIMITE_OCORRENCIA) return { ok: false, erro: 'obsLonga' };
  return { ok: true, litros, idIndustria: c.idIndustria, passou: c.passou };
}
