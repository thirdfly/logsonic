import { FolderSearch, Loader2, Pause, Play } from 'lucide-react';
import { FC, useEffect, useRef, useState } from 'react';

import { SettingsLayout } from './SettingsLayout';

import type { Watch, WatchFile, WatchRequest } from '@/lib/api-types';

import {
  settingsCard,
  settingsLabel,
  settingsNote,
  settingsRow,
} from '@/components/settings/styles';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import { getGrokPatterns } from '@/lib/api-client';
import { apiErrorMessage } from '@/lib/api-errors';
import { useT } from '@/lib/i18n';
import { formatBytes } from '@/lib/utils';
import { refreshAfterMutation } from '@/stores/useSourcesStore';
import { useWatchesStore } from '@/stores/useWatchesStore';

const POLL_MS = 2000;
const mono: React.CSSProperties = {
  fontFamily: 'var(--ls-font-mono)',
  fontVariantNumeric: 'tabular-nums',
};
const basename = (p: string) => p.split('/').filter(Boolean).pop() ?? p;

const stateColor = (f: WatchFile): string => {
  switch (f.state) {
    case 'following':
      return 'var(--ls-ok)';
    case 'error':
      return 'var(--ls-err)';
    case 'skipped':
      return 'var(--ls-text-3)';
    default:
      return 'var(--ls-text-2)';
  }
};

/** Files that have finished their initial read — the rows are searchable now. */
const settledCount = (w: Watch): number =>
  w.files.filter((f) => f.state === 'following' || f.state === 'done').length;

/**
 * Watched folders: point LogSonic at a directory; matching files are read
 * when they appear and followed as they grow. The list polls while this
 * page is open (file states change on their own) and refreshes the rest of
 * the app once when files finish their first read.
 */
