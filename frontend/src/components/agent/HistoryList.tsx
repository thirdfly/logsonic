import { Download, Pencil, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';

import { downloadSession } from '@/lib/agent-export';
import { translate, useT } from '@/lib/i18n';
import { useLocaleStore } from '@/lib/i18n/useLocaleStore';
import { useAgentStore, type AgentSession } from '@/stores/useAgentStore';

export function relativeTime(ms: number, now = Date.now()): string {
  const locale = useLocaleStore.getState().locale;
  const minutes = Math.round((now - ms) / 60000);
  if (minutes < 1) return translate(locale, 'agent.justNow');
  if (minutes < 60) return translate(locale, 'agent.minAgo', { count: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return translate(locale, 'agent.hoursAgo', { count: hours });
  return new Date(ms).toLocaleDateString();
}

/** Sessions whose title or questions contain every word of the filter. */
export function filterSessions(sessions: AgentSession[], filter: string): AgentSession[] {
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return sessions;
  return sessions.filter((session) => {
    const haystack = [session.title, ...session.turns.map((turn) => turn.user)]
      .join('\n')
      .toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

type Undo = { session: AgentSession; index: number };

function Row({
  session,
  active,
  locked,
  onPick,
  onDelete,
}: {
  session: AgentSession;
  active: boolean;
  locked: boolean;
  onPick: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const renameSession = useAgentStore((state) => state.renameSession);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(session.title);
  const save = () => {
    renameSession(session.id, title);
    setEditing(false);
  };
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      save();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setTitle(session.title);
      setEditing(false);
    }
  };
  return (
    <li className={active ? 'is-active' : undefined}>
      {editing ? (
        <input
          className="ls-history-rename"
          aria-label={t('agent.investigationName')}
          value={title}
          autoFocus
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={onKey}
          onBlur={save}
        />
      ) : (
        <button
          type="button"
          className="ls-history-open"
          disabled={locked}
          aria-current={active ? 'true' : undefined}
          title={locked ? t('agent.lockedTitle') : undefined}
          onClick={onPick}
        >
          <strong>{session.title}</strong>
          <small>
            {t(
              session.turns.length === 1 ? 'agent.questionsOne' : 'agent.questionsMany',
              { count: session.turns.length }
            )}
            , {relativeTime(session.updatedAt)}
          </small>
        </button>
      )}
      <span className="ls-history-actions">
        <button
          type="button"
          aria-label={t('agent.renameNamed', { name: session.title })}
          title={t('agent.renameAction')}
          onClick={() => {
            setTitle(session.title);
            setEditing(true);
          }}
        >
          <Pencil size={12} />
        </button>
        <button
          type="button"
          aria-label={t('agent.exportMdNamed', { name: session.title })}
          title={t('agent.exportMdAction')}
          onClick={() => downloadSession(session)}
        >
          <Download size={13} />
        </button>
        <button
          type="button"
          className="ls-history-delete"
          aria-label={t('agent.deleteNamed', { name: session.title })}
          title={t('agent.deleteAction')}
          disabled={locked}
          onClick={onDelete}
        >
          <Trash2 size={13} />
        </button>
      </span>
    </li>
  );
}

export function HistoryList({
  sessions,
  activeId,
  onPick,
  locked,
}: {
  sessions: AgentSession[];
  activeId: string | null;
  onPick: () => void;
  locked: boolean;
}) {
  const t = useT();
  const selectSession = useAgentStore((state) => state.selectSession);
  const deleteSession = useAgentStore((state) => state.deleteSession);
  const restoreSession = useAgentStore((state) => state.restoreSession);
  const [filter, setFilter] = useState('');
  const [undo, setUndo] = useState<Undo | null>(null);
  const shown = useMemo(() => filterSessions(sessions, filter), [sessions, filter]);

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 6000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  return (
    <div className="ls-history-wrap">
      {sessions.length > 3 && (
        <label className="ls-history-filter">
          <Search size={13} aria-hidden="true" />
          <span className="sr-only">{t('agent.filterInvestigations')}</span>
          <input
            type="search"
            value={filter}
            placeholder={t('agent.filterInvestigations')}
            onChange={(event) => setFilter(event.target.value)}
          />
        </label>
      )}
      {undo && (
        <div className="ls-history-undo" role="status">
          <span>{t('agent.deletedNamed', { name: undo.session.title })}</span>
          <button
            type="button"
            onClick={() => {
              restoreSession(undo.session, undo.index);
              setUndo(null);
            }}
          >
            {t('agent.undo')}
          </button>
        </div>
      )}
      {sessions.length === 0 ? (
        <p className="ls-history-empty">{t('agent.historyEmpty')}</p>
      ) : shown.length === 0 ? (
        <p className="ls-history-empty">{t('agent.historyNoMatch', { filter })}</p>
      ) : (
        <ul className="ls-history" aria-label={t('agent.pastInvestigations')}>
          {shown.map((session) => (
            <Row
              key={session.id}
              session={session}
              active={session.id === activeId}
              locked={locked}
              onPick={() => {
                selectSession(session.id);
                onPick();
              }}
              onDelete={() => {
                const index = sessions.findIndex((s) => s.id === session.id);
                deleteSession(session.id);
                setUndo({ session, index });
              }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
