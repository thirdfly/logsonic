import type { AgentMessage, AgentStreamEvent, AgentWireStep } from '@/lib/agent-stream';
import type { AgentItem, AgentStep, AgentTurn } from '@/stores/useAgentStore';

import { parseOutput, plainError } from '@/lib/agent-results';
import { translate } from '@/lib/i18n';
import { useLocaleStore } from '@/lib/i18n/useLocaleStore';

/** Translate outside React, against the persisted locale. */
const t = (key: string, vars?: Record<string, string | number>) =>
  translate(useLocaleStore.getState().locale, key, vars);

/** One of the "{count} event(s)" phrases, picked by the number. */
const countPhrase = (base: string, n: number) =>
  t(`agent.${base}${n === 1 ? 'One' : 'Many'}`, { count: n.toLocaleString() });

const toolNames: Record<string, string> = {
  ingest_local: 'agent.toolIngestLocal',
  ingest_remote: 'agent.toolIngestRemote',
  ingest_cloudwatch: 'agent.toolIngestCloudwatch',
  list_sources: 'agent.toolListSources',
  query_logs: 'agent.toolQueryLogs',
  search_logs: 'agent.toolSearchLogs',
  analyze_logs: 'agent.toolAnalyzeLogs',
  facet_logs: 'agent.toolFacetLogs',
  log_histogram: 'agent.toolLogHistogram',
  log_context: 'agent.toolLogContext',
  compare_windows: 'agent.toolCompareWindows',
  log_patterns: 'agent.toolLogPatterns',
  save_view: 'agent.toolSaveView',
  ui_get_state: 'agent.toolUiGetState',
  ui_navigate: 'agent.toolUiNavigate',
  ui_show_view: 'agent.toolUiShowView',
  ui_set_query: 'agent.toolUiSetQuery',
  ui_set_time: 'agent.toolUiSetTime',
  ui_set_sources: 'agent.toolUiSetSources',
  ui_set_columns: 'agent.toolUiSetColumns',
  ui_set_column_widths: 'agent.toolUiSetColumnWidths',
  ui_add_filter: 'agent.toolUiAddFilter',
  ui_remove_filter: 'agent.toolUiRemoveFilter',
  ui_clear_filters: 'agent.toolUiClearFilters',
  ui_set_sort: 'agent.toolUiSetSort',
  ui_set_page: 'agent.toolUiSetPage',
  ui_fields_panel: 'agent.toolUiFieldsPanel',
  ui_sidebar: 'agent.toolUiSidebar',
  ui_open_workspace: 'agent.toolUiOpenWorkspace',
  ui_list_workspaces: 'agent.toolUiListWorkspaces',
  ui_get_workspace: 'agent.toolUiGetWorkspace',
  ui_save_workspace: 'agent.toolUiSaveWorkspace',
  ui_set_viewer_options: 'agent.toolUiSetViewerOptions',
  ui_run_search: 'agent.toolUiRunSearch',
};

/** Splits mcp__<server>__<tool> into its parts, or null for LogSonic tools. */
export function externalTool(tool: string): { server: string; name: string } | null {
  const match = /^mcp__([A-Za-z0-9_-]+?)__(.+)$/.exec(tool);
  return match ? { server: match[1], name: match[2] } : null;
}

export function toolLabel(tool: string): string {
  const external = externalTool(tool);
  if (external) return `${external.server} · ${external.name}`;
  const key = toolNames[tool];
  if (key) return t(key);
  return tool.replace(/_/g, ' ').replace(/^./, (first) => first.toUpperCase());
}

export function stepError(step: AgentStep): string | null {
  const output = parseOutput(step.output);
  if (output && typeof output === 'object' && 'error' in output) {
    const error = (output as { error: unknown }).error;
    if (typeof error === 'string') return error;
  }
  return step.status === 'error' ? t('agent.didNotFinish') : null;
}

