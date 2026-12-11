import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { pauseLiveSubscriber, resumeLiveSubscriber } from '@/lib/api-client';
import { useT } from '@/lib/i18n';
import { isLiveDataAvailable, liveActiveSourceCount, useLiveLogStore } from '@/stores/useLiveLogStore';
import { useSearchQueryParamsStore } from '@/stores/useSearchQueryParams';
import { useSystemInfoStore } from '@/stores/useSystemInfoStore';
import { LogExportButton } from '../LogExportButton';
import {
  Activity,
  Columns,
  Lock,
  Maximize2,
  Pause,
  Play,
  Search,
  Unlock,
  X,
  XCircle
} from 'lucide-react';
import { useCallback, useState } from 'react';


/**
 * LogViewer Header component with controls
 */
export const LogViewerHeader = (
  {autofitColumns}: {autofitColumns: () => void}

) => {
  const store = useSearchQueryParamsStore();
  const t = useT();

  // Toggle lock state
  const toggleLock = useCallback(() => {
    store.setColumnLocked(!store.isColumnLocked); 
  }, [store.isColumnLocked]);

  const { systemInfo } = useSystemInfoStore();
  const liveConnected = useLiveLogStore(state => state.connected);
  const livePaused = useLiveLogStore(state => state.paused);
  const liveSubscriberId = useLiveLogStore(state => state.subscriberId);
  const liveRowsLength = useLiveLogStore(state => state.rows.length);
  const liveSkippedCount = useLiveLogStore(state => state.skippedCount);
  const liveError = useLiveLogStore(state => state.error);
  const liveAvailable = useLiveLogStore(isLiveDataAvailable);
  const liveSourceCount = useLiveLogStore(liveActiveSourceCount);
  const setLivePaused = useLiveLogStore(state => state.setPaused);
  const setLiveError = useLiveLogStore(state => state.setError);
  const showLiveControls = liveAvailable || livePaused;

  const [isColumnPopoverOpen, setIsColumnPopoverOpen] = useState(false);
  const [headerSearchQuery, setHeaderSearchQuery] = useState('');
  const liveBadgeState = !liveConnected && liveError
    ? 'error'
    : livePaused
      ? 'paused'
      : liveAvailable
        ? 'active'
        : liveConnected
          ? 'listening'
          : 'connecting';
  const liveBadgeText = liveBadgeState === 'active'
    ? t('home.liveBadgeActive')
    : liveBadgeState === 'paused'
      ? t('home.liveBadgePaused')
      : liveBadgeState === 'error'
        ? t('home.liveBadgeError')
        : liveBadgeState === 'listening'
          ? t('home.liveBadgeListening')
          : t('home.liveBadgeConnecting');
  const liveBadgeDetail = liveSourceCount > 0
    ? liveSourceCount === 1
      ? t('home.liveSourcesOne', { n: liveSourceCount })
      : t('home.liveSourcesMany', { n: liveSourceCount })
    : liveRowsLength > 0
      ? t('home.rowsCount', { n: liveRowsLength.toLocaleString() })
      : '';
  const liveBadgeStyle = liveBadgeState === 'active'
    ? {
        background: 'var(--ls-ok-soft)',
        borderColor: 'color-mix(in srgb, var(--ls-ok) 45%, transparent)',
        color: 'var(--ls-ok)',
        boxShadow: '0 0 0 3px color-mix(in srgb, var(--ls-ok) 12%, transparent)',
      }
    : liveBadgeState === 'paused'
      ? {
          background: 'var(--ls-warn-soft)',
          borderColor: 'color-mix(in srgb, var(--ls-warn) 45%, transparent)',
          color: 'var(--ls-warn)',
          boxShadow: '0 0 0 3px color-mix(in srgb, var(--ls-warn) 10%, transparent)',
        }
      : liveBadgeState === 'error'
        ? {
            background: 'var(--ls-err-soft)',
            borderColor: 'color-mix(in srgb, var(--ls-err) 45%, transparent)',
            color: 'var(--ls-err)',
            boxShadow: 'none',
          }
        : {
            background: 'var(--ls-bg-2)',
            borderColor: 'var(--ls-border)',
            color: 'var(--ls-text-2)',
            boxShadow: 'none',
          };

  const togglePause = useCallback(async () => {
    if (!liveSubscriberId) return;
    try {
      if (livePaused) {
        await resumeLiveSubscriber(liveSubscriberId);
        setLivePaused(false);
        setLiveError(null);
        return;
      }
      await pauseLiveSubscriber(liveSubscriberId);
      setLivePaused(true);
      setLiveError(null);
    } catch (error) {
      setLiveError(error instanceof Error ? error.message : t('home.liveControlFailed'));
      return;
    }
  }, [livePaused, liveSubscriberId, setLiveError, setLivePaused, t]);

 
  // Filter out _raw and _src fields
  const availableColumns = store.availableColumns.filter(column => column !== '_raw' && column !== '_src');

  // Filter columns based on search query
  const filteredColumns = headerSearchQuery 
    ? availableColumns.filter(column => column.toLowerCase().includes(headerSearchQuery.toLowerCase()))
    : availableColumns;

  // Handle column selection change
  const handleColumnSelectionChange = useCallback((columns: string[]) => {
    store.setSelectedColumns(columns);
    autofitColumns();
  }, [store]);

  // Toggle individual column visibility
  const handleToggleColumn = useCallback((column: string, isVisible: boolean) => {
    // Prevent toggling the _raw and _src fields
    if (column === '_raw' || column === '_src') return;
    
    if (isVisible) {
      // Add column if it's not already selected
      if (!store.selectedColumns.includes(column)) {
        store.setSelectedColumns([...store.selectedColumns, column]);
      }
    } else {
      // Remove column if it's not mandatory
      const mandatoryColumns = store.mandatoryColumns;
      if (!mandatoryColumns.includes(column)) {
        store.setSelectedColumns(store.selectedColumns.filter(col => col !== column));
      }
    }
  }, [store]);

  return (
    <div
      className="flex flex-col items-stretch gap-1 px-3 py-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
      style={{
        background: 'var(--ls-panel)',
        borderBottom: '1px solid var(--ls-border)',
      }}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-1 sm:flex-nowrap sm:gap-2">
        <div
          className="ls-toolbar-group flex items-center gap-0.5"
          style={{
            background: 'transparent',
          }}
        >
          <Popover open={isColumnPopoverOpen} onOpenChange={setIsColumnPopoverOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                disabled={store.isColumnLocked}
                className="ls-toolbar-btn h-7 rounded px-2 flex items-center gap-1.5"
                aria-label={t('home.chooseColumns')}
              >
                <Columns className="h-3.5 w-3.5" />
                <span className="ls-toolbar-label text-xs">{t('home.columnsLabel')}</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[min(24rem,calc(100vw-2rem))] p-4" side="right" align="center">
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <h4 className="font-medium text-base">{t('home.chooseColumns')}</h4>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    onClick={() => setIsColumnPopoverOpen(false)}
                  >
                    <X className="h-4 w-4" style={{ color: 'var(--ls-text-3)' }} />
                    <span className="sr-only">{t('home.close')}</span>
                  </Button>
                </div>

                {/* Search input */}
                <div className="relative">
                  <Search className="absolute left-2 top-2.5 h-4 w-4" style={{ color: 'var(--ls-text-3)' }} />
                  <Input
                    placeholder={t('home.searchColumnsPlaceholder')}
                    value={headerSearchQuery}
                    onChange={(e) => setHeaderSearchQuery(e.target.value)}
                    className="pl-8"
                  />
                  {headerSearchQuery && (
                    <button
                      className="absolute right-2 top-2.5"
                      style={{ color: 'var(--ls-text-3)' }}
                      onClick={() => setHeaderSearchQuery('')}
                      aria-label={t('home.clearSearch')}
                    >
                      <XCircle className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Multi-column layout for column selection */}
                <div className="max-h-[300px] overflow-y-auto pr-2">
                  <div className="grid grid-cols-2 gap-1">
                    {filteredColumns.map((column) => (
                      <div
                        key={column}
                        className="flex items-center space-x-2 p-1 rounded ls-col-row"
                      >
                        <Checkbox
                          id={`col-${column}`}
                          checked={store.selectedColumns.includes(column)}
                          disabled={column === 'timestamp'}
                          onCheckedChange={(checked) => handleToggleColumn(column, !!checked)}
                          className="h-4 w-4"
                        />
                        <Label htmlFor={`col-${column}`} className="text-sm cursor-pointer flex-1 truncate">
                          {column}
                        </Label>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Quick actions */}
                <div
                  className="flex justify-between items-center pt-2"
                  style={{ borderTop: '1px solid var(--ls-border)' }}
                >
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        // Clear all except mandatory columns
                        handleColumnSelectionChange(store.mandatoryColumns);
                      }}
                    >
                      {t('home.clearAll')}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        // Select all columns
                        handleColumnSelectionChange([...availableColumns]);
                      }}
                    >
                      {t('home.selectAll')}
                    </Button>
                  </div>
                  <Button
                    size="sm"
                    className="text-white"
                    style={{ background: 'var(--ls-accent)' }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--ls-accent-hover)')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--ls-accent)')}
                    onClick={() => setIsColumnPopoverOpen(false)}
                  >
                    {t('home.close')}
                  </Button>
                </div>
              </div>
            </PopoverContent>
          </Popover>

	          <Button
	            variant="ghost"
	            className="ls-toolbar-btn h-7 rounded px-2 flex items-center gap-1.5"
	            onClick={autofitColumns}
	            disabled={store.isColumnLocked || liveAvailable}
	            title={t('home.fitColumnWidths')}
	            aria-label={t('home.fitColumnWidths')}
	          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="ls-toolbar-label hidden text-xs sm:inline">{t('home.fitWidths')}</span>
          </Button>

          <Button
            variant="ghost"
            className="ls-toolbar-btn h-7 rounded px-2 flex items-center gap-1.5"
            onClick={toggleLock}
            title={store.isColumnLocked ? t('home.unlockLayout') : t('home.lockLayout')}
            aria-label={store.isColumnLocked ? t('home.unlockLayout') : t('home.lockLayout')}
          >
            {store.isColumnLocked ? (
              <>
                <Unlock className="h-3.5 w-3.5" />
                <span className="ls-toolbar-label hidden text-xs sm:inline">{t('home.unlockLayout')}</span>
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5" />
                <span className="ls-toolbar-label hidden text-xs sm:inline">{t('home.lockLayout')}</span>
              </>
            )}
	          </Button>
	        </div>

	        {showLiveControls && (
	          <div
	            className="ls-toolbar-group flex items-center overflow-hidden rounded-md max-w-full"
	            style={{
	              background: 'var(--ls-bg-1)',
	              border: '1px solid var(--ls-border)',
	            }}
	          >
	            <div
	              className={`ls-live-indicator ls-live-indicator--${liveBadgeState}`}
	              role="status"
	              aria-live="polite"
	              title={liveError || (liveAvailable ? t('home.liveAvailableTitle') : t('home.liveListeningTitle'))}
	              style={liveBadgeStyle}
	            >
	              <span className="ls-live-dot" aria-hidden />
	              <Activity className="h-3.5 w-3.5 shrink-0" />
	              <span className="ls-live-label">{liveBadgeText}</span>
	              {liveBadgeDetail && (
	                <span className="ls-live-detail">{liveBadgeDetail}</span>
	              )}
	            </div>

	            <span aria-hidden style={{ width: 1, alignSelf: 'stretch', background: 'var(--ls-border)' }} />

	            <Button
	              variant="ghost"
	              className="ls-toolbar-btn h-7 rounded-none px-2.5 flex items-center gap-1"
	              onClick={togglePause}
	              disabled={liveSourceCount === 0 || !liveSubscriberId}
	              title={livePaused ? t('home.resumeLiveRows') : t('home.pauseLiveRows')}
	              aria-label={livePaused ? t('home.resumeLiveRows') : t('home.pauseLiveRows')}
	            >
	              {livePaused ? (
	                <>
	                  <Play className="h-3.5 w-3.5" />
	                  <span className="text-xs">{t('home.resume')}</span>
	                </>
	              ) : (
	                <>
	                  <Pause className="h-3.5 w-3.5" />
	                  <span className="text-xs">{t('home.pause')}</span>
	                </>
	              )}
	            </Button>
	          </div>
	        )}
	      </div>

      {/* Stats — "matches" is the count after the search query + time range
          filter; "indexed" is the total in storage. Showing both with explicit
          labels avoids the old ambiguous "500 / 2,500 logs". */}
      <div className="flex min-w-0 flex-row-reverse items-center justify-between gap-2 sm:flex-row sm:justify-end">
        <div className="shrink-0"><LogExportButton /></div>
	        <div className="min-w-0 truncate text-xs" style={{ color: 'var(--ls-text-3)' }}>
	          {liveAvailable ? (
	            <span className="flex items-center gap-1.5">
	              <span className="font-semibold" style={{ color: liveConnected ? 'var(--ls-ok)' : 'var(--ls-warn)' }}>
	                {liveConnected ? t('home.connected') : t('home.connecting')}
	              </span>
	              <span style={{ color: 'var(--ls-text-4)' }}>
	                {t('home.liveRowsStat', { n: liveRowsLength.toLocaleString() })}
	              </span>
	              {liveSkippedCount > 0 && (
	                <span style={{ color: 'var(--ls-text-4)' }}>
	                  {t('home.skippedStat', { n: liveSkippedCount.toLocaleString() })}
	                </span>
	              )}
	              {liveError && (
	                <span title={liveError} style={{ color: 'var(--ls-warn)' }}>
	                  {t('home.errorStat')}
	                </span>
	              )}
	            </span>
	          ) : store.resultCount > 0 ? (
	            <span className="flex items-center gap-1.5">
              <span className="font-semibold" style={{ color: 'var(--ls-text)', fontFamily: 'var(--ls-font-mono)' }}>
                {store.resultCount.toLocaleString()}
              </span>
              <span style={{ color: 'var(--ls-text-4)' }}>{t('home.matches')}</span>
              {systemInfo?.storage_info?.total_log_entries != null && systemInfo.storage_info.total_log_entries !== store.resultCount && (
                <span className="ls-stat-indexed" style={{ color: 'var(--ls-text-4)' }}>
                  {t('home.indexedStat', { n: systemInfo.storage_info.total_log_entries.toLocaleString() })}
                </span>
              )}
            </span>
          ) : (
            <span style={{ color: 'var(--ls-text-4)', fontStyle: 'italic' }}>{t('home.noMatches')}</span>
          )}
        </div>
      </div>
    </div>
  );
}; 
