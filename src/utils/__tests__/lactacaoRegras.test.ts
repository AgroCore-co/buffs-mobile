import {
  turnoAtual,
  diaLocal,
  diasDeLactacao,
  dataHoraRegistro,
  valorForaDoComum,
  quandoFoiOrdenha,
  normalizarDataHora,
  meioDiaLocal,
  LIMITE_OCORRENCIA,
  LIMITE_PAGINA,
} from '../lactacaoRegras';

const agora = new Date('2026-12-17T07:10:00-03:00');

describe('lactacaoRegras', () => {
  it('turnoAtual', () => {
    expect(turnoAtual(new Date('2026-12-17T11:59:00-03:00'))).toBe('M');
    expect(turnoAtual(new Date('2026-12-17T12:00:00-03:00'))).toBe('T');
  });
  it('normalizarDataHora', () => {
    expect(normalizarDataHora('2026-12-17 03:00:00+00')).toBe('2026-12-17T03:00:00+00:00');
    expect(normalizarDataHora('2026-12-17T03:00:00.000Z')).toBe('2026-12-17T03:00:00.000Z');
    expect(normalizarDataHora('2026-12-17')).toBe('2026-12-17');
  });
  it('meioDiaLocal: o instante das 12:00 locais do dia, que continua no mesmo dia local', () => {
    expect(meioDiaLocal('2026-12-27')).toBe(new Date(2026, 11, 27, 12, 0, 0).toISOString());
    expect(diaLocal(meioDiaLocal('2026-12-27'))).toBe('2026-12-27');
    expect(diaLocal(meioDiaLocal('2027-01-01'))).toBe('2027-01-01');
  });
  it('diaLocal', () => {
    expect(diaLocal('2026-12-17 03:00:00+00')).toBe('2026-12-17');
    expect(diaLocal('2026-12-17T03:00:00.000Z')).toBe('2026-12-17');
    expect(diaLocal('2026-12-17T02:00:00.000Z')).toBe('2026-12-16');
    // meia-noite UTC exata é "só o dia" na API: não volta um dia
    for (const v of ['2026-10-29', '2026-10-29 00:00:00+00', '2026-10-29T00:00:00+00:00', '2026-10-29T00:00:00.000Z']) {
      expect(diaLocal(v)).toBe('2026-10-29');
    }
    expect(diaLocal('2026-10-29T00:00:01.000Z')).toBe('2026-10-28');
  });
  it('diasDeLactacao', () => {
    expect(diasDeLactacao('2026-08-19T03:00:00.000Z', null, agora)).toBe(120);
    expect(diasDeLactacao('2026-01-01 03:00:00+00', '2026-10-18', agora)).toBe(290);
  });
  it('dataHoraRegistro', () => {
    expect(dataHoraRegistro('2026-12-17', agora)).toBe(agora.toISOString());
    expect(dataHoraRegistro('2026-12-15', agora)).toBe('2026-12-15T15:00:00.000Z');
  });
  it('valorForaDoComum', () => {
    expect(valorForaDoComum(85, 8, 10)).toBe(true);
    expect(valorForaDoComum(3, 8, 10)).toBe(true);
    expect(valorForaDoComum(9, 8, 10)).toBe(false);
    expect(valorForaDoComum(85, 8, 2)).toBe(false);
    expect(valorForaDoComum(85, null, 0)).toBe(false);
  });
  it('quandoFoiOrdenha', () => {
    expect(quandoFoiOrdenha('2026-12-16T20:00:00.000Z', 'T', agora)).toEqual({ tipo: 'ontem', turno: 'T' });
    expect(quandoFoiOrdenha('2026-12-17T10:05:00.000Z', 'M', agora)).toEqual({ tipo: 'hoje', turno: 'M' });
    expect(quandoFoiOrdenha('2026-12-12 15:00:00+00', 'M', agora)).toEqual({ tipo: 'data', data: '12/12', turno: 'M' });
  });
  it('limites', () => {
    expect(LIMITE_OCORRENCIA).toBe(50);
    expect(LIMITE_PAGINA).toBe(20);
  });
});
