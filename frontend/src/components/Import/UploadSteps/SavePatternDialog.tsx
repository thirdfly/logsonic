import { Save } from 'lucide-react';
import { FC, useEffect, useState } from 'react';

import StatusBanner from './StatusBanner';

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
import { toast } from '@/components/ui/use-toast';
import { getGrokPatterns, saveGrokPattern } from '@/lib/api-client';
import { GrokPatternRequest } from '@/lib/api-types';
import { useT } from '@/lib/i18n';
import { useImportStore } from '@/stores/useImportStore';

interface SavePatternDialogProps {
  open: boolean;
  onClose: () => void;
}

export const SavePatternDialog: FC<SavePatternDialogProps> = ({ open, onClose }) => {
  const t = useT();

  const {
    selectedPattern,
    setSelectedPattern,
    createNewPattern,
    isCreateNewPatternSelected,
    createNewPatternName,
    createNewPatternDescription,
    setCreateNewPatternName,
    setCreateNewPatternDescription,
    timestampInference,
    timestampOverrides,
    getActiveFile,
  } = useImportStore();

  // The user's effective resolution at the moment they clicked Save.
  // Prefer the active file's per-file state (multi-file mode) and
  // fall back to global state. Returns undefined when there's no
  // inference yet so the side-file isn't polluted with stub configs.
  const captureCurrentResolution = () => {
    const activeFile = getActiveFile();
    const inf = activeFile?.timestampInference ?? timestampInference;
    const overrides = activeFile?.timestampOverrides ?? timestampOverrides;
    if (!inf) return undefined;
    return { ...inf.resolution, ...overrides };
  };
  const [isLoading, setIsLoading] = useState(false);
  const [existingPatterns, setExistingPatterns] = useState<GrokPatternRequest[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showErrorBanner, setShowErrorBanner] = useState(true);

  // Fetch existing patterns when dialog opens
  useEffect(() => {
    const fetchPatterns = async () => {
      if (open) {
        try {
          const response = await getGrokPatterns();
          if (response.status === 'success' && response.patterns) {
            setExistingPatterns(response.patterns);
          }
        } catch (error) {
          console.error('Failed to fetch patterns:', error);
        }
      }
    };

    fetchPatterns();
  }, [open]);

  // Validate pattern name when it changes
  useEffect(() => {
    // Determine which pattern name we are validating
    const nameToCheck = isCreateNewPatternSelected ? createNewPatternName : selectedPattern?.name;

    if (nameToCheck && existingPatterns.length > 0) {
      const patternExists = existingPatterns.some(
        (pattern) => pattern.name.toLowerCase() === nameToCheck.toLowerCase()
      );

      if (patternExists) {
        setValidationError(t('import.nameExists', { name: nameToCheck }));
      } else {
        setValidationError(null);
      }
    } else {
      setValidationError(null);
    }
  }, [selectedPattern, createNewPatternName, isCreateNewPatternSelected, existingPatterns, t]);

  const savePattern = async () => {
    // Use createNewPattern if we are in creation mode, otherwise fallback to selectedPattern
    // But verify we have the correct name and description if using createNewPattern

    let patternToSave: GrokPatternRequest | null = null;

    const tsConfig = captureCurrentResolution();

    if (isCreateNewPatternSelected) {
      patternToSave = {
        name: createNewPatternName,
        pattern: createNewPattern.pattern,
        description: createNewPatternDescription,
        custom_patterns: createNewPattern.custom_patterns || {},
        priority: 0,
        timestamp_config: tsConfig,
      };
    } else if (selectedPattern) {
      patternToSave = {
        name: selectedPattern.name,
        pattern: selectedPattern.pattern,
        description: selectedPattern.description,
        custom_patterns: selectedPattern.custom_patterns || {},
        priority: 0,
        timestamp_config: tsConfig,
      };
    }

    if (!patternToSave) return;

    // Check for existing pattern name
    const patternExists = existingPatterns.some(
      (pattern) => pattern.name.toLowerCase() === patternToSave!.name.toLowerCase()
    );

    if (patternExists) {
      setValidationError(t('import.nameExists', { name: patternToSave.name }));
      setShowErrorBanner(true);
      return;
    }

    if (!patternToSave.pattern || !patternToSave.pattern.trim()) {
      setValidationError(t('import.contentMissing'));
      setShowErrorBanner(true);
      return;
    }

    setIsLoading(true);

    try {
      const response = await saveGrokPattern(patternToSave);
      if (response.status === 'success') {
        toast({
          title: t('import.patternSavedTitle'),
          description: t('import.patternSavedDesc'),
          variant: 'default',
        });
        onClose();
      } else {
        setValidationError(response.error || t('import.saveFailed'));
        setShowErrorBanner(true);
      }
    } catch (error) {
      setValidationError(t('import.unexpectedError'));
      setShowErrorBanner(true);
    } finally {
      setIsLoading(false);
    }
  };

  // Function to skip saving and continue
  const skipSaveAndContinue = () => {
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('import.saveCustomPattern')}</DialogTitle>
          <DialogDescription>{t('import.saveDescription')}</DialogDescription>
        </DialogHeader>

        {validationError && showErrorBanner && (
          <StatusBanner
            type="error"
            title={t('import.validationErrorTitle')}
            message={validationError}
            onClose={() => setShowErrorBanner(false)}
          />
        )}

        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="pattern-name" className="text-right">
              {t('import.patternNameLabel')}
            </Label>
            <Input
              id="pattern-name"
              value={
                isCreateNewPatternSelected ? createNewPatternName : selectedPattern?.name || ''
              }
              onChange={(e) => {
                if (isCreateNewPatternSelected) {
                  setCreateNewPatternName(e.target.value);
                } else if (selectedPattern) {
                  setSelectedPattern({ ...selectedPattern, name: e.target.value });
                }
              }}
              placeholder={t('import.namePlaceholder')}
              className={`col-span-3 ${validationError ? 'border-red-500' : ''}`}
            />
          </div>
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="pattern-desc" className="text-right">
              {t('import.descriptionLabel')}
            </Label>
            <Input
              id="pattern-desc"
              value={
                isCreateNewPatternSelected
                  ? createNewPatternDescription
                  : selectedPattern?.description || ''
              }
              onChange={(e) => {
                if (isCreateNewPatternSelected) {
                  setCreateNewPatternDescription(e.target.value);
                } else if (selectedPattern) {
                  setSelectedPattern({ ...selectedPattern, description: e.target.value });
                }
              }}
              placeholder={t('import.descPlaceholder')}
              className="col-span-3"
            />
          </div>
        </div>
        <DialogFooter className="flex justify-between">
          <Button variant="outline" onClick={skipSaveAndContinue}>
            {t('import.skipContinue')}
          </Button>
          <Button
            onClick={savePattern}
            disabled={
              (!isCreateNewPatternSelected
                ? !selectedPattern?.name.trim()
                : !createNewPatternName.trim()) ||
              isLoading ||
              !!validationError
            }
            className="bg-green-600 hover:bg-green-700"
          >
            {isLoading ? (
              <>
                <span className="animate-spin mr-2">⌛</span> {t('import.saving')}
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" /> {t('import.savePattern')}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default SavePatternDialog;
