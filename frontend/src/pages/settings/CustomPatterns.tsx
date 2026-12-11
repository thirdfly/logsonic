import { Download, Loader2, Pencil, Plus, Save, Search, Trash2, Upload, X } from 'lucide-react';
import { FC, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { SettingsLayout } from './SettingsLayout';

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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import {
  deleteGrokPattern,
  getGrokPatterns,
  saveGrokPattern,
  updateGrokPattern,
} from '@/lib/api-client';
import { GrokPatternRequest } from '@/lib/api-types';
import { useT } from '@/lib/i18n';
import { buildPatternsExport, parsePatternsImport } from '@/lib/patternExport';

type CustomPatternRow = { key: string; value: string };

// Editable working copy of a pattern. custom_patterns is flattened to rows
// so the user can add / rename / remove keys, then folded back on save.
type PatternDraft = {
  name: string;
  description: string;
  pattern: string;
  priority: number;
  customRows: CustomPatternRow[];
};

const emptyDraft = (): PatternDraft => ({
  name: '',
  description: '',
  pattern: '',
  priority: 0,
  customRows: [],
});

const toDraft = (p: GrokPatternRequest): PatternDraft => ({
  name: p.name,
  description: p.description || '',
  pattern: p.pattern || '',
  priority: p.priority || 0,
  customRows: Object.entries(p.custom_patterns || {}).map(([key, value]) => ({ key, value })),
});

const CustomPatterns: FC = () => {
  const { toast } = useToast();
  const t = useT();
  const navigate = useNavigate();

  const [patterns, setPatterns] = useState<GrokPatternRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');

  // Edit/create dialog state. `isCreate` switches the dialog between editing
  // an existing pattern (name locked) and creating a new one (name editable).
  const [draft, setDraft] = useState<PatternDraft | null>(null);
  const [isCreate, setIsCreate] = useState(false);
  const [saving, setSaving] = useState(false);

  // Delete confirmation state
  const [pendingDelete, setPendingDelete] = useState<GrokPatternRequest | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Import (file upload) state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);

  const loadPatterns = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await getGrokPatterns();
      if (res.status === 'success' && res.patterns) {
        // Highest priority first, then alphabetical for a stable order.
        const sorted = [...res.patterns].sort(
          (a, b) => (b.priority || 0) - (a.priority || 0) || a.name.localeCompare(b.name)
        );
        setPatterns(sorted);
      } else {
        setLoadError(res.error || t('settings.loadFailed'));
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : t('settings.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPatterns();
  }, [loadPatterns]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return patterns;
    return patterns.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.pattern || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
    );
  }, [patterns, filter]);

  const openCreate = () => {
    setIsCreate(true);
    setDraft(emptyDraft());
  };

  const openEdit = (p: GrokPatternRequest) => {
    setIsCreate(false);
    setDraft(toDraft(p));
  };

  const handleSave = async () => {
    if (!draft) return;

    const name = draft.name.trim();
    if (isCreate && !name) {
      toast({
        title: t('settings.nameRequired'),
        description: t('settings.nameRequiredDesc'),
        variant: 'destructive',
      });
      return;
    }
    if (isCreate && patterns.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      toast({
        title: t('settings.nameExists'),
        description: t('settings.nameExistsDesc', { name }),
        variant: 'destructive',
      });
      return;
    }
    if (!draft.pattern.trim()) {
      toast({
        title: t('settings.patternRequired'),
        description: t('settings.patternRequiredDesc'),
        variant: 'destructive',
      });
      return;
    }

    // Fold the custom-pattern rows back into a Record, skipping blank keys.
    const customPatterns: Record<string, string> = {};
    for (const row of draft.customRows) {
      const key = row.key.trim();
      if (key) customPatterns[key] = row.value;
    }

    const original = patterns.find((p) => p.name === draft.name);

    const request: GrokPatternRequest = {
      name,
      description: draft.description,
      pattern: draft.pattern,
      priority: draft.priority,
      custom_patterns: customPatterns,
      // Preserve the saved timestamp config on edit — this page doesn't edit it.
      timestamp_config: original?.timestamp_config,
    };

    setSaving(true);
    try {
      const res = isCreate ? await saveGrokPattern(request) : await updateGrokPattern(request);
      if (res.status === 'success') {
        toast({
          title: isCreate ? t('settings.patternCreated') : t('settings.patternUpdated'),
          description: t('settings.savedDesc', { name }),
        });
        setDraft(null);
        await loadPatterns();
      } else {
        toast({
          title: isCreate ? t('settings.createFailed') : t('settings.updateFailed'),
          description: res.error || t('settings.saveFailedDesc'),
          variant: 'destructive',
        });
      }
    } catch (err) {
      toast({
        title: isCreate ? t('settings.createFailed') : t('settings.updateFailed'),
        description: err instanceof Error ? err.message : t('settings.saveFailedDesc'),
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const res = await deleteGrokPattern(pendingDelete.name);
      if (res.status === 'success') {
        toast({
          title: t('settings.patternDeleted'),
          description: t('settings.removedDesc', { name: pendingDelete.name }),
        });
        setPendingDelete(null);
        await loadPatterns();
      } else {
        toast({
          title: t('settings.deleteFailed'),
          description: res.error || t('settings.deleteFailedDesc'),
          variant: 'destructive',
        });
      }
    } catch (err) {
      toast({
        title: t('settings.deleteFailed'),
        description: err instanceof Error ? err.message : t('settings.deleteFailedDesc'),
        variant: 'destructive',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = () => {
    if (patterns.length === 0) return;
    const envelope = buildPatternsExport(patterns);
    const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logsonic-patterns-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast({
      title: t('settings.exported'),
      description:
        patterns.length === 1
          ? t('settings.exportedDescOne', { count: patterns.length })
          : t('settings.exportedDescMany', { count: patterns.length }),
    });
  };

  const onImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset the input so selecting the same file again re-triggers onChange.
    e.target.value = '';
    if (!file) return;

    setImporting(true);
    try {
      const { patterns: incoming, warnings } = parsePatternsImport(await file.text());

      // Upsert: existing names are updated (PUT), new ones created (POST).
      const existing = new Set(patterns.map((p) => p.name.toLowerCase()));
      let created = 0;
      let updated = 0;
      let failed = 0;

      for (const p of incoming) {
        const key = p.name.toLowerCase();
        const isUpdate = existing.has(key);
        try {
          const res = isUpdate ? await updateGrokPattern(p) : await saveGrokPattern(p);
          if (res.status === 'success') {
            if (isUpdate) {
              updated++;
            } else {
              created++;
              existing.add(key);
            }
          } else {
            failed++;
          }
        } catch {
          failed++;
        }
      }

      await loadPatterns();

      const parts: string[] = [];
      if (created) parts.push(t('settings.importAdded', { count: created }));
      if (updated) parts.push(t('settings.importUpdated', { count: updated }));
      if (failed) parts.push(t('settings.importFailedCount', { count: failed }));
      toast({
        title: failed ? t('settings.importErrors') : t('settings.importDone'),
        description: parts.join(', ') || t('settings.nothingToImport'),
        variant: failed ? 'destructive' : 'default',
      });
      if (warnings.length) {
        warnings.forEach((w) => console.warn('[pattern import]', w));
        toast({
          title:
            warnings.length === 1
              ? t('settings.importNotesOne', { count: warnings.length })
              : t('settings.importNotesMany', { count: warnings.length }),
          description: warnings.slice(0, 3).join(' '),
        });
      }
    } catch (err) {
      toast({
        title: t('settings.importFailed'),
        description: err instanceof Error ? err.message : t('settings.importReadError'),
        variant: 'destructive',
      });
    } finally {
      setImporting(false);
    }
  };

  const updateRow = (idx: number, field: keyof CustomPatternRow, value: string) => {
    setDraft((d) =>
      d
        ? {
            ...d,
            customRows: d.customRows.map((r, i) => (i === idx ? { ...r, [field]: value } : r)),
          }
        : d
    );
  };

  return (
    <SettingsLayout>
      {/* Section heading (design .settings-section) */}
      <div style={{ marginBottom: 4 }}>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--ls-text)' }}>
          {t('settings.patternsTitle')}
        </h2>
        <p style={{ margin: '4px 0 14px', fontSize: 12.5, color: 'var(--ls-text-2)' }}>
          {t('settings.patternsDesc')}
        </p>
      </div>

      {/* Toolbar: filter + import / export / add */}
      <div className="flex items-center" style={{ gap: 6, marginBottom: 12 }}>
        <div className="ls-set-search">
          <Search size={12} style={{ color: 'var(--ls-text-3)', flexShrink: 0 }} />
          <input
            placeholder={t('settings.filterPlaceholder')}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          {filter && (
            <X
              size={13}
              style={{ color: 'var(--ls-text-3)', cursor: 'pointer', flexShrink: 0 }}
              onClick={() => setFilter('')}
            />
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={onImportFile}
        />
        <Button
          size="sm"
          variant="outline"
          onClick={() => fileInputRef.current?.click()}
          disabled={importing}
          title={t('settings.importTitle')}
        >
          {importing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Upload className="h-3.5 w-3.5" />
          )}
          {t('settings.importAction')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={handleExport}
          disabled={patterns.length === 0}
          title={t('settings.exportTitle')}
        >
          <Download className="h-3.5 w-3.5" /> {t('settings.exportAction')}
        </Button>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-3.5 w-3.5" /> {t('settings.addPattern')}
        </Button>
      </div>

      {/* Content */}
      {loading ? (
        <div
          className="flex items-center justify-center"
          style={{ gap: 8, padding: '48px 0', color: 'var(--ls-text-3)', fontSize: 13 }}
        >
          <Loader2 size={16} className="animate-spin" /> {t('settings.loadingPatterns')}
        </div>
      ) : loadError ? (
        <div
          style={{
            padding: '14px 16px',
            borderRadius: 8,
            background: 'var(--ls-err-soft)',
            border: '1px solid color-mix(in srgb, var(--ls-err) 25%, transparent)',
            color: 'var(--ls-err)',
            fontSize: 13,
          }}
        >
          {loadError}
          <div style={{ marginTop: 10 }}>
            <Button variant="outline" size="sm" onClick={loadPatterns}>
              {t('common.retry')}
            </Button>
          </div>
        </div>
      ) : patterns.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center text-center"
          style={{
            padding: '56px 24px',
            borderRadius: 'var(--ls-radius-lg)',
            background: 'var(--ls-panel)',
            border: '1px dashed var(--ls-border)',
            color: 'var(--ls-text-3)',
          }}
        >
          <p style={{ fontSize: 14, fontWeight: 500, color: 'var(--ls-text-2)' }}>
            {t('settings.noPatternsYet')}
          </p>
          <p style={{ fontSize: 12.5, marginTop: 4, maxWidth: 380 }}>
            {t('settings.noPatternsHint')}
          </p>
          <div className="flex" style={{ gap: 8, marginTop: 16 }}>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" /> {t('settings.addPattern')}
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/import')}>
              {t('settings.goToImport')}
            </Button>
          </div>
        </div>
      ) : (
        <table className="ls-dtable">
          <thead>
            <tr>
              <th>{t('settings.colName')}</th>
              <th>{t('settings.colGrok')}</th>
              <th style={{ width: 110 }}>{t('settings.colPrimitives')}</th>
              <th style={{ width: 80, textAlign: 'right' }}>{t('settings.colPriority')}</th>
              <th style={{ width: 80 }} />
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted" style={{ textAlign: 'center', padding: '24px' }}>
                  {t('settings.noMatch', { filter })}
                </td>
              </tr>
            ) : (
              filtered.map((p) => {
                const primCount = p.custom_patterns ? Object.keys(p.custom_patterns).length : 0;
                return (
                  <tr key={p.name}>
                    <td style={{ fontWeight: 500 }}>
                      {p.name}
                      {p.description && (
                        <div
                          style={{
                            fontWeight: 400,
                            fontSize: 11.5,
                            color: 'var(--ls-text-3)',
                            marginTop: 2,
                          }}
                        >
                          {p.description}
                        </div>
                      )}
                    </td>
                    <td
                      className="mono muted"
                      style={{
                        maxWidth: 360,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                      title={p.pattern}
                    >
                      {p.pattern}
                    </td>
                    <td className="muted">
                      {primCount > 0
                        ? primCount === 1
                          ? t('settings.primitiveCountOne', { count: primCount })
                          : t('settings.primitiveCountMany', { count: primCount })
                        : '—'}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <span className="ls-chip ls-chip-neutral ls-chip-mono">
                        {p.priority || 0}
                      </span>
                    </td>
                    <td>
                      <div
                        className="flex items-center"
                        style={{ gap: 2, justifyContent: 'flex-end' }}
                      >
                        <button
                          type="button"
                          className="ls-icon-btn"
                          aria-label={t('settings.editNamed', { name: p.name })}
                          title={t('settings.editAction')}
                          onClick={() => openEdit(p)}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="ls-icon-btn danger"
                          aria-label={t('settings.deleteNamed', { name: p.name })}
                          title={t('common.delete')}
                          onClick={() => setPendingDelete(p)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      )}

      {/* Edit / create dialog */}
      <Dialog open={!!draft} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{isCreate ? t('settings.addPattern') : t('settings.editPatternTitle')}</DialogTitle>
            <DialogDescription>
              {isCreate ? t('settings.createDesc') : t('settings.editDesc')}
            </DialogDescription>
          </DialogHeader>

          {draft && (
            <div className="grid gap-4 py-2">
              <div className="grid gap-1.5">
                <Label htmlFor="edit-name">{t('settings.colName')}</Label>
                <Input
                  id="edit-name"
                  value={draft.name}
                  disabled={!isCreate}
                  placeholder={t('settings.namePlaceholder')}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="edit-desc">{t('settings.labelDescription')}</Label>
                <Input
                  id="edit-desc"
                  value={draft.description}
                  placeholder={t('settings.descPlaceholder')}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="edit-pattern">{t('settings.colGrok')}</Label>
                <Textarea
                  id="edit-pattern"
                  value={draft.pattern}
                  rows={3}
                  className="font-mono text-xs"
                  placeholder={t('settings.grokPlaceholder')}
                  onChange={(e) => setDraft({ ...draft, pattern: e.target.value })}
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="edit-priority">{t('settings.colPriority')}</Label>
                <Input
                  id="edit-priority"
                  type="number"
                  value={draft.priority}
                  className="w-28"
                  onChange={(e) =>
                    setDraft({ ...draft, priority: Number.parseInt(e.target.value, 10) || 0 })
                  }
                />
              </div>

              <div className="grid gap-1.5">
                <Label>{t('settings.labelPrimitives')}</Label>
                <div className="flex flex-col gap-2">
                  {draft.customRows.length === 0 && (
                    <p className="text-xs text-muted-foreground">{t('settings.noneDefined')}</p>
                  )}
                  {draft.customRows.map((row, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <Input
                        value={row.key}
                        placeholder={t('settings.keyPlaceholder')}
                        className="font-mono text-xs"
                        style={{ flex: '0 0 35%' }}
                        onChange={(e) => updateRow(idx, 'key', e.target.value)}
                      />
                      <Input
                        value={row.value}
                        placeholder={t('settings.valuePlaceholder')}
                        className="font-mono text-xs"
                        onChange={(e) => updateRow(idx, 'value', e.target.value)}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t('settings.removePrimitiveAria')}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            customRows: draft.customRows.filter((_, i) => i !== idx),
                          })
                        }
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          customRows: [...draft.customRows, { key: '', value: '' }],
                        })
                      }
                    >
                      <Plus className="h-3.5 w-3.5" /> {t('settings.addPrimitive')}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setDraft(null)} disabled={saving}>
              {t('common.cancel')}
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> {t('settings.saving')}
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />{' '}
                  {isCreate ? t('settings.createPattern') : t('settings.saveChanges')}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('settings.deletePatternConfirm')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('settings.deletePatternDesc', { name: pendingDelete?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                // Keep the dialog open while the request is in flight; we
                // close it ourselves on success.
                e.preventDefault();
                handleDelete();
              }}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> {t('settings.deleting')}
                </>
              ) : (
                t('common.delete')
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsLayout>
  );
};

export default CustomPatterns;
