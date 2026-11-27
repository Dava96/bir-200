import { useCallback, useEffect, useRef, useState } from 'react';
import { Events } from '@wailsio/runtime';
import {
  Service,
  type PatchEdit,
  type PatchView,
  type Summary,
} from '../../../bindings/github.com/Dava96/bir-200/internal/bankfile';

type Source = 'file' | 'recovery';
type Confirmation = Source | 'close';
type Operation = Source | 'save';
type Drafts = Partial<Record<number, PatchEdit>>;
type PatchDetails = { view: PatchView } | { error: string };

const emptyPatches: NonNullable<Summary['patches']> = [];

function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : String(cause);
}

export function useBankFileSession() {
  const [bank, setBank] = useState<Summary | null>(null);
  const [memory, setMemory] = useState<number | null>(null);
  const [details, setDetails] = useState<Partial<Record<number, PatchDetails>>>({});
  const [drafts, setDrafts] = useState<Drafts>({});
  const [operation, setOperation] = useState<Operation | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [recoveryPath, setRecoveryPath] = useState('');
  const generation = useRef(0);
  const loadingPatches = useRef(new Set<number>());
  const currentDrafts = useRef<Drafts>({});
  const operationInProgress = useRef(false);
  const closeAfterOperation = useRef(false);
  const closing = useRef(false);

  const patches = bank?.patches ?? emptyPatches;
  const selected = patches.find((patch) => patch.memory === memory);
  const detail = memory !== null ? details[memory] : undefined;
  const original = detail && 'view' in detail ? detail.view : null;
  const draft = memory !== null ? drafts[memory] : undefined;
  const amp = draft?.amp ?? original?.amp;
  const cab = draft?.cab ?? original?.cab;
  const dirty = Object.keys(drafts).length > 0;
  const disabled = Boolean(operation || bank?.readOnly);

  const closeApp = useCallback(() => {
    if (closing.current) {
      return;
    }
    closing.current = true;
    void Service.ConfirmClose().catch((cause: unknown) => {
      closing.current = false;
      setError(errorMessage(cause));
    });
  }, []);

  const requestClose = useCallback(() => {
    if (operationInProgress.current) {
      closeAfterOperation.current = true;
    } else if (Object.keys(currentDrafts.current).length > 0) {
      setConfirmation('close');
    } else {
      closeApp();
    }
  }, [closeApp]);

  useEffect(() => Events.On('bankfile:close-requested', requestClose), [requestClose]);

  const finishOperation = useCallback(() => {
    operationInProgress.current = false;
    setOperation(null);
    if (closeAfterOperation.current) {
      closeAfterOperation.current = false;
      requestClose();
    }
  }, [requestClose]);

  const updateDrafts = useCallback((next: Drafts) => {
    currentDrafts.current = next;
    setDrafts(next);
  }, []);

  const loadPatch = useCallback(async (number: number) => {
    const openedGeneration = generation.current;
    const pending = loadingPatches.current;
    if (pending.has(number)) {
      return;
    }
    pending.add(number);
    setDetails((current) => ({ ...current, [number]: undefined }));
    let result: PatchDetails;
    try {
      const view = await Service.Patch(number);
      result = view ? { view } : { error: 'The patch could not be read.' };
    } catch (cause) {
      result = { error: errorMessage(cause) };
    }
    pending.delete(number);
    if (generation.current === openedGeneration) {
      setDetails((current) => ({ ...current, [number]: result }));
    }
  }, []);

  const selectPatch = useCallback(
    (number: number) => {
      setMemory(number);
      if (!details[number] || 'error' in details[number]) {
        void loadPatch(number);
      }
    },
    [details, loadPatch]
  );
  const retryPatch = useCallback(() => {
    if (memory !== null && !operationInProgress.current && !closing.current) {
      void loadPatch(memory);
    }
  }, [loadPatch, memory]);

  const open = useCallback(
    async (source: Source) => {
      if (operationInProgress.current || closing.current) {
        return;
      }
      operationInProgress.current = true;
      setConfirmation(null);
      setOperation(source);
      setError('');
      try {
        const opened = source === 'file' ? await Service.Open() : await Service.OpenRecovery();
        if (!opened) {
          return;
        }
        generation.current++;
        loadingPatches.current = new Set();
        setBank(opened);
        updateDrafts({});
        setDetails({});
        setSaved(false);
        setRecoveryPath('');
        const first = opened.patches?.[0]?.memory ?? null;
        setMemory(first);
        if (first !== null) {
          void loadPatch(first);
        }
      } catch (cause) {
        setError(errorMessage(cause));
      } finally {
        finishOperation();
      }
    },
    [finishOperation, loadPatch, updateDrafts]
  );

  const requestOpen = useCallback(
    (source: Source) => {
      if (Object.keys(currentDrafts.current).length > 0) {
        setConfirmation(source);
      } else {
        void open(source);
      }
    },
    [open]
  );
  const openFile = useCallback(() => requestOpen('file'), [requestOpen]);
  const openRecovery = useCallback(() => requestOpen('recovery'), [requestOpen]);
  const cancelConfirmation = useCallback(() => setConfirmation(null), []);
  const confirmDiscard = useCallback(() => {
    if (confirmation === 'close') {
      closeApp();
    } else if (confirmation) {
      void open(confirmation);
    }
  }, [closeApp, confirmation, open]);

  const edit = useCallback(
    <Section extends 'amp' | 'cab'>(section: Section, value: NonNullable<PatchView[Section]>) => {
      if (
        memory === null ||
        original === null ||
        disabled ||
        operationInProgress.current ||
        closing.current
      ) {
        return;
      }
      setSaved(false);
      const changed = JSON.stringify(value) !== JSON.stringify(original[section]);
      const current = currentDrafts.current;
      const existing = current[memory] ?? { memory, amp: null, cab: null };
      const entry = { ...existing, [section]: changed ? value : null };
      const next = { ...current };
      if (entry.amp || entry.cab) {
        next[memory] = entry;
      } else {
        delete next[memory];
      }
      updateDrafts(next);
    },
    [memory, original, disabled, updateDrafts]
  );
  const editAmp = useCallback((value: NonNullable<PatchView['amp']>) => edit('amp', value), [edit]);
  const editCab = useCallback((value: NonNullable<PatchView['cab']>) => edit('cab', value), [edit]);

  const save = useCallback(async () => {
    const edits = Object.values(currentDrafts.current).filter((entry): entry is PatchEdit =>
      Boolean(entry)
    );
    if (disabled || edits.length === 0 || operationInProgress.current || closing.current) {
      return;
    }
    operationInProgress.current = true;
    setOperation('save');
    setError('');
    try {
      const result = await Service.Save(edits);
      setRecoveryPath(result.recoveryPath);
      if (result.failure) {
        setError(result.failure);
        return;
      }
      setDetails((current) => {
        const next = { ...current };
        for (const change of edits) {
          const previous = current[change.memory];
          if (!previous || !('view' in previous)) {
            continue;
          }
          next[change.memory] = {
            view: {
              ...previous.view,
              amp: change.amp ?? previous.view.amp,
              cab: change.cab ?? previous.view.cab,
            },
          };
        }
        return next;
      });
      updateDrafts({});
      setSaved(true);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      finishOperation();
    }
  }, [disabled, finishOperation, updateDrafts]);

  return {
    bank,
    patches,
    memory,
    selected,
    detail,
    original,
    draft,
    amp,
    cab,
    drafts,
    dirty,
    disabled,
    operation,
    error,
    saved,
    recoveryPath,
    confirmation,
    selectPatch,
    retryPatch,
    openFile,
    openRecovery,
    cancelConfirmation,
    confirmDiscard,
    editAmp,
    editCab,
    save,
  };
}
