import { useEffect, useState } from 'react';

import type { AgentTurn } from '@/stores/useAgentStore';

import { useAgentRun } from '@/lib/agent-run';
import { liveActivity } from '@/lib/agent-turns';
import { translate, useT } from '@/lib/i18n';
import { useLocaleStore } from '@/lib/i18n/useLocaleStore';

export const STALL_HINT_MS = 20_000;

/** The parts of the live status line, separated so they can be tested. */
export function runStatusParts(
  turn: AgentTurn,
  now: number,
  waitingForApproval: boolean,
  lastEventAt: number
): { activity: string; elapsed: string; round: string; rate: string; stalled: boolean } {
  const t = (key: string, vars?: Record<string, string | number>) =>
    translate(useLocaleStore.getState().locale, key, vars);
  const seconds = Math.max(0, Math.floor((now - turn.startedAt) / 1000));
  const running = turn.items.some((item) => item.kind === 'step' && item.step.status === 'running');
  return {
    activity: liveActivity(turn, waitingForApproval),
    elapsed:
      seconds < 60
        ? t('agent.elapsedSec', { count: seconds })
        : t('agent.elapsedMin', { min: Math.floor(seconds / 60), sec: seconds % 60 }),
    round:
      turn.round !== undefined
        ? turn.maxRounds
          ? t('agent.roundOf', { round: turn.round + 1, max: turn.maxRounds })
          : t('agent.roundOnly', { round: turn.round + 1 })
        : '',
    rate:
      turn.lastRate && turn.lastRate > 0
        ? t('agent.tokensPerSec', { rate: turn.lastRate.toFixed(turn.lastRate < 10 ? 1 : 0) })
        : '',
    stalled:
      !waitingForApproval &&
      !running &&
      lastEventAt > 0 &&
      now - Math.max(lastEventAt, turn.startedAt) > STALL_HINT_MS,
  };
}

/** One quiet line that always says what the running turn is doing. */
export function RunStatus({ turn }: { turn: AgentTurn }) {
  const t = useT();
  const waiting = useAgentRun((state) => Boolean(state.approval));
  const lastEventAt = useAgentRun((state) => state.lastEventAt);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const parts = runStatusParts(turn, Math.max(now, turn.startedAt), waiting, lastEventAt);
  const meta = [parts.elapsed, parts.round, parts.rate].filter(Boolean).join(', ');
  return (
    <div className={`ls-run${waiting ? ' is-waiting' : ''}`}>
      <span className="ls-run-pulse" aria-hidden="true" />
      {/* Only the activity is announced; the ticking numbers are not. */}
      <span role="status" className="ls-run-activity">
        {parts.activity}
      </span>
      <span className="ls-run-meta" aria-hidden="true">
        {meta}
      </span>
      <kbd className="ls-run-esc" aria-hidden="true">
        {t('agent.escToStop')}
      </kbd>
      {parts.stalled && <p className="ls-run-hint">{t('agent.stallHint')}</p>}
    </div>
  );
}
