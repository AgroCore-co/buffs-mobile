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
