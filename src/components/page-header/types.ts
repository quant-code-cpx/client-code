import type { ReactNode } from 'react';
import type { Theme, SxProps } from '@mui/material/styles';
import type { TypographyProps } from '@mui/material/Typography';

// ----------------------------------------------------------------------

export type PageHeaderProps = {
  title: ReactNode;
  /** Right-side action area (e.g. a Button or a Stack of Buttons). */
  action?: ReactNode;
  /** Optional description / sub-title rendered below the title. */
  description?: ReactNode;
  /** 主页面默认一级标题。嵌入面板按所在页面的层级显式选择。 */
  component?: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
  variant?: TypographyProps['variant'];
  sx?: SxProps<Theme>;
};
