import { ChevronDown, ChevronRight, Database, Loader2, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import type { SourceEntry } from '@/lib/api-types';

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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useToast } from '@/components/ui/use-toast';
import { useT } from '@/lib/i18n';
import { useImportStore } from '@/stores/useImportStore';
import {
  sourceErrorMessage,
  useSourcesStore,
  type ReimportInFlight,
} from '@/stores/useSourcesStore';

const mono: React.CSSProperties = {
  fontFamily: 'var(--ls-font-mono)',
  fontVariantNumeric: 'tabular-nums',
};
const n = (v: number) => v.toLocaleString();

/** The last path segment — what a person recognises; the full path goes in the title. */
const basename = (path: string): string => path.split('/').filter(Boolean).pop() ?? path;

type TFunc = (key: string, vars?: Record<string, string | number>) => string;

const originLabel = (t: TFunc, e: SourceEntry): string => {
  switch (e.origin.kind) {
    case 'file':
      return e.origin.path ? t('home.originFile', { name: basename(e.origin.path) }) : t('home.originUpload');
    case 'tail':
      return t('home.originTail', { name: e.origin.path ? basename(e.origin.path) : t('home.tailFileWord') });
    case 'stdin':
      return t('home.originStdin');
    case 'watch':
      return t('home.originWatch', { path: e.origin.path ?? '' }).trim();
    case 'otlp':
      return t('home.originOtlp', { host: e.origin.host ?? t('home.otlpCollector') });
    case 'case':
      return t('home.originCase');
    default:
      return t('home.originUnknown');
  }
};

const daySpan = (t: TFunc, e: SourceEntry): string => {
  if (e.days.length === 0) return t('home.daySpanNone');
  if (e.days.length === 1) return e.days[0];
  return t('home.daySpanRange', { a: e.days[0], b: e.days[e.days.length - 1] });
};

const lastImport = (t: TFunc, e: SourceEntry): string | null => {
  const last = e.imports[e.imports.length - 1];
  if (!last) return null;
  const at = new Date(last.at);
  return t('home.lastImport', {
    date: at.toLocaleDateString(),
    time: at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    n: n(last.rows),
  });
};

/**
 * Sources panel: every source in the catalog with its row count, expandable
 * to where it came from, which pattern parsed it, and the three actions
 * (rename, re-import, delete) — each behind a confirm that names the
 * consequence. The list shows a display name when one is set; the stored
 * name (what the Filter tab, source chips and the _src facet show) is in the
 * expanded detail so the two can be matched up.
 */
