import { memo } from 'react';

import { Markdown } from 'src/components/markdown/markdown';

// ----------------------------------------------------------------------

type Props = {
  content: string;
};

export const ResearchNotePreview = memo(function Preview({ content }: Props) {
  return <Markdown>{content}</Markdown>;
});
