import { CompletedRunPicker } from './completed-run-picker';

import type { GenerateFormProps, GenerateBacktestParams } from './types';

type Props = GenerateFormProps<GenerateBacktestParams> & { compact?: boolean };

export function GenerateFormBacktest({ value, onChange, onValidChange, compact = false }: Props) {
  return (
    <CompletedRunPicker
      runId={value.runId}
      onChange={(runId) => onChange({ runId })}
      onValidChange={onValidChange}
      allowManual={!compact}
    />
  );
}
