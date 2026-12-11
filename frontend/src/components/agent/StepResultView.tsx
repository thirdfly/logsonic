import type { ReactNode } from 'react';

import {
  clipText,
  clockOf,
  compactNumber,
  type Ranked,
  type ResultRow,
  type StepResult,
} from '@/lib/agent-results';
import { translate, useT } from '@/lib/i18n';
import { useLocaleStore } from '@/lib/i18n/useLocaleStore';

/**
 * The trail's compact result renderers: what came back from a tool, drawn so
 * an operator can check the agent's work at a glance without opening JSON.
 */

const n = (value: number) => compactNumber(value);

/** A tiny bar histogram. Bars share one accent; the peak bar is solid. */
export function Sparkline({
  counts,
  peakIndex,
  label,
  className = '',
}: {
  counts: number[];
  peakIndex: number;
  label: string;
  className?: string;
}) {
  const max = Math.max(1, ...counts);
  const width = Math.max(counts.length, 1);
  return (
    <svg
      className={`ls-spark ${className}`}
      viewBox={`0 0 ${width} 20`}
      preserveAspectRatio="none"
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
    >
      <line x1="0" y1="19.75" x2={width} y2="19.75" className="ls-spark-base" />
      {counts.map((count, index) => {
        const h = count > 0 ? Math.max(1.5, (count / max) * 19) : 0;
        return h ? (
          <rect
            key={index}
            x={index + 0.12}
            y={19.5 - h}
            width={0.76}
            height={h}
            className={index === peakIndex ? 'is-peak' : undefined}
          />
        ) : null;
      })}
    </svg>
  );
}

const levelClass = (level?: string) => {
  const l = (level || '').toLowerCase();
  if (/^(err|error|fatal|crit|critical|alert|emerg|panic|severe)/.test(l)) return 'is-err';
  if (/^warn/.test(l)) return 'is-warn';
  if (/^(info|notice)/.test(l)) return 'is-info';
  if (/^(debug|trace)/.test(l)) return 'is-debug';
  return '';
};

function Rows({ rows }: { rows: ResultRow[] }) {
  return (
    <ul className="ls-res-rows">
      {rows.map((row, index) => (
        <li
          key={index}
          title={[row.time, row.level, row.source, row.message].filter(Boolean).join('  ')}
        >
          {row.time && <time>{clockOf(row.time)}</time>}
          {row.level && (
            <span className={`ls-res-level ${levelClass(row.level)}`}>{row.level}</span>
          )}
          <span className="ls-res-msg">{row.message}</span>
        </li>
      ))}
    </ul>
  );
}

function Bars({ values, label }: { values: Ranked[]; label: string }) {
  const t = useT();
  const max = Math.max(1, ...values.map((v) => v.count));
  return (
    <ol className="ls-res-bars" aria-label={label}>
      {values.map((value) => (
        <li key={value.value}>
          <span className="ls-res-bar-label" title={value.value}>
            {value.value || t('agent.emptyValue')}
          </span>
          <span className="ls-res-bar-track" aria-hidden="true">
            <i style={{ width: `${Math.max(2, (value.count / max) * 100)}%` }} />
          </span>
          <span className="ls-res-bar-count">{n(value.count)}</span>
        </li>
      ))}
    </ol>
  );
}

const Caption = ({ children }: { children: ReactNode }) => (
  <p className="ls-res-caption">{children}</p>
);

const spanText = (first?: string, last?: string) => {
  if (!first || !last) return '';
  const day = (t: string) => t.slice(0, 10);
  return day(first) === day(last)
    ? `${day(first)} ${clockOf(first, false)}–${clockOf(last, false)}`
    : `${day(first)} – ${day(last)}`;
};

