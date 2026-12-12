import type { MarkdownProps } from 'src/components/markdown/markdown.types';

import { lazy, Suspense } from 'react';

import Skeleton from '@mui/material/Skeleton';

const Renderer = lazy(async () => ({
  default: (await import('src/components/markdown/markdown')).Markdown,
}));
export function Markdown(props: MarkdownProps) {
  return (
    <Suspense fallback={<Skeleton role="status" aria-label="正在加载回答" />}>
      <Renderer {...props} />
    </Suspense>
  );
}
