import dayjs from 'dayjs';
import { quandoDoDia } from '../validacaoManejo';

describe('quandoDoDia', () => {
  const agora = new Date(2026, 11, 22, 8, 30);
  it('hoje (ou sem escolha) usa a hora de agora', () => {
    expect(quandoDoDia(null, agora)).toBe(agora);
    expect(quandoDoDia('2026-12-22', agora)).toBe(agora);
  });
  it('outro dia vira meio-dia local daquele dia', () => {
    expect(dayjs(quandoDoDia('2026-12-20', agora)).format('YYYY-MM-DD HH:mm')).toBe('2026-12-20 12:00');
  });
});
