import React, { useState } from 'react';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { DatePickerModal } from '../DatePickerModal';
import { LinhaOpcional } from '../lactacao/LinhaOpcional';

type Props = { dia: string | null; onMudar: (dia: string | null) => void };

/** Linha "Dia · Hoje ›": para anotar algo que foi feito em outro dia. Nunca no futuro. */
export const LinhaDia: React.FC<Props> = ({ dia, onMudar }) => {
  const { t } = useTranslation('rebanho');
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <LinhaOpcional rotulo={t('v2.dia')} valor={dia ? dayjs(dia).format('DD/MM/YYYY') : t('v2.novo.hoje')} onPress={() => setAberto(true)} />
      <DatePickerModal
        visible={aberto}
        date={dia ?? undefined}
        maxDate={new Date()}
        onClose={() => setAberto(false)}
        onSelectDate={iso => {
          const d = dayjs(iso);
          onMudar(d.isAfter(dayjs(), 'day') || d.isSame(dayjs(), 'day') ? null : d.format('YYYY-MM-DD'));
        }}
      />
    </>
  );
};