export const plural = (n: number, word: string) =>
  `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

function firstString(input: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    if (typeof input[key] === 'string' && input[key]) return input[key] as string;
  }
  return null;
}

export function stepSummary(step: AgentStep): string {
  if (step.status === 'running') {
    return (
      firstString(step.input || {}, ['query', 'path', 'url', 'log_group', 'source']) ||
      t('agent.working')
    );
  }
  const error = stepError(step);
  if (error)
    return step.status === 'error' && error !== t('agent.didNotFinish') ? plainError(error) : error;
  const output = parseOutput(step.output);
  if (output && typeof output === 'object' && !Array.isArray(output)) {
    const value = output as Record<string, unknown>;
    if (step.tool.startsWith('ui_') && typeof value.summary === 'string' && value.summary.trim()) {
      const line = value.summary.trim();
      return line.length > 120 ? `${line.slice(0, 119)}…` : line;
    }
    const visible = value.visible as Record<string, unknown> | undefined;
    if (visible && typeof visible === 'object' && typeof visible.rows_total === 'number') {
      return countPhrase('matchingOnScreen', visible.rows_total);
    }
    const state = value.state as Record<string, unknown> | undefined;
    if (state && typeof state === 'object' && typeof state.result_count === 'number') {
      return countPhrase('matchingOnScreen', state.result_count);
    }
    if (Array.isArray(value.buckets) && typeof value.total_count === 'number') {
      return t('agent.eventsInBuckets', {
        events: countPhrase('eventsTotal', value.total_count),
        buckets: countPhrase('bucket', value.buckets.length),
      });
    }
    if (Array.isArray(value.fields)) return countPhrase('fieldsBrokenDown', value.fields.length);
    if (step.tool === 'log_context' && Array.isArray(value.logs)) {
      return countPhrase('nearbyEvent', value.logs.length);
    }
    if (externalTool(step.tool) && typeof value.text === 'string') {
      const first = value.text.split('\n').find((line) => line.trim()) || t('agent.doneFallback');
      return first.length > 120 ? `${first.slice(0, 119)}…` : first;
    }
    if (step.tool === 'log_patterns' && typeof value.scanned === 'number') {
      const patterns = typeof value.distinct_patterns === 'number' ? value.distinct_patterns : 0;
      return t('agent.patternsInEvents', {
        patterns: countPhrase('pattern', patterns),
        scanned: countPhrase('eventsTotal', value.scanned),
      });
    }
    if (step.tool === 'save_view' && typeof value.name === 'string') {
      const rows =
        typeof value.matching_rows === 'number'
          ? ` (${countPhrase('eventsTotal', value.matching_rows)})`
          : '';
      return `${t('agent.savedView', { name: value.name })}${rows}`;
    }
    const baseline = value.baseline as Record<string, unknown> | undefined;
    const incident = value.incident as Record<string, unknown> | undefined;
    if (typeof baseline?.total_count === 'number' && typeof incident?.total_count === 'number') {
      const ratio = typeof value.rate_ratio === 'number' ? t('agent.headlineRatio', { ratio: value.rate_ratio }) : '';
      return `${t('agent.headlineCompare', {
        before: baseline.total_count.toLocaleString(),
        during: incident.total_count.toLocaleString(),
      })}${ratio}`;
    }
    if (typeof value.total_count === 'number') return countPhrase('matchingEvent', value.total_count);
    if (typeof value.rows_stored === 'number')
      return t('agent.eventsImported', { events: countPhrase('eventsTotal', value.rows_stored) });
    if (value.import && typeof value.import === 'object') {
      const stored = (value.import as Record<string, unknown>).rows_stored;
      if (typeof stored === 'number')
        return t('agent.eventsImported', { events: countPhrase('eventsTotal', stored) });
    }
    if (Array.isArray(value.imports)) {
      const stored = value.imports.reduce(
        (sum: number, entry) =>
          sum + (Number((entry as Record<string, unknown>)?.rows_stored) || 0),
        0
      );
      return t('agent.filesEventsImported', {
        files: countPhrase('file', value.imports.length),
        events: countPhrase('eventsTotal', stored),
      });
    }
    if (Array.isArray(value.sources)) return countPhrase('source', value.sources.length);
    if (typeof value.count === 'number') return countPhrase('result', value.count);
    if (Array.isArray(value.logs)) return countPhrase('eventsTotal', value.logs.length);
    if (Array.isArray(value.patterns)) return countPhrase('pattern', value.patterns.length);
    if (typeof value.status === 'string' && value.status.trim()) {
      return value.status.trim().replace(/^./, (c) => c.toUpperCase());
    }
    if (value._truncated === true) return t('agent.resultShortened');
  }
  if (Array.isArray(output)) return countPhrase('item', output.length);
  if (typeof output === 'string' && output.trim()) {
    const first = output.split('\n').find((line) => line.trim()) || '';
    return first.length > 120 ? `${first.slice(0, 119)}…` : first;
  }
  return (
    firstString(step.input || {}, ['query', 'path', 'url', 'log_group', 'source']) ||
    t('agent.doneFallback')
  );
}

const wireToStep = (wire: AgentWireStep, fallbackId: string): AgentStep => {
  const failed =
    wire.is_error === true ||
    Boolean(wire.output && typeof wire.output === 'object' && 'error' in wire.output);
  const step: AgentStep = {
    id: wire.id || fallbackId,
    tool: wire.tool,
    input: wire.input && typeof wire.input === 'object' ? wire.input : {},
    output: wire.output,
    status: failed ? 'error' : 'done',
  };
  if (typeof wire.ms === 'number' && Number.isFinite(wire.ms) && wire.ms >= 0) step.ms = wire.ms;
  return step;
};

/** Index of the newest item of a kind and round, if no step came after it. */
const openItem = (items: AgentItem[], kind: 'text' | 'thinking', round: number): number => {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item.kind === 'step') return -1;
    if (item.kind === kind) return item.round === round ? i : -1;
  }
  return -1;
};

/** Close the newest open thinking block, recording how long it took. */
const closeThinking = (items: AgentItem[], now: number): AgentItem[] => {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item.kind === 'thinking') {
      if (item.ms !== undefined) return items;
      const next = items.slice();
      next[i] = { ...item, ms: Math.max(0, now - item.startedAt) };
      return next;
    }
  }
  return items;
};

/** Settle a turn the user stopped: neutral, keeps partial text and finished steps. */
export function stopTurn(turn: AgentTurn): AgentTurn {
  if (!turn.pending) return turn;
  const now = Date.now();
  const items = closeThinking(turn.items, now).map((item) =>
    item.kind === 'step' && item.step.status === 'running'
      ? { kind: 'step' as const, step: { ...item.step, status: 'error' as const } }
      : item
  );
  return { ...turn, items, pending: false, stopped: true, finishedAt: now };
}

/** Fold one stream event into a turn. Pure apart from the clock, so it is easy to test. */
export function reduceTurn(turn: AgentTurn, event: AgentStreamEvent): AgentTurn {
  const now = Date.now();
  // Any event other than more thinking ends the current thinking block.
  let items = event.type === 'thinking' ? turn.items.slice() : closeThinking(turn.items, now);
  if (items === turn.items) items = turn.items.slice();
  switch (event.type) {
    case 'approval_required':
      return turn;
    case 'context':
      return {
        ...turn,
        context: {
          sources: event.sources,
          rows: event.rows,
          ui_connected: event.ui_connected,
          profile: event.profile,
          context_window: event.context_window,
        },
      };
    case 'round':
      return { ...turn, items, round: event.round, maxRounds: event.max_rounds ?? turn.maxRounds };
    case 'usage': {
      const usage = turn.usage ?? { input_tokens: 0, output_tokens: 0, model_ms: 0 };
      const rate =
        event.output_tokens > 0 && event.ms > 0
          ? Math.round((event.output_tokens / event.ms) * 1000 * 10) / 10
          : turn.lastRate;
      return {
        ...turn,
        items,
        usage: {
          input_tokens: usage.input_tokens + event.input_tokens,
          output_tokens: usage.output_tokens + event.output_tokens,
          model_ms: usage.model_ms + event.ms,
        },
        lastRate: rate,
      };
    }
    case 'notice':
      items.push({ kind: 'notice', notice: event.kind, message: event.message });
      return { ...turn, items };
    case 'thinking': {
      if (!event.delta) return turn;
      const index = openItem(items, 'thinking', event.round);
      const open = index >= 0 ? items[index] : null;
      if (open && open.kind === 'thinking' && open.ms === undefined) {
        items[index] = { ...open, text: open.text + event.delta };
      } else {
        items.push({ kind: 'thinking', round: event.round, text: event.delta, startedAt: now });
      }
      return { ...turn, items };
    }
    case 'text': {
      const index = openItem(items, 'text', event.round);
      const open = index >= 0 ? items[index] : null;
      if (open && open.kind === 'text') {
        items[index] = { ...open, text: open.text + event.delta };
      } else {
        items.push({ kind: 'text', round: event.round, text: event.delta });
      }
      return { ...turn, items };
    }
    case 'step_start':
      items.push({
        kind: 'step',
        step: {
          id: event.id || `start-${items.length}`,
          tool: event.tool,
          input: event.input,
          status: 'running',
        },
      });
      return { ...turn, items };
    case 'step': {
      const step = wireToStep(event.step, `step-${items.length}`);
      let index = items.findIndex((item) => item.kind === 'step' && item.step.id === step.id);
      if (index < 0 && !event.step.id) {
        // No call id: pair with the earliest still-running step of the same tool.
        index = items.findIndex(
          (item) =>
            item.kind === 'step' && item.step.status === 'running' && item.step.tool === step.tool
        );
        if (index >= 0) step.id = (items[index] as { step: AgentStep }).step.id;
      }
      if (index >= 0) items[index] = { kind: 'step', step };
      else items.push({ kind: 'step', step });
      return { ...turn, items };
    }
    case 'done':
    case 'error': {
      // Non-streaming servers send every step only at the end.
      const known = new Set(items.flatMap((item) => (item.kind === 'step' ? [item.step.id] : [])));
      event.steps.forEach((wire, index) => {
        const step = wireToStep(wire, `final-${index}`);
        if (!known.has(step.id)) items.push({ kind: 'step', step });
      });
      const settled: AgentItem[] = items.map((item) =>
        item.kind === 'step' && item.step.status === 'running'
          ? { kind: 'step', step: { ...item.step, status: 'error' } }
          : item
      );
      const stats = event.stats ? { stats: event.stats } : {};
      if (event.type === 'done') {
        const streamed = settled.some((item) => item.kind === 'text' && item.text.trim());
        if (!streamed && event.answer)
          settled.push({ kind: 'text', round: 999, text: event.answer });
        return {
          ...turn,
          ...stats,
          ...(event.grounding ? { grounding: event.grounding } : {}),
          ...(event.partial ? { partial: true } : {}),
          items: settled,
          answer: event.answer,
          error: event.answer ? undefined : 'The agent returned no answer.',
          pending: false,
          finishedAt: now,
        };
      }
      return {
        ...turn,
        ...stats,
        items: settled,
        error: event.error,
        pending: false,
        finishedAt: now,
      };
    }
  }
  return turn;
}

/** The prose the agent wrote in a turn (all rounds), for copying a stopped or partial turn. */
export const turnText = (turn: AgentTurn): string =>
  turn.answer ||
  turn.items
    .flatMap((item) => (item.kind === 'text' && item.text.trim() ? [item.text.trim()] : []))
    .join('\n\n');

const MAX_HISTORY_TURNS = 14;
const MAX_MESSAGE_CHARS = 8000;

const clip = (text: string, limit: number) =>
  text.length > limit ? `${text.slice(0, limit - 1)}…` : text;

/** What the agent did in a turn, so a follow-up knows what is already imported or found. */
const actionDigest = (turn: AgentTurn): string => {
  const lines = turn.items.flatMap((item) => {
    if (item.kind !== 'step') return [];
    const input = JSON.stringify(item.step.input ?? {});
    return [`- ${item.step.tool} ${clip(input, 160)} -> ${clip(stepSummary(item.step), 120)}`];
  });
  return lines.length ? `\n\n[Tools used in this turn]\n${clip(lines.join('\n'), 1500)}` : '';
};

export function buildMessages(turns: AgentTurn[]): AgentMessage[] {
  const recent = turns.slice(-MAX_HISTORY_TURNS);
  const messages: AgentMessage[] = [];
  recent.forEach((turn, index) => {
    const isLast = index === recent.length - 1;
    messages.push({ role: 'user', content: clip(turn.user, MAX_MESSAGE_CHARS) });
    if (isLast) return;
    const partial = turnText(turn);
    const reply = turn.stopped
      ? `${partial ? `${partial}\n\n` : ''}(stopped by the user)`
      : turn.answer || (turn.error ? `(The previous request failed: ${turn.error})` : '');
    const content = clip(reply, MAX_MESSAGE_CHARS - 1700) + actionDigest(turn);
    messages.push({ role: 'assistant', content: content.trim() || '(no answer)' });
  });
  return messages;
}

/** What a pending turn is doing right now, in plain words. */
export function liveActivity(turn: AgentTurn, waitingForApproval: boolean): string {
  if (waitingForApproval) return t('agent.activityWaiting');
  const last = turn.items[turn.items.length - 1];
  const running = [...turn.items]
    .reverse()
    .find((item) => item.kind === 'step' && item.step.status === 'running');
  if (running && running.kind === 'step')
    return t('agent.activityRunning', { tool: toolLabel(running.step.tool).toLowerCase() });
  if (last?.kind === 'thinking' && last.ms === undefined) return t('agent.activityThinking');
  if (last?.kind === 'text' && last.text) return t('agent.activityWriting');
  if (!turn.items.length)
    return turn.round === undefined ? t('agent.activityStarting') : t('agent.activityThinking');
  return t('agent.activityReading');
}
