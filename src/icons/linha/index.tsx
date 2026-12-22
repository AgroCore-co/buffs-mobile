import * as React from 'react';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import { colors } from '../../styles/colors';

export type IconeProps = { tamanho?: number; cor?: string };

const Base: React.FC<IconeProps & { children: React.ReactNode }> = ({
  tamanho = 24,
  cor = colors.text.accent,
  children,
}) => (
  <Svg
    width={tamanho}
    height={tamanho}
    viewBox="0 0 24 24"
    fill="none"
    stroke={cor}
    strokeLinecap="round"
    strokeLinejoin="round">
    {children}
  </Svg>
);

export const IconeCasa: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Path d="M3 11l9-7.5 9 7.5" strokeWidth={2.2} />
    <Path d="M5.5 9.5V20h13V9.5" strokeWidth={2.2} />
    <Path d="M10 20v-5.5h4V20" strokeWidth={1.3} />
  </Base>
);

export const IconeBufalo: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Path d="M2.5 6.5c.6 3.4 3.6 4.6 6.3 3.6M21.5 6.5c-.6 3.4-3.6 4.6-6.3 3.6" strokeWidth={2.2} />
    <Path d="M8.3 10.5C8.3 16.5 10 21 12 21s3.7-4.5 3.7-10.5C15.7 9.3 14 8.5 12 8.5s-3.7.8-3.7 2z" strokeWidth={2.2} />
    <Path d="M8.4 12l-3 .8M15.6 12l3 .8" strokeWidth={1.3} />
    <Circle cx={10.6} cy={18.2} r={0.5} strokeWidth={1.3} />
    <Circle cx={13.4} cy={18.2} r={0.5} strokeWidth={1.3} />
  </Base>
);

export const IconeLeite: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Path d="M9 2.8h6" strokeWidth={2.2} />
    <Path d="M10 2.8v3.4L7.8 9.6V21h8.4V9.6L14 6.2V2.8" strokeWidth={2.2} />
    <Path d="M7.8 13.5h8.4" strokeWidth={1.3} />
  </Base>
);

export const IconeRepro: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Circle cx={9} cy={14.5} r={4.6} strokeWidth={2.2} />
    <Circle cx={15} cy={9.5} r={4.6} strokeWidth={2.2} />
    <Path d="M9 19.1v2.7M7.6 20.6h2.8M18.3 6.2l2.5-2.5M18.5 3.5h2.5V6" strokeWidth={1.3} />
  </Base>
);

export const IconeCerca: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Path d="M5 21V6l1.5-2L8 6v15M16 21V6l1.5-2L19 6v15" strokeWidth={2.2} />
    <Path d="M2.5 10h19M2.5 15.5h19" strokeWidth={1.3} />
  </Base>
);

export const IconeBusca: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Circle cx={10.5} cy={10.5} r={6.3} strokeWidth={2.2} />
    <Path d="M15.3 15.3l5 5" strokeWidth={2.4} />
    <Path d="M7.6 9a3.3 3.3 0 0 1 2.4-1.9" strokeWidth={1.3} />
  </Base>
);

export const IconeTanque: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Rect x={2.5} y={7.5} width={17.5} height={9.5} rx={2.6} strokeWidth={2.2} />
    <Path d="M8.8 7.5V5.6h4.9v1.9" strokeWidth={1.3} />
    <Path d="M6 17v3.3M16.5 17v3.3" strokeWidth={2.2} />
    <Path d="M4.4 20.3h3.2M14.9 20.3h3.2" strokeWidth={1.3} />
    <Path d="M20 13.2h2v2.3" strokeWidth={1.3} />
    <Path d="M11.2 9.6c-1.3 1.6-2 2.6-2 3.5a2 2 0 0 0 4 0c0-.9-.7-1.9-2-3.5z" strokeWidth={1.3} />
  </Base>
);

