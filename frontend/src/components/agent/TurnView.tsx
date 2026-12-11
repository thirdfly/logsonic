import {
  AlertTriangle,
  Check,
  ChevronRight,
  Copy,
  Info,
  Pencil,
  RefreshCw,
  RotateCcw,
  Table2,
} from 'lucide-react';
import { memo, useMemo, useState, type ReactNode } from 'react';

import { AgentMarkdown } from './AgentMarkdown';
import { RunStatus } from './RunStatus';
import { StepRow } from './StepRow';
import { useShowView } from './useShowView';

import type { AgentItem, AgentTurn } from '@/stores/useAgentStore';

import { buildEvidenceIndex, evidenceStep, viewForStep } from '@/lib/agent-evidence';
import { turnElapsedMs, turnTokens } from '@/lib/agent-export';
import { compactNumber, formatMs } from '@/lib/agent-results';
import { deriveSuggestions } from '@/lib/agent-suggest';
import { turnText } from '@/lib/agent-turns';
import { useT } from '@/lib/i18n';

type T = ReturnType<typeof useT>;

type Group =
  | { kind: 'text'; key: string; text: string }
  | { kind: 'thinking'; key: string; text: string; ms?: number }
  | { kind: 'trail'; key: string; items: Array<Extract<AgentItem, { kind: 'step' | 'notice' }>> };

/** Steps and notices that follow each other form one trail; prose and thinking stand alone. */
export const groupItems = (items: AgentItem[]): Group[] => {
  const groups: Group[] = [];
  items.forEach((item, index) => {
    if (item.kind === 'text') {
      if (item.text.trim()) groups.push({ kind: 'text', key: `t${index}`, text: item.text });
    } else if (item.kind === 'thinking') {
      if (item.text.trim())
        groups.push({ kind: 'thinking', key: `k${index}`, text: item.text, ms: item.ms });
    } else {
      const last = groups[groups.length - 1];
      if (last?.kind === 'trail') last.items.push(item);
      else groups.push({ kind: 'trail', key: `s${index}`, items: [item] });
    }
  });
  return groups;
};

function useCopy(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false);
  return [
    copied,
    (text: string) => {
      void navigator.clipboard?.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    },
  ];
}

function Thought({ text, ms, t }: { text: string; ms?: number; t: T }) {
  const label =
    ms === undefined
      ? t('agent.thinking')
      : t('agent.thoughtFor', { sec: Math.max(1, Math.round(ms / 1000)) });
  return (
    <details className="ls-thought">
      <summary>
        <ChevronRight size={12} className="ls-thought-chevron" aria-hidden="true" />
        {label}
      </summary>
      <p>{text.trim()}</p>
    </details>
  );
}

function ContextMeter({ used, total, t }: { used: number; total: number; t: T }) {
  const share = Math.min(1, used / total);
  const label = t('agent.contextMeter', {
    used: compactNumber(used),
    total: compactNumber(total),
  });
  return (
    <span
      className={`ls-meter${share > 0.85 ? ' is-high' : ''}`}
      title={label}
      role="img"
      aria-label={label}
    >
      <i style={{ width: `${Math.max(4, share * 100)}%` }} />
    </span>
  );
}

function Grounding({ unverified, t }: { unverified: string[]; t: T }) {
  const count = unverified.length;
  return (
    <details className="ls-grounding">
      <summary>
        <AlertTriangle size={12} aria-hidden="true" />
        {t(`agent.grounding${count === 1 ? 'One' : 'Many'}`, { count })}
      </summary>
      <ul>
        {unverified.map((value) => (
          <li key={value}>
            <code>{value}</code>
          </li>
        ))}
      </ul>
    </details>
  );
}

function MetaButton({
  onClick,
  icon,
  children,
  label,
  disabled,
}: {
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} aria-label={label} disabled={disabled}>
      {icon}
      {children}
    </button>
  );
}

export type TurnActions = {
  onRetry: () => void;
  onEdit: (text: string) => void;
  onSend: (text: string) => void;
};

