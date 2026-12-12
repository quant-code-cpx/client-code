import { fPctChg, yuanToYi, fSignedFlowYi } from 'src/utils/format-number';

export function signedScatterPercent(value: number | null | undefined): string {
  return Number.isFinite(value) ? fPctChg(value) : '—';
}

export function signedScatterYi(value: number | null | undefined): string {
  return fSignedFlowYi(yuanToYi(value));
}