/** The expanded rendering of a step result. */
export function StepResultView({ result }: { result: StepResult }) {
  const t = useT();
  const countPhrase = (base: string, count: number) =>
    t(`agent.${base}${count === 1 ? 'One' : 'Many'}`, { count });
  switch (result.kind) {
    case 'histogram': {
      const peakIndex = result.peak ? result.counts.indexOf(result.peak.count) : -1;
      if (!result.counts.length) return <Caption>{t('agent.noBuckets')}</Caption>;
      const first = result.starts.find(Boolean);
      const last = [...result.starts].reverse().find(Boolean);
      return (
        <div className="ls-res ls-res-hist">
          <Sparkline
            counts={result.counts}
            peakIndex={peakIndex}
            label={`${t('agent.histLabel', { total: n(result.total) })}${
              result.peak
                ? t('agent.histPeak', {
                    count: result.peak.count,
                    at: clockOf(result.peak.at, false),
                  })
                : ''
            }`}
          />
          <div className="ls-res-axis" aria-hidden="true">
            <span>{first ? clockOf(first, false) : ''}</span>
            {result.peak && (
              <span className="ls-res-peak">
                {result.peak.at
                  ? t('agent.peakAt', {
                      count: n(result.peak.count),
                      at: clockOf(result.peak.at, false),
                    })
                  : t('agent.peakCount', { count: n(result.peak.count) })}
              </span>
            )}
            <span>{last ? clockOf(last, false) : ''}</span>
          </div>
        </div>
      );
    }
    case 'facets':
      if (!result.fields.length) return <Caption>{t('agent.noValues')}</Caption>;
      return (
        <div className="ls-res ls-res-facets">
          {result.fields.slice(0, 4).map((field) => (
            <div key={field.field}>
              <span className="ls-res-field">{field.field}</span>
              <Bars
                values={field.values}
                label={t('agent.topValuesOf', { field: field.field })}
              />
            </div>
          ))}
          {result.fields.length > 4 && (
            <Caption>
              {countPhrase('moreFields', result.fields.length - 4)}
            </Caption>
          )}
        </div>
      );
    case 'rows': {
      const shown = result.rows.length;
      return (
        <div className="ls-res">
          {result.levels && <Bars values={result.levels} label={t('agent.eventsByLevel')} />}
          {shown ? (
            <Rows rows={result.rows} />
          ) : (
            <Caption>
              {result.total
                ? t(`agent.matchingNoRows${result.total === 1 ? 'One' : 'Many'}`, {
                    count: n(result.total),
                  })
                : t('agent.noMatchingEvents')}
            </Caption>
          )}
          {result.total !== undefined && shown > 0 && (
            <Caption>
              {shown < result.total
                ? t('agent.eventsShownOf', { shown, total: n(result.total) })
                : countPhrase('eventsTotal', result.total)}
            </Caption>
          )}
        </div>
      );
    }
    case 'compare': {
      const { baseline, incident, ratio } = result;
      const rate = (w: { perMinute?: number }) =>
        w.perMinute !== undefined ? `${w.perMinute}/min` : '';
      return (
        <div className="ls-res ls-res-compare">
          <div className="ls-res-cmp">
            <div>
              <span>{t('agent.before')}</span>
              <strong>{n(baseline.total)}</strong>
              <small>{rate(baseline)}</small>
            </div>
            <div className="ls-res-cmp-arrow" aria-hidden="true">
              →
            </div>
            <div className="is-incident">
              <span>{t('agent.during')}</span>
              <strong>{n(incident.total)}</strong>
              <small>{rate(incident)}</small>
            </div>
            {ratio !== undefined && ratio !== null && (
              <div className="ls-res-ratio">{t('agent.ratioRate', { ratio })}</div>
            )}
          </div>
          {result.changes.length > 0 && (
            <ul className="ls-res-changes">
              {result.changes.map((change) => (
                <li key={change.key}>
                  <span title={change.key}>{change.key}</span>
                  <span>
                    {n(change.baseline)} → {n(change.incident)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    }
    case 'patterns':
      return (
        <div className="ls-res">
          <span className="ls-res-field">
            {result.order === 'rare' ? t('agent.rarest') : t('agent.mostCommon')}
          </span>
          <ul className="ls-res-patterns">
            {result.patterns.map((pattern, index) => (
              <li key={index}>
                <span className="ls-res-bar-count">{n(pattern.count)}</span>
                <code title={pattern.template}>{pattern.template}</code>
              </li>
            ))}
          </ul>
          {result.distinct !== undefined && (
            <Caption>
              {countPhrase('distinct', result.distinct)}
              {result.scanned !== undefined
                ? t('agent.inEvents', { count: n(result.scanned) })
                : ''}
            </Caption>
          )}
        </div>
      );
    case 'sources':
      return (
        <ul className="ls-res ls-res-list">
          {result.sources.slice(0, 8).map((source) => (
            <li key={source.name}>
              <span className="ls-res-name" title={source.name}>
                {source.name}
              </span>
              {source.rows !== undefined && (
                <span>{t('agent.rowsShort', { count: n(source.rows) })}</span>
              )}
              <small>{spanText(source.first, source.last)}</small>
            </li>
          ))}
          {result.sources.length > 8 && (
            <li className="ls-res-more">
              {t('agent.moreCount', { count: result.sources.length - 8 })}
            </li>
          )}
        </ul>
      );
    case 'ingest':
      return (
        <div className="ls-res">
          <ul className="ls-res-list">
            {result.files.slice(0, 6).map((file, index) => (
              <li key={`${file.name}-${index}`}>
                <span className="ls-res-name" title={file.name}>
                  {file.name}
                </span>
                <span>{t('agent.rowsShort', { count: n(file.rows) })}</span>
                {file.failed > 0 && (
                  <small className="is-warn">
                    {t('agent.failedCount', { count: n(file.failed) })}
                  </small>
                )}
              </li>
            ))}
          </ul>
          {(result.files.length > 6 || result.skipped > 0) && (
            <Caption>
              {[
                result.files.length > 6
                  ? t('agent.moreFiles', { count: result.files.length - 6 })
                  : '',
                result.skipped > 0 ? t('agent.skippedCount', { count: result.skipped }) : '',
              ]
                .filter(Boolean)
                .join(' ')}
            </Caption>
          )}
        </div>
      );
    case 'saved':
      return (
        <Caption>
          {t('agent.savedView', { name: result.name })}
          {result.rows !== undefined
            ? t('agent.savedWithRows', { count: n(result.rows) })
            : ''}
          {t('agent.savedEnd')}
        </Caption>
      );
    case 'ui':
      return <Caption>{result.text}</Caption>;
    case 'text':
      return <p className="ls-res-text">{result.text}</p>;
    case 'error':
      return <p className="ls-res-error">{result.text}</p>;
    case 'facts':
      return (
        <dl className="ls-res-facts">
          {result.pairs.map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{clipText(value, 80)}</dd>
            </div>
          ))}
        </dl>
      );
  }
}

/** A one-line adornment for the collapsed row, when the result has one that fits. */
export function InlineResult({ result }: { result: StepResult | null }) {
  if (!result) return null;
  if (result.kind === 'histogram' && result.counts.length > 1 && result.peak) {
    return (
      <Sparkline
        className="is-inline"
        counts={result.counts}
        peakIndex={result.counts.indexOf(result.peak.count)}
        label=""
      />
    );
  }
  return null;
}

/** The collapsed summary line for results that can say more than the generic summary. */
export const headline = (result: StepResult | null): string | null => {
  if (!result) return null;
  const t = (key: string, vars?: Record<string, string | number>) =>
    translate(useLocaleStore.getState().locale, key, vars);
  if (result.kind === 'histogram') {
    if (!result.peak) return t('agent.headlineEvents', { count: n(result.total) });
    const at = result.peak.at
      ? t('agent.headlineAt', { at: clockOf(result.peak.at, false) })
      : '';
    return `${t('agent.headlineEventsPeak', {
      count: n(result.total),
      peak: n(result.peak.count),
    })}${at}`;
  }
  if (result.kind === 'facets' && result.fields[0]?.values.length) {
    const field = result.fields[0];
    const top = field.values
      .slice(0, 2)
      .map((value) => `${clipText(value.value, 20)} ${n(value.count)}`)
      .join(', ');
    return `${field.field}: ${top}`;
  }
  if (result.kind === 'compare') {
    return `${t('agent.headlineCompare', {
      before: n(result.baseline.total),
      during: n(result.incident.total),
    })}${
      result.ratio !== undefined ? t('agent.headlineRatio', { ratio: result.ratio }) : ''
    }`;
  }
  if (result.kind === 'ingest') {
    return t(
      `agent.headlineIngest${result.files.length === 1 ? 'One' : 'Many'}`,
      { count: result.files.length, events: n(result.rows) }
    );
  }
  return null;
};