export const SourcesPanel = () => {
  const {
    sources,
    isLoading,
    loaded,
    error,
    expanded,
    deleting,
    reimports,
    fetchSources,
    setExpanded,
    deleteSource,
    renameSource,
    reimportSource,
    clearReimport,
  } = useSourcesStore();
  const wizardImporting = useImportStore((s) => s.isUploading);
  const { toast } = useToast();
  const t = useT();

  const [confirmDelete, setConfirmDelete] = useState<SourceEntry | null>(null);
  const [confirmReimport, setConfirmReimport] = useState<SourceEntry | null>(null);
  const [renaming, setRenaming] = useState<SourceEntry | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [renameBusy, setRenameBusy] = useState(false);

  // Refetch on every open: the wizard, the CLI and Dock drops all add
  // sources behind this panel's back, and the store keeps the previous list
  // visible while the request runs. `loaded` only gates the empty state.
  useEffect(() => {
    void fetchSources();
  }, [fetchSources]);

  const handleDelete = async () => {
    const entry = confirmDelete;
    setConfirmDelete(null);
    if (!entry) return;
    try {
      const { rowsDeleted } = await deleteSource(entry.name);
      toast({
        title: t('home.deletedToast', { name: entry.display_name || entry.name }),
        description: t('home.rowsRemoved', { n: n(rowsDeleted) }),
      });
    } catch (err) {
      toast({
        title: t('home.couldNotDelete'),
        description: sourceErrorMessage(err, t('home.tryAgainFallback')),
        variant: 'destructive',
      });
    }
  };

  const handleReimport = async () => {
    const entry = confirmReimport;
    setConfirmReimport(null);
    if (!entry) return;
    try {
      await reimportSource(entry.name);
      const state = useSourcesStore.getState();
      const result = state.reimports[entry.name];
      const updated = state.sources.find((s) => s.name === entry.name);
      if (result?.state === 'done') {
        const rows = result.rowsStored > 0 ? result.rowsStored : (updated?.rows ?? 0);
        toast({
          title: t('home.reimportedToast', { name: entry.display_name || entry.name }),
          description: t('home.rowsToast', { n: n(rows) }),
        });
      } else if (result) {
        toast({
          title: t('home.reimportStateToast', {
            name: entry.display_name || entry.name,
            state: result.state,
          }),
          description: result.error ?? '',
          variant: 'destructive',
        });
      }
      clearReimport(entry.name);
    } catch (err) {
      toast({
        title: t('home.couldNotReimport'),
        description: sourceErrorMessage(err, t('home.tryAgainFallback')),
        variant: 'destructive',
      });
    }
  };

  const openRename = (entry: SourceEntry) => {
    setRenaming(entry);
    setRenameValue(entry.display_name ?? '');
    setRenameError(null);
  };

  const handleRename = async () => {
    if (!renaming) return;
    setRenameBusy(true);
    try {
      const updated = await renameSource(renaming.name, renameValue.trim());
      setRenaming(null);
      toast({
        title: updated.display_name
          ? t('home.renamedToast', { name: updated.display_name })
          : t('home.clearedNameToast', { name: updated.name }),
      });
    } catch (err) {
      setRenameError(sourceErrorMessage(err, t('home.couldNotRename')));
    } finally {
      setRenameBusy(false);
    }
  };

  const actionsBlocked = wizardImporting;
  const blockedReason = t('home.blockedReason');

  const renderReimportRow = (r: ReimportInFlight) => (
    <div
      key={`reimport-${r.name}`}
      data-testid="source-reimporting"
      className="flex items-center gap-1.5 px-1 py-1.5"
      style={{ borderBottom: '1px solid var(--ls-border-subtle)' }}
    >
      <Loader2
        className="h-3 w-3 flex-shrink-0 animate-spin"
        style={{ color: 'var(--ls-accent)' }}
      />
      <span
        className="flex-1 truncate text-[12px]"
        style={{ ...mono, color: 'var(--ls-text)' }}
        title={r.name}
      >
        {r.name}
      </span>
      <span className="text-[10.5px]" style={{ ...mono, color: 'var(--ls-text-3)' }}>
        {t('home.reimportingLabel', { n: n(r.rowsStored) })}
      </span>
    </div>
  );

  const renderEntry = (e: SourceEntry) => {
    const open = expanded === e.name;
    const reimporting = reimports[e.name]?.state === 'running' ? reimports[e.name] : null;
    const busy = deleting.has(e.name) || reimporting !== null;
    const label = e.display_name || e.name;
    const canReimport = Boolean(e.origin.path && e.import_options);
    return (
      <div
        key={e.name}
        data-testid="source-row"
        style={{ borderBottom: '1px solid var(--ls-border-subtle)' }}
      >
        <button
          type="button"
          onClick={() => setExpanded(open ? null : e.name)}
          aria-expanded={open}
          className="w-full flex items-center gap-1.5 px-1 py-1.5 text-left"
        >
          {reimporting ? (
            <Loader2
              data-testid="source-reimporting"
              className="h-3 w-3 flex-shrink-0 animate-spin"
              style={{ color: 'var(--ls-accent)' }}
            />
          ) : open ? (
            <ChevronDown className="h-3 w-3 flex-shrink-0" style={{ color: 'var(--ls-text-3)' }} />
          ) : (
            <ChevronRight className="h-3 w-3 flex-shrink-0" style={{ color: 'var(--ls-text-3)' }} />
          )}
          <span
            className="flex-1 truncate text-[12px]"
            style={{ ...mono, color: 'var(--ls-text)' }}
            title={label}
          >
            {label}
          </span>
          <span className="text-[10.5px]" style={{ ...mono, color: 'var(--ls-text-3)' }}>
            {reimporting
              ? t('home.reimportingLabel', { n: n(reimporting.rowsStored) })
              : deleting.has(e.name)
                ? t('home.deletingLabel')
                : t('home.rowsCount', { n: n(e.rows) })}
          </span>
        </button>
        {open && (
          <div
            className="pb-2 pl-4 pr-1 space-y-1 text-[11px]"
            style={{ color: 'var(--ls-text-2)' }}
          >
            {e.display_name && (
              <p>
                {t('home.storedAs')} <code style={mono}>{e.name}</code>
              </p>
            )}
            <p>
              {t('home.daysSummary', {
                days: t(
                  e.days.length === 1 ? 'home.daysCountOne' : 'home.daysCountMany',
                  { n: e.days.length }
                ),
                span: daySpan(t, e),
              })}
            </p>
            <p className="truncate" title={e.origin.path ?? originLabel(t, e)}>
              {originLabel(t, e)}
            </p>
            {e.pattern_name && (
              <p>
                {t('home.patternLabel')} <code style={mono}>{e.pattern_name}</code>
              </p>
            )}
            {lastImport(t, e) && <p>{lastImport(t, e)}</p>}
            <div className="flex items-center gap-1 pt-1">
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-2 text-[11px]"
                onClick={() => openRename(e)}
                disabled={busy}
              >
                {t('home.rename')}
              </Button>
              <TooltipProvider>
                <Tooltip delayDuration={300}>
                  <TooltipTrigger asChild>
                    <span>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2 text-[11px]"
                        onClick={() => setConfirmReimport(e)}
                        disabled={busy || actionsBlocked || !canReimport}
                      >
                        {t('home.reimport')}
                      </Button>
                    </span>
                  </TooltipTrigger>
                  {(actionsBlocked || !canReimport) && (
                    <TooltipContent side="bottom" className="text-xs">
                      {actionsBlocked
                        ? blockedReason
                        : t('home.reimportNoPath')}
                    </TooltipContent>
                  )}
                </Tooltip>
              </TooltipProvider>
              <TooltipProvider>
                <Tooltip delayDuration={300}>
                  <TooltipTrigger asChild>
                    <span className="ml-auto">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="ls-danger-btn h-6 px-2 text-[11px]"
                        onClick={() => setConfirmDelete(e)}
                        disabled={busy || actionsBlocked}
                      >
                        {t('home.delete')}
                      </Button>
                    </span>
                  </TooltipTrigger>
                  {actionsBlocked && (
                    <TooltipContent side="bottom" className="text-xs">
                      {blockedReason}
                    </TooltipContent>
                  )}
                </Tooltip>
              </TooltipProvider>
            </div>
          </div>
        )}
      </div>
    );
  };

  // Synthetic rows only for re-imports whose entry is not in the list.
  const inFlight = Object.values(reimports).filter(
    (r) => r.state === 'running' && !sources.some((e) => e.name === r.name)
  );
  const showEmpty = loaded && !isLoading && !error && sources.length === 0 && inFlight.length === 0;

  return (
    <div className="pt-1">
      <div
        className="flex items-center gap-1.5 pb-2 mb-2"
        style={{ borderBottom: '1px solid var(--ls-border-subtle)' }}
      >
        <Database className="h-3.5 w-3.5" style={{ color: 'var(--ls-text-2)' }} />
        <span
          className="flex-1 text-[12px] font-semibold tracking-tight"
          style={{ color: 'var(--ls-text)' }}
        >
          {t('home.tabSources')}
        </span>
        {isLoading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--ls-text-3)' }} />
        ) : (
          <button
            type="button"
            aria-label={t('home.refreshSourcesAria')}
            title={t('home.refresh')}
            className="rounded p-0.5"
            onClick={() => void fetchSources()}
          >
            <RefreshCw className="h-3 w-3" style={{ color: 'var(--ls-text-3)' }} />
          </button>
        )}
      </div>

      {error && (
        <p className="px-1 py-2 text-[11px]" style={{ color: 'var(--ls-err)' }}>
          {error}{' '}
          <button type="button" className="underline" onClick={() => void fetchSources()}>
            {t('home.tryAgain')}
          </button>
        </p>
      )}

      {showEmpty && (
        <p className="px-1 py-4 text-[11px]" style={{ color: 'var(--ls-text-3)' }}>
          {t('home.sourcesEmptyPrefix')}{' '}
          <Link to="/import" className="underline" style={{ color: 'var(--ls-accent-text)' }}>
            {t('home.importLogFile')}
          </Link>{' '}
          {t('home.sourcesEmptySuffix')}
        </p>
      )}

      {inFlight.map(renderReimportRow)}
      {sources.map(renderEntry)}

      <AlertDialog open={confirmDelete !== null} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('home.deleteConfirmTitle', { name: confirmDelete?.display_name || confirmDelete?.name })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDelete && (
                <>
                  {t('home.sourcesDeleteDesc', {
                    rows: n(confirmDelete.rows),
                    days: confirmDelete.days.length,
                    unit: confirmDelete.days.length === 1 ? t('home.dayUnitOne') : t('home.dayUnitMany'),
                  })}
                  {confirmDelete.origin.path && (
                    <>
                      {' '}
                      {t('home.fileKeptPrefix')} <code style={mono}>{confirmDelete.origin.path}</code>{' '}
                      {t('home.fileKeptSuffix')}
                    </>
                  )}{' '}
                  {t('home.cannotUndo')}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('home.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className="ls-danger-action text-white"
              onClick={() => void handleDelete()}
            >
              {t('home.deleteSourceAction')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={confirmReimport !== null}
        onOpenChange={(o) => !o && setConfirmReimport(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('home.reimportConfirmTitle', { name: confirmReimport?.display_name || confirmReimport?.name })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmReimport && (
                <>
                  {t('home.reimportDesc', { rows: n(confirmReimport.rows) })}{' '}
                  <code style={mono}>{confirmReimport.origin.path}</code>{' '}
                  {t('home.reimportAgain')}
                  {confirmReimport.pattern_name && (
                    <>
                      {' '}
                      {t('home.reimportPatternPrefix')}{' '}
                      <code style={mono}>{confirmReimport.pattern_name}</code>{' '}
                      {t('home.reimportPatternSuffix')}
                    </>
                  )}
                  {t('home.reimportGone')}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('home.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleReimport()}>{t('home.reimport')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={renaming !== null} onOpenChange={(o) => !o && setRenaming(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('home.renameTitle', { name: renaming?.name })}</DialogTitle>
            <DialogDescription>
              {t('home.renameDescPrefix')} <code style={mono}>{renaming?.name}</code>{' '}
              {t('home.renameDescSuffix')}
            </DialogDescription>
          </DialogHeader>
          <Input
            aria-label={t('home.displayNameAria')}
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !renameBusy) void handleRename();
            }}
            placeholder={t('home.displayNamePlaceholder')}
            autoFocus
          />
          {renameError && (
            <p className="text-[12px]" style={{ color: 'var(--ls-err)' }}>
              {renameError}
            </p>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRenaming(null)} disabled={renameBusy}>
              {t('home.cancel')}
            </Button>
            <Button onClick={() => void handleRename()} disabled={renameBusy}>
              {renameBusy ? t('home.saving') : t('home.saveName')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
