import { FolderOpen, Loader2 } from 'lucide-react';
import { FC, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { SettingsLayout } from './SettingsLayout';

import type { StorageDay, StorageResponse } from '@/lib/api-types';

import { CopyableValue } from '@/components/settings/CopyableValue';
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
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import { deleteStorageDay, getStorage, updateStorage } from '@/lib/api-client';
import { apiErrorMessage } from '@/lib/api-errors';
import { useT } from '@/lib/i18n';
import { isNativeShell, revealStoragePath } from '@/lib/native';
import { formatBytes } from '@/lib/utils';
import { refreshAfterMutation } from '@/stores/useSourcesStore';

const MAX_RETENTION_DAYS = 3650;

const card = settingsCard;
const rowStyle = settingsRow;
const label = settingsLabel;
const note = settingsNote;
const n = (v: number) => v.toLocaleString();

type Translate = (key: string, vars?: Record<string, string | number>) => string;

const retentionSourceLine = (s: StorageResponse, t: Translate): string => {
  switch (s.retention_source) {
    case 'config':
      return s.retention_default > 0
        ? t('settings.retentionSetOverride', { days: s.retention_default })
        : t('settings.retentionSetHere');
    case 'flag':
      return t('settings.retentionFromFlag');
    default:
      return t('settings.retentionNone');
  }
};

/**
 * Storage settings: how long logs are kept (saved server-side in
 * config.json, which wins over the CLI flag), what is on disk per day with
 * a delete per row, and where the index lives.
 */
const StorageSettings: FC = () => {
  const { toast } = useToast();
  const t = useT();
  const [storage, setStorage] = useState<StorageResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retentionInput, setRetentionInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDay, setConfirmDay] = useState<StorageDay | null>(null);
  const [deletingDay, setDeletingDay] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const s = await getStorage();
      setStorage(s);
      setRetentionInput(String(s.retention_days));
      setError(null);
    } catch (err) {
      setError(apiErrorMessage(err, t('settings.loadError')));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  // Digits only, so "1e3" or "7.0" don't save as 1000 / 7 while the help
  // text says "a whole number".
  const parsed = /^\d+$/.test(retentionInput.trim()) ? Number(retentionInput.trim()) : NaN;
  const validRetention = Number.isInteger(parsed) && parsed >= 0 && parsed <= MAX_RETENTION_DAYS;
  const unchanged =
    storage !== null &&
    validRetention &&
    parsed === storage.retention_days &&
    storage.retention_source !== 'none';

  const saveRetention = async (days: number | null) => {
    setSaving(true);
    try {
      const s = await updateStorage({ retention_days: days });
      setStorage(s);
      setRetentionInput(String(s.retention_days));
      toast({
        title:
          days === null
            ? t('settings.retentionCleared')
            : days === 0
              ? t('settings.retentionOff')
              : days === 1
                ? t('settings.retentionSetOne', { count: days })
                : t('settings.retentionSetMany', { count: days }),
        description: days === null ? retentionSourceLine(s, t) : undefined,
      });
      await refreshAfterMutation();
    } catch (err) {
      toast({
        title: t('settings.retentionSaveError'),
        description: apiErrorMessage(err, t('settings.tryAgainDot')),
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const deleteDay = async () => {
    const day = confirmDay;
    setConfirmDay(null);
    if (!day) return;
    setDeletingDay(day.date);
    try {
      const resp = await deleteStorageDay(day.date);
      toast({
        title: t('settings.deletedDayToast', { date: day.date }),
        description: t('settings.rowsRemovedDesc', { count: n(resp.rows_deleted) }),
      });
      await load();
      await refreshAfterMutation();
    } catch (err) {
      toast({
        title: t('settings.deleteDayErrorToast', { date: day.date }),
        description: apiErrorMessage(err, t('settings.tryAgainDot')),
        variant: 'destructive',
      });
    } finally {
      setDeletingDay(null);
    }
  };

  const reveal = () => {
    if (!revealStoragePath()) {
      toast({
        title: t('settings.revealAppOnly'),
        description: t('settings.copyInstead'),
      });
    }
  };

  return (
    <SettingsLayout>
      <div style={{ marginBottom: 4 }}>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--ls-text)' }}>
          {t('settings.storageTitle')}
        </h2>
        <p style={{ margin: '4px 0 14px', fontSize: 12.5, color: 'var(--ls-text-2)' }}>
          {t('settings.storageDesc')}
        </p>
      </div>

      {error && (
        <p style={{ ...note, color: 'var(--ls-err)', marginBottom: 14 }}>
          {error}{' '}
          <button type="button" className="underline" onClick={() => void load()}>
            {t('settings.tryAgain')}
          </button>
        </p>
      )}

      {/* Retention */}
      <div style={card} data-testid="storage-retention">
        <div className="flex items-center justify-between" style={rowStyle(true)}>
          <span style={label}>{t('settings.keepLogsFor')}</span>
          <div className="flex items-center" style={{ gap: 8 }}>
            <Input
              aria-label={t('settings.retentionDaysAria')}
              inputMode="numeric"
              value={retentionInput}
              onChange={(e) => setRetentionInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && validRetention && !unchanged && !saving)
                  void saveRetention(parsed);
              }}
              style={{ width: 88, textAlign: 'right' }}
              disabled={storage === null || saving}
            />
            <span style={note}>{t('settings.daysUnit')}</span>
            <Button
              size="sm"
              onClick={() => void saveRetention(parsed)}
              disabled={!validRetention || unchanged || saving}
            >
              {saving ? t('settings.saving') : t('settings.save')}
            </Button>
          </div>
        </div>
        <div style={{ ...rowStyle(false), ...note }}>
          {storage ? (
            <>
              {storage.retention_days === 0 ? `${t('settings.keptForever')} ` : ''}
              {retentionSourceLine(storage, t)}{' '}
              {storage.retention_source === 'config' && (
                <button
                  type="button"
                  className="underline"
                  onClick={() => void saveRetention(null)}
                  disabled={saving}
                  style={{ color: 'var(--ls-accent-text)' }}
                >
                  {storage.retention_default > 0
                    ? t('settings.clearUseFlag', { days: storage.retention_default })
                    : t('settings.clearOverride')}
                </button>
              )}
              {!validRetention && retentionInput.trim() !== '' && (
                <span style={{ color: 'var(--ls-err)' }}>
                  {' '}
                  {t('settings.invalidRetention', { max: MAX_RETENTION_DAYS })}
                </span>
              )}
              <div style={{ marginTop: 4 }}>{t('settings.retentionNote')}</div>
            </>
          ) : (
            t('common.loading')
          )}
        </div>
      </div>

      {/* Days on disk */}
      <div style={card} data-testid="storage-days">
        <div className="flex items-center justify-between" style={rowStyle(true)}>
          <span style={label}>{t('settings.daysOnDisk')}</span>
          <span className="ls-mono-inline">
            {storage
              ? storage.days.length === 1
                ? t('settings.daysSummaryOne', {
                    count: storage.days.length,
                    size: formatBytes(storage.total_bytes),
                  })
                : t('settings.daysSummaryMany', {
                    count: storage.days.length,
                    size: formatBytes(storage.total_bytes),
                  })
              : '…'}
          </span>
        </div>
        {storage && storage.days.length === 0 && (
          <div style={{ ...rowStyle(false), ...note }}>
            {t('settings.noLogsYet')}{' '}
            <Link to="/import" className="underline" style={{ color: 'var(--ls-accent-text)' }}>
              {t('settings.importLink')}
            </Link>{' '}
            {t('settings.toGetStarted')}
          </div>
        )}
        {storage?.days.map((d) => (
          <div
            key={d.date}
            className="flex items-center justify-between"
            style={rowStyle(false)}
            data-testid="storage-day"
          >
            <span className="ls-mono-inline">{d.date}</span>
            <div className="flex items-center" style={{ gap: 16 }}>
              <span className="ls-mono-inline" style={{ color: 'var(--ls-text-2)' }}>
                {t('settings.rowsCount', { count: n(d.rows) })}
              </span>
              <span
                className="ls-mono-inline"
                style={{ color: 'var(--ls-text-2)', minWidth: 72, textAlign: 'right' }}
              >
                {formatBytes(d.bytes)}
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="ls-danger-btn h-6 px-2 text-[11px]"
                onClick={() => setConfirmDay(d)}
                disabled={deletingDay !== null}
                aria-label={t('settings.deleteNamed', { name: d.date })}
              >
                {deletingDay === d.date ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  t('common.delete')
                )}
              </Button>
            </div>
          </div>
        ))}
      </div>

      {/* Location */}
      <div style={card} data-testid="storage-location">
        <div className="flex items-center justify-between" style={rowStyle(true)}>
          <span style={label}>{t('settings.indexFolder')}</span>
          <div className="flex items-center" style={{ gap: 8, minWidth: 0 }}>
            {storage ? (
              <CopyableValue value={storage.path} />
            ) : (
              <span className="ls-mono-inline">…</span>
            )}
            {isNativeShell() && (
              <Button size="sm" variant="outline" onClick={reveal}>
                <FolderOpen className="h-3.5 w-3.5" /> {t('settings.revealInFinder')}
              </Button>
            )}
          </div>
        </div>
        <div className="flex items-center justify-between" style={rowStyle(false)}>
          <span style={label}>{t('settings.settingsFile')}</span>
          {storage?.config_path ? (
            <CopyableValue value={storage.config_path} />
          ) : (
            <span className="ls-mono-inline">…</span>
          )}
        </div>
        <div style={{ ...rowStyle(false), ...note }}>
          {t('settings.precedenceNote')}{' '}
          <a
            href="https://github.com/logsonic/logsonic/blob/main/docs/configuration.md#retention-precedence"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            {t('settings.precedenceLink')}
          </a>
          .
        </div>
      </div>

      <AlertDialog open={confirmDay !== null} onOpenChange={(o) => !o && setConfirmDay(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('settings.deleteDayConfirm', { date: confirmDay?.date ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDay && (
                <>
                  {t('settings.deleteDayDesc', {
                    rows: n(confirmDay.rows),
                    size: formatBytes(confirmDay.bytes),
                  })}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className="ls-danger-action text-white"
              onClick={() => void deleteDay()}
            >
              {t('settings.deleteDayAction')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsLayout>
  );
};

export default StorageSettings;
