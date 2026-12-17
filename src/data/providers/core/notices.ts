// Which sources to mention in the small "couldn't load" notice: those whose
// latest attempt during this visit failed. A source that later succeeds, or
// one the reader dismissed, drops out until it fails again.
import { PROVIDER_LABEL } from './labels';
import type { ProviderId, ProviderStatus } from './types';

export const SAVED_COPY = 'served an older saved copy';

export interface SourceNotice {
  id: ProviderId;
  label: string;
  /** 'failed': nothing shown for it. 'saved': an older saved copy is shown. */
  kind: 'failed' | 'saved';
}

export function sourceNotices(
  store: Partial<Record<ProviderId, ProviderStatus>>,
  since: number,
  dismissed: Partial<Record<ProviderId, number>> = {}
): SourceNotice[] {
  const seen = new Set<string>();
  const out: SourceNotice[] = [];
  for (const s of Object.values(store)) {
    if (!s?.lastFailure || s.lastFailure < since) continue;
    if (s.lastSuccess && s.lastSuccess > s.lastFailure) continue;
    if ((dismissed[s.id] ?? 0) >= s.lastFailure) continue;
    const label = PROVIDER_LABEL[s.id] ?? s.id;
    if (seen.has(label)) continue; // e.g. both radar sources
    seen.add(label);
    out.push({ id: s.id, label, kind: s.lastError === SAVED_COPY ? 'saved' : 'failed' });
  }
  return out;
}

/** "earthquakes", "earthquakes and tides", "earthquakes, tides and radar". */
export function listWords(words: string[]): string {
  if (words.length < 2) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}
