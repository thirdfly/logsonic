import { isHeaderPatternMissing } from './multilinePresets';

import type { ImportFile } from '../types';

import { translate } from '@/lib/i18n';
import { useLocaleStore } from '@/lib/i18n/useLocaleStore';

// Gate reasons are produced outside React (pure util), so resolve the
// locale from the store snapshot; Import.tsx re-renders (and re-runs this)
// when the locale changes because it subscribes via useT.
function gateText(key: string, vars?: Record<string, string | number>): string {
  return translate(useLocaleStore.getState().locale, key, vars);
}

export interface ImportGate {
  disabled: boolean;
  // Short reason rendered under the Import button when disabled.
  reason: string | null;
}

// Whether a file's timestamp verdict still needs the user's confirmation.
export function fileNeedsTimestampConfirmation(f: ImportFile): boolean {
  return (
    !!f.timestampInference &&
    (f.timestampInference.status === 'ambiguous' || f.timestampInference.status === 'missing') &&
    !f.timestampConfirmed
  );
}

// The same gates the wizard's Next button enforced on its pattern step,
// in the order the user can act on them, each with the reason the button
// shows. Empty file list is handled by the caller (no button at all).
export function importGate(files: ImportFile[], isUploading: boolean): ImportGate {
  if (isUploading) return { disabled: true, reason: null };
  const detecting = files.filter(
    (f) => f.detectionStatus === 'detecting' || f.detectionStatus === 'pending'
  ).length;
  if (detecting > 0) {
    return {
      disabled: true,
      reason: gateText('import.gateDetecting', {
        count: detecting,
        unit: detecting === 1 ? 'file' : 'files',
      }),
    };
  }
  const badRegex = files.filter((f) => isHeaderPatternMissing(f.sessionOptions.multiline));
  if (badRegex.length > 0) {
    return {
      disabled: true,
      reason:
        badRegex.length === 1
          ? gateText('import.gateFixRegexOne', { name: badRegex[0].fileName })
          : gateText('import.gateFixRegexMany', { count: badRegex.length }),
    };
  }
  const missing = files.filter((f) => !f.selectedPattern).length;
  if (missing > 0) {
    return { disabled: true, reason: gateText('import.gateNeedPattern', { count: missing }) };
  }
  const unconfirmed = files.filter(fileNeedsTimestampConfirmation);
  if (unconfirmed.length > 0) {
    const noneFound = unconfirmed.some((f) => f.timestampInference?.status === 'missing');
    return {
      disabled: true,
      reason: noneFound
        ? gateText('import.gateConfirmMissing')
        : gateText('import.gateResolveAmbiguous'),
    };
  }
  return { disabled: false, reason: null };
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function matchColor(rate: number): string {
  if (rate >= 95) return 'var(--ls-ok)';
  if (rate >= 80) return 'var(--ls-warn)';
  return 'var(--ls-err)';
}