const WatchesSettings: FC = () => {
  const { toast } = useToast();
  const t = useT();
  const stateLabel = (f: WatchFile): string => {
    switch (f.state) {
      case 'following':
        return t('settings.stateFollowing');
      case 'ingesting':
        return t('settings.stateIngesting');
      case 'pending':
        return t('settings.statePending');
      case 'done':
        return t('settings.stateDone');
      case 'skipped':
        return t('settings.stateSkipped');
      case 'error':
        return t('settings.stateError');
      default:
        return f.state;
    }
  };
  const {
    watches,
    loaded,
    error,
    fetchWatches,
    createWatch,
    deleteWatch,
    pauseWatch,
    resumeWatch,
  } = useWatchesStore();
  const [form, setForm] = useState<WatchRequest>({
    dir: '',
    glob: '*.log',
    pattern: '',
    recursive: false,
  });
  const [patterns, setPatterns] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Watch | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const settledRef = useRef<Record<string, number>>({});

  useEffect(() => {
    void fetchWatches();
    getGrokPatterns()
      .then((r) =>
        setPatterns((r.patterns ?? []).map((p) => p.name).filter((n): n is string => Boolean(n)))
      )
      .catch(() => setPatterns([]));
  }, [fetchWatches]);

  // Poll while mounted; refresh the app once per tick if any file settled.
  useEffect(() => {
    const id = setInterval(() => void fetchWatches(), POLL_MS);
    return () => clearInterval(id);
  }, [fetchWatches]);
  useEffect(() => {
    let changed = false;
    for (const w of watches) {
      const n = settledCount(w);
      if (settledRef.current[w.id] !== undefined && n > settledRef.current[w.id]) changed = true;
      settledRef.current[w.id] = n;
    }
    if (changed) void refreshAfterMutation();
  }, [watches]);

  const dirBase = basename(form.dir.trim()) || '<folder>';
  const canSubmit = form.dir.trim().startsWith('/') && !creating;

  const submit = async () => {
    setFormError(null);
    setCreating(true);
    try {
      const created = await createWatch({
        dir: form.dir.trim(),
        glob: form.glob?.trim() || undefined,
        pattern: form.pattern || undefined,
        recursive: form.recursive || undefined,
      });
      settledRef.current[created.id] = 0;
      toast({
        title: t('settings.watchingToast', { name: basename(created.dir) }),
        description: t('settings.watchingDesc', {
          glob: created.glob ?? '',
          name: basename(created.dir),
        }),
      });
      setForm({ dir: '', glob: '*.log', pattern: '', recursive: false });
    } catch (err) {
      setFormError(apiErrorMessage(err, t('settings.createWatchError')));
    } finally {
      setCreating(false);
    }
  };

  const toggle = async (w: Watch) => {
    setBusy(w.id);
    try {
      const next = w.paused ? await resumeWatch(w.id) : await pauseWatch(w.id);
      toast({
        title: next.paused
          ? t('settings.pausedToast', { name: basename(w.dir) })
          : t('settings.resumedToast', { name: basename(w.dir) }),
      });
    } catch (err) {
      toast({
        title: t('settings.toggleError'),
        description: apiErrorMessage(err, t('settings.tryAgainDot')),
        variant: 'destructive',
      });
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    const w = confirmDelete;
    setConfirmDelete(null);
    if (!w) return;
    setBusy(w.id);
    try {
      await deleteWatch(w.id);
      delete settledRef.current[w.id];
      toast({
        title: t('settings.stoppedWatchingToast', { name: basename(w.dir) }),
        description: t('settings.rowsStay'),
      });
    } catch (err) {
      toast({
        title: t('settings.deleteWatchError'),
        description: apiErrorMessage(err, t('settings.tryAgainDot')),
        variant: 'destructive',
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <SettingsLayout>
      <div style={{ marginBottom: 4 }}>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--ls-text)' }}>
          {t('settings.navWatches')}
        </h2>
        <p style={{ margin: '4px 0 14px', fontSize: 12.5, color: 'var(--ls-text-2)' }}>
          {t('settings.watchesDesc')}
        </p>
      </div>

      {/* Add */}
      <div style={settingsCard} data-testid="watch-form">
        <div className="flex items-center justify-between" style={settingsRow(true)}>
          <span style={settingsLabel}>{t('settings.folder')}</span>
          {/* A text input on purpose: a browser directory picker returns
              files, not a path the server could watch. The Mac app's
              native picker is macos-b2. */}
          <Input
            aria-label={t('settings.folderAria')}
            placeholder="/absolute/path/to/logs"
            value={form.dir}
            onChange={(e) => setForm({ ...form, dir: e.target.value })}
            style={{ maxWidth: 420, ...mono }}
          />
        </div>
        <div className="flex items-center justify-between" style={settingsRow(false)}>
          <span style={settingsLabel}>{t('settings.filesMatchingLabel')}</span>
          <Input
            aria-label={t('settings.filePatternAria')}
            value={form.glob ?? ''}
            onChange={(e) => setForm({ ...form, glob: e.target.value })}
            style={{ width: 160, ...mono }}
          />
        </div>
        <div className="flex items-center justify-between" style={settingsRow(false)}>
          <span style={settingsLabel}>{t('settings.parseWith')}</span>
          <select
            aria-label={t('settings.patternAria')}
            value={form.pattern ?? ''}
            onChange={(e) => setForm({ ...form, pattern: e.target.value })}
            className="rounded border px-2 py-1 text-[12.5px]"
            style={{
              background: 'var(--ls-panel)',
              color: 'var(--ls-text)',
              borderColor: 'var(--ls-border)',
              maxWidth: 320,
            }}
          >
            <option value="">{t('settings.autoDetectPerFile')}</option>
            {patterns.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center justify-between" style={settingsRow(false)}>
          <span style={settingsLabel}>{t('settings.includeSubfolders')}</span>
          <Checkbox
            aria-label={t('settings.includeSubfolders')}
            checked={!!form.recursive}
            onCheckedChange={(v) => setForm({ ...form, recursive: v === true })}
          />
        </div>
        <div
          className="flex items-center justify-between"
          style={{ ...settingsRow(false), ...settingsNote }}
        >
          <span>
            {t('settings.rowsUnderSources')}{' '}
            <code style={mono}>watch.{dirBase}.&lt;file&gt;</code>
            {t('settings.rowsUnderEnd')}
          </span>
          <Button size="sm" onClick={() => void submit()} disabled={!canSubmit}>
            {creating ? t('settings.starting') : t('settings.watchFolder')}
          </Button>
        </div>
        {formError && (
          <p style={{ ...settingsNote, color: 'var(--ls-err)', padding: '0 0 10px' }} role="alert">
            {formError}
          </p>
        )}
      </div>

      {error && (
        <p style={{ ...settingsNote, color: 'var(--ls-err)', marginBottom: 14 }}>
          {error}{' '}
          <button type="button" className="underline" onClick={() => void fetchWatches()}>
            {t('settings.tryAgain')}
          </button>
        </p>
      )}

      {loaded && !error && watches.length === 0 && (
        <p style={{ ...settingsNote, padding: '4px 2px 14px' }}>{t('settings.noFoldersYet')}</p>
      )}

      {watches.map((w) => (
        <div key={w.id} style={settingsCard} data-testid="watch-card">
          <div className="flex items-center justify-between" style={settingsRow(true)}>
            <div className="flex items-center" style={{ gap: 8, minWidth: 0, flex: 1 }}>
              <FolderSearch
                className="h-3.5 w-3.5 flex-shrink-0"
                style={{ color: w.paused ? 'var(--ls-text-3)' : 'var(--ls-ok)' }}
              />
              <span
                className="truncate"
                style={{ ...settingsLabel, ...mono, minWidth: 0, flexShrink: 1 }}
                title={w.dir}
              >
                {w.dir}
              </span>
              {w.paused && <span style={settingsNote}>{t('settings.pausedLabel')}</span>}
            </div>
            <div className="flex items-center" style={{ gap: 4, flexShrink: 0 }}>
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-2 text-[11px]"
                onClick={() => void toggle(w)}
                disabled={busy === w.id}
              >
                {w.paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                {w.paused ? t('settings.resume') : t('settings.pause')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="ls-danger-btn h-6 px-2 text-[11px]"
                onClick={() => setConfirmDelete(w)}
                disabled={busy === w.id}
              >
                {t('common.delete')}
              </Button>
            </div>
          </div>
          <div style={{ ...settingsRow(false), ...settingsNote }}>
            {t('settings.watchDescMatch')} <code style={mono}>{w.glob}</code>
            {t('settings.watchDescParse')}{' '}
            {w.pattern ? <code style={mono}>{w.pattern}</code> : t('settings.autoDetection')}
            {w.recursive ? t('settings.inclSubfolders') : ''}
            {t('settings.watchDescEnd')}
            {w.error && <span style={{ color: 'var(--ls-err)' }}> {w.error}</span>}
          </div>
          {w.files.length === 0 && (
            <div style={{ ...settingsRow(false), ...settingsNote }}>
              {t('settings.noMatchingFiles')}
            </div>
          )}
          {w.files.map((f) => (
            <div
              key={f.path}
              className="flex items-center justify-between"
              style={settingsRow(false)}
              data-testid="watch-file"
            >
              <span
                className="truncate"
                style={{ ...mono, fontSize: 12, color: 'var(--ls-text)', minWidth: 0 }}
                title={f.path}
              >
                {basename(f.path)}
              </span>
              <div className="flex items-center" style={{ gap: 16, flexShrink: 0 }}>
                <span style={{ ...mono, fontSize: 11.5, color: 'var(--ls-text-3)' }}>
                  {formatBytes(f.size)}
                </span>
                <span style={{ fontSize: 11.5, color: stateColor(f) }} title={f.error}>
                  {f.state === 'ingesting' && (
                    <Loader2 className="inline h-3 w-3 animate-spin mr-1" />
                  )}
                  {stateLabel(f)}
                  {f.error ? ` — ${f.error}` : ''}
                </span>
              </div>
            </div>
          ))}
        </div>
      ))}

      <AlertDialog open={confirmDelete !== null} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('settings.stopWatchingConfirm', {
                name: confirmDelete ? basename(confirmDelete.dir) : '',
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDelete && (
                <>
                  {confirmDelete.files.filter((f) => f.state === 'following').length === 1
                    ? t('settings.stopFollowingOne')
                    : t('settings.stopFollowingMany', {
                        count: confirmDelete.files.filter((f) => f.state === 'following').length,
                      })}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className="ls-danger-action text-white"
              onClick={() => void remove()}
            >
              {t('settings.stopWatchingAction')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsLayout>
  );
};

export default WatchesSettings;
