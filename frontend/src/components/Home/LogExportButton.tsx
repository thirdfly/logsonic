import { Download, Loader2 } from 'lucide-react';
import { useCallback, useState } from 'react';

import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { getLogs } from '@/lib/api-client';
import { calculateRelativeDateRange } from '@/lib/date-utils';
import { useT } from '@/lib/i18n';
import { useSearchQueryParamsStore } from '@/stores/useSearchQueryParams';

// Cap exports so we don't churn the browser on huge result sets; the user
// is warned via toast if matches exceed this.
const EXPORT_MAX_ROWS = 100_000;

export const LogExportButton = () => {
  const store = useSearchQueryParamsStore();
  const { toast } = useToast();
  const [isExporting, setIsExporting] = useState(false);
  const t = useT();

  // Export all rows matching the current query (not just the visible page).
  // The old behavior dumped only the current page silently, which was lossy.
  const handleExport = useCallback(async () => {
    const totalCount = store.resultCount;
    if (totalCount === 0) {
      toast({
        title: t('home.nothingToExport'),
        description: t('home.nothingToExportDesc'),
        variant: 'default',
      });
      return;
    }

    setIsExporting(true);
    try {
      // Resolve the active time range - mirrors useSearchLogs so relative
      // ranges aren't snapshotted to a stale value.
      let startDate = store.UTCTimeSince;
      let endDate = store.UTCTimeTo;
      if (store.isRelative) {
        const r = calculateRelativeDateRange(
          store.relativeValue,
          store.customRelativeUnit,
          store.customRelativeCount
        );
        startDate = r.startDate;
        endDate = r.endDate;
      }

      const cappedAt = Math.min(totalCount, EXPORT_MAX_ROWS);
      const result = await getLogs({
        query: store.searchQuery,
        _src: store.sources.join(','),
        start_date: startDate.toISOString(),
        end_date: endDate.toISOString(),
        limit: cappedAt,
        offset: 0,
        sort_by: store.sortBy,
        sort_order: store.sortOrder,
      });

      const logs = result?.logs ?? [];
      if (logs.length === 0) {
        toast({
          title: t('home.exportFailed'),
          description: t('home.exportNoRowsDesc'),
          variant: 'destructive',
        });
        return;
      }

      const jsonl = logs.map((log) => JSON.stringify(log)).join('\n') + '\n';
      const blob = new Blob([jsonl], { type: 'application/x-ndjson' });
      const url = URL.createObjectURL(blob);

      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      const a = document.createElement('a');
      a.href = url;
      a.download = `logsonic-export-${ts}.jsonl`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      if (totalCount > EXPORT_MAX_ROWS) {
        toast({
          title: t('home.exportCappedTitle', {
            cap: EXPORT_MAX_ROWS.toLocaleString(),
            total: totalCount.toLocaleString(),
          }),
          description: t('home.exportCappedDesc'),
          variant: 'default',
        });
      } else {
        toast({
          title: t('home.exportedRowsTitle', { n: logs.length.toLocaleString() }),
          variant: 'default',
        });
      }
    } catch (err) {
      toast({
        title: t('home.exportFailed'),
        description: err instanceof Error ? err.message : t('home.unknownError'),
        variant: 'destructive',
      });
    } finally {
      setIsExporting(false);
    }
  }, [
    store.resultCount,
    store.searchQuery,
    store.sources,
    store.isRelative,
    store.relativeValue,
    store.customRelativeCount,
    store.customRelativeUnit,
    store.UTCTimeSince,
    store.UTCTimeTo,
    store.sortBy,
    store.sortOrder,
    toast,
    t,
  ]);

  return (
    <Button
      type="button"
      variant="ghost"
      className="ls-toolbar-btn h-7 rounded-md px-2.5 flex items-center gap-1"
      onClick={handleExport}
      disabled={isExporting}
      title={t('home.exportTitle')}
    >
      {isExporting ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Download className="h-3.5 w-3.5" />
      )}
      <span className="text-xs">{isExporting ? t('home.exporting') : t('home.export')}</span>
    </Button>
  );
};

export default LogExportButton;