export const TurnView = memo(function TurnView({
  turn,
  isLast,
  locked,
  actions,
}: {
  turn: AgentTurn;
  isLast: boolean;
  /** A run is going (any investigation) or the agent is unavailable. */
  locked: boolean;
  actions: TurnActions;
}) {
  const t = useT();
  const groups = useMemo(() => groupItems(turn.items), [turn.items]);
  const finished = !turn.pending;
  const evidenceIndex = useMemo(
    () => (finished ? buildEvidenceIndex(turn) : null),
    [finished, turn]
  );
  const { show, error: showError, note: showNote } = useShowView();
  const evidence = useMemo(
    () =>
      evidenceIndex
        ? { index: evidenceIndex, show: (view: Parameters<typeof show>[0]) => void show(view) }
        : null,
    // show is stable enough per render; the index drives updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [evidenceIndex]
  );
  const [copiedAnswer, copyAnswer] = useCopy();
  const [copiedQuestion, copyQuestion] = useCopy();
  const lastItem = turn.items[turn.items.length - 1];
  const steps = turn.items.filter((item) => item.kind === 'step').length;
  const text = turnText(turn);
  const proofStep = finished ? evidenceStep(turn) : null;
  const suggestions = useMemo(
    () => (isLast && finished && turn.answer ? deriveSuggestions(turn) : []),
    [isLast, finished, turn]
  );
  const elapsed = turnElapsedMs(turn);
  const tokens = turnTokens(turn);
  const window_ = turn.stats?.context_window || turn.context?.context_window || 0;
  const used = turn.stats?.context_tokens || 0;
  const countPhrase = (base: string, count: number) =>
    t(`agent.${base}${count === 1 ? 'One' : 'Many'}`, { count });

  return (
    <div className="ls-turn">
      <div className="ls-turn-user">
        <p>{turn.user}</p>
        <div className="ls-turn-user-actions">
          <button
            type="button"
            aria-label={t('agent.copyQuestion')}
            title={copiedQuestion ? t('agent.copied') : t('agent.copyQuestion')}
            onClick={() => copyQuestion(turn.user)}
          >
            {copiedQuestion ? <Check size={12} /> : <Copy size={12} />}
          </button>
          {isLast && finished && (
            <button
              type="button"
              aria-label={t('agent.editQuestion')}
              title={t('agent.editAgainTitle')}
              disabled={locked}
              onClick={() => actions.onEdit(turn.user)}
            >
              <Pencil size={12} />
            </button>
          )}
        </div>
      </div>
      <div className="ls-turn-agent">
        {groups.map((group) => {
          if (group.kind === 'thinking')
            return <Thought key={group.key} text={group.text} ms={group.ms} t={t} />;
          if (group.kind === 'text')
            return <AgentMarkdown key={group.key} text={group.text} evidence={evidence} />;
          return (
            <ol key={group.key} className="ls-trail" aria-label={t('agent.agentActions')}>
              {group.items.map((item, index) =>
                item.kind === 'step' ? (
                  <StepRow key={item.step.id} step={item.step} />
                ) : (
                  <li key={`n${index}`} className="ls-notice">
                    <span className="ls-notice-node" aria-hidden="true">
                      <Info size={11} />
                    </span>
                    <span>{item.message}</span>
                  </li>
                )
              )}
            </ol>
          );
        })}
        {turn.pending && lastItem?.kind === 'text' && lastItem.text && (
          <span className="ls-caret" aria-hidden="true" />
        )}
        {turn.pending && <RunStatus turn={turn} />}
        {turn.partial && finished && (
          <span className="ls-turn-partial">{t('agent.partialAnswer')}</span>
        )}
        {turn.grounding && turn.grounding.unverified.length > 0 && (
          <Grounding unverified={turn.grounding.unverified} t={t} />
        )}
        {turn.error && (
          <div className="ls-turn-error" role="alert">
            <span>{turn.error}</span>
            {isLast && (
              <button type="button" onClick={actions.onRetry} disabled={locked}>
                <RotateCcw size={12} /> {t('agent.retry')}
              </button>
            )}
          </div>
        )}
        {turn.stopped && (
          <div className="ls-turn-stopped">
            <span>{t('agent.stopped')}</span>
            {isLast && (
              <button type="button" onClick={actions.onRetry} disabled={locked}>
                <RotateCcw size={12} /> {t('agent.retry')}
              </button>
            )}
          </div>
        )}
        {finished && (turn.answer || turn.stopped) && (
          <div className="ls-turn-meta">
            <span className="ls-turn-stats">
              {[
                elapsed !== null ? formatMs(elapsed) : '',
                steps ? countPhrase('action', steps) : '',
                tokens ? t('agent.tokensCount', { count: compactNumber(tokens) }) : '',
              ]
                .filter(Boolean)
                .join(', ')}
              {window_ > 0 && used > 0 && (
                <ContextMeter used={used} total={window_} t={t} />
              )}
            </span>
            <span className="ls-turn-actions">
              {proofStep && turn.answer && (
                <MetaButton
                  icon={<Table2 size={12} />}
                  onClick={() => {
                    const view = viewForStep(proofStep);
                    if (view) void show(view, proofStep.id);
                  }}
                >
                  {t('agent.showEvidence')}
                </MetaButton>
              )}
              {text && (
                <MetaButton
                  icon={copiedAnswer ? <Check size={12} /> : <Copy size={12} />}
                  onClick={() => copyAnswer(text)}
                >
                  {copiedAnswer ? t('agent.copied') : t('agent.copyAnswer')}
                </MetaButton>
              )}
              {isLast && turn.answer && (
                <MetaButton
                  icon={<RefreshCw size={12} />}
                  onClick={actions.onRetry}
                  label={t('agent.regenerate')}
                  disabled={locked}
                >
                  {t('agent.regenerate')}
                </MetaButton>
              )}
            </span>
          </div>
        )}
        {showError && <p className="ls-step-apply-error">{showError}</p>}
        {showNote && !showError && <p className="ls-step-apply-note">{showNote}</p>}
        {suggestions.length > 0 && (
          <div className="ls-suggest" aria-label={t('agent.suggestedFollowUps')}>
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                disabled={locked}
                onClick={() => actions.onSend(suggestion)}
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});
