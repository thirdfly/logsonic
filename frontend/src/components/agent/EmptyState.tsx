import { Database, Settings } from 'lucide-react';

import type { ReactNode } from 'react';

import { compactNumber } from '@/lib/agent-results';
import { useT } from '@/lib/i18n';

export type SourceSummary = { name: string; rows?: number; first?: string; last?: string };

type T = ReturnType<typeof useT>;

/** Starter questions that name the user's own sources. */
export function starterQuestions(sources: SourceSummary[], t: T): string[] {
  if (!sources.length) return [];
  const biggest = [...sources].sort((a, b) => (b.rows ?? 0) - (a.rows ?? 0))[0];
  const list = [
    t('agent.starterSourceErrors', { source: biggest.name }),
    t('agent.starterSpike'),
  ];
  if (sources.length > 1) {
    const other = sources.find((source) => source.name !== biggest.name)!;
    list.push(t('agent.starterAlign', { other: other.name, biggest: biggest.name }));
  } else {
    list.push(t('agent.starterCompare'));
  }
  return list;
}

const span = (first?: string, last?: string) => {
  if (!first || !last) return '';
  const a = new Date(first);
  const b = new Date(last);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return '';
  const day = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return day(a) === day(b) ? `${day(a)}, ${time(a)}–${time(b)}` : `${day(a)} – ${day(b)}`;
};

export function SetupCard({ reason, onSettings }: { reason: string; onSettings: () => void }) {
  const t = useT();
  return (
    <div className="ls-agent-setup" role="alert">
      <strong>{t('agent.setupTitle')}</strong>
      <p>{reason}</p>
      <p className="ls-agent-setup-help">{t('agent.setupHelp')}</p>
      <button type="button" className="ls-agent-setup-button" onClick={onSettings}>
        <Settings size={13} aria-hidden="true" /> {t('agent.openAgentSettings')}
      </button>
    </div>
  );
}

export function EmptyState({
  sources,
  disabled,
  setup,
  onSend,
  onPrefill,
}: {
  sources: SourceSummary[];
  disabled: boolean;
  setup: ReactNode;
  onSend: (text: string) => void;
  onPrefill: (text: string) => void;
}) {
  const t = useT();
  const starters = starterQuestions(sources, t);
  const bring = [t('agent.bringImport'), t('agent.bringCloudwatch')];
  return (
    <div className="ls-agent-empty">
      <h2>{t('agent.emptyTitle')}</h2>
      <p>{t('agent.emptyDesc')}</p>
      {setup}
      {sources.length > 0 && (
        <ul className="ls-agent-sources" aria-label={t('agent.indexedSources')}>
          {sources.slice(0, 4).map((source) => (
            <li key={source.name}>
              <button
                type="button"
                disabled={disabled}
                title={t('agent.askAbout', { name: source.name })}
                onClick={() => onPrefill(t('agent.prefillSource', { name: source.name }))}
              >
                <Database size={12} aria-hidden="true" />
                <span className="ls-agent-source-name">{source.name}</span>
                {source.rows !== undefined && (
                  <span>{t('agent.rowsShort', { count: compactNumber(source.rows) })}</span>
                )}
                <small>{span(source.first, source.last)}</small>
              </button>
            </li>
          ))}
          {sources.length > 4 && (
            <li className="ls-agent-sources-more">
              {t('agent.moreSources', { count: sources.length - 4 })}
            </li>
          )}
        </ul>
      )}
      {starters.length > 0 && (
        <div className="ls-agent-prompts" aria-label={t('agent.suggestedQuestions')}>
          {starters.map((prompt) => (
            <button key={prompt} type="button" disabled={disabled} onClick={() => onSend(prompt)}>
              {prompt}
            </button>
          ))}
        </div>
      )}
      <div className="ls-agent-prompts is-secondary" aria-label={t('agent.bringInLogs')}>
        {bring.map((prompt) => (
          <button key={prompt} type="button" disabled={disabled} onClick={() => onPrefill(prompt)}>
            {prompt}
          </button>
        ))}
      </div>
      <p className="ls-agent-tip">
        {t('agent.tipType')} <kbd>/</kbd> {t('agent.tipQuick')} <kbd>@</kbd> {t('agent.tipName')}
      </p>
    </div>
  );
}