export const IconeCaminhao: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Rect x={1.5} y={6} width={12.5} height={9} rx={4.5} strokeWidth={2.2} />
    <Path d="M14 9h4l3.5 4v3.5H14" strokeWidth={2.2} />
    <Path d="M16 9.6v3h3.6" strokeWidth={1.3} />
    <Circle cx={6} cy={18} r={2} strokeWidth={2.2} />
    <Circle cx={17.5} cy={18} r={2} strokeWidth={2.2} />
    <Path d="M5 10.5h5" strokeWidth={1.3} />
  </Base>
);

export const IconeSol: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Circle cx={12} cy={12} r={4.2} strokeWidth={2.2} />
    <Path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" strokeWidth={1.3} />
  </Base>
);

export const IconeLua: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.3 6.3 0 0 0 10.1 10.1z" strokeWidth={2.2} />
    <Path d="M17 3.5v3M15.5 5h3" strokeWidth={1.3} />
  </Base>
);

export const IconeRelogio: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Circle cx={12} cy={12} r={8.5} strokeWidth={2.2} />
    <Path d="M12 7.5V12l3 2" strokeWidth={1.4} />
  </Base>
);

export const IconeAlerta: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Path d="M12 3.5L21.5 20h-19z" strokeWidth={2.2} />
    <Path d="M12 10v4.5M12 17.2v.1" strokeWidth={1.6} />
  </Base>
);

export const IconeCheck: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Path d="M4.5 12.5l4.5 4.5L19.5 6.5" strokeWidth={2.6} />
  </Base>
);

export const IconeX: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Path d="M6 6l12 12M18 6L6 18" strokeWidth={2.6} />
  </Base>
);

export const IconeMais: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Path d="M12 6v12M6 12h12" strokeWidth={2.4} />
  </Base>
);

export const IconeVoltar: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Path d="M20 12H5M11 5.5L4.5 12l6.5 6.5" strokeWidth={2.2} />
  </Base>
);

export const IconeLapis: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Path d="M4 20l1-4.5L16 4.5a2.1 2.1 0 0 1 3 3L8 18.5z" strokeWidth={2.2} />
    <Path d="M14 6.5l3 3" strokeWidth={1.3} />
  </Base>
);

export const IconeBalanca: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Rect x={3} y={9} width={18} height={11} rx={3} strokeWidth={2.2} />
    <Path d="M7.5 9a4.5 4.5 0 0 1 9 0" strokeWidth={2.2} />
    <Path d="M12 9.2l1.8-2.4" strokeWidth={1.3} />
    <Path d="M7 15.5h10" strokeWidth={1.3} />
  </Base>
);

export const IconeSeringa: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Path d="M14.5 4.5l5 5M16.5 2.5l5 5" strokeWidth={1.3} />
    <Path d="M16 6l2 2-8.5 8.5-4-4L14 4z" strokeWidth={2.2} />
    <Path d="M9 10.5l2.5 2.5" strokeWidth={1.3} />
    <Path d="M5.5 12.5L3 15l-.5 3.5L6 18l2.5-2.5M5 19l-2.5 2.5" strokeWidth={1.3} />
  </Base>
);

export const IconeCalendario: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Rect x={3.5} y={5} width={17} height={15.5} rx={3} strokeWidth={2.2} />
    <Path d="M8 3v4M16 3v4M3.5 10h17" strokeWidth={1.3} />
  </Base>
);

export const IconeNfc: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Rect x={3} y={3} width={18} height={18} rx={4} strokeWidth={2.2} />
    <Path d="M9 8.5a5 5 0 0 1 0 7M12 7a7.5 7.5 0 0 1 0 10M15 5.8a9.5 9.5 0 0 1 0 12.4" strokeWidth={1.3} />
  </Base>
);

export const IconeBaixa: React.FC<IconeProps> = props => (
  <Base {...props}>
    <Path d="M12 3v12M7 10.5l5 5 5-5" strokeWidth={2.2} />
    <Path d="M4 20h16" strokeWidth={1.3} />
  </Base>
);
