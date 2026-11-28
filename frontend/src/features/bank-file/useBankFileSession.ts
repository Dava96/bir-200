import { useCallback, useEffect, useRef, useState } from 'react';
import { Events } from '@wailsio/runtime';
import { BankfileCloseRequested } from '../../../bindings/events';
import {
  Service,
  type PatchEdit,
  type PatchView,
  type Summary,
} from '../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import {
  applyPatchDraft,
  commitPatchEdits,
  type PatchDetails,
  type PatchDetailsByMemory,
  type PatchDrafts,
  type PatchSection,
  updatePatchDraft,
} from './patchEdits';

type Source = 'file' | 'recovery';
type Confirmation = Source | 'close';
type Operation = Source | 'save';

const emptyPatches: NonNullable<Summary['patches']> = [];

function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : String(cause);
}

export function useBankFileSession() {
  const [bank, setBank] = useState<Summary | null>(null);
  const [memory, setMemory] = useState<number | null>(null);
  const [details, setDetails] = useState<PatchDetailsByMemory>({});
  const [drafts, setDrafts] = useState<PatchDrafts>({});
  const [operation, setOperation] = useState<Operation | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [recoveryPath, setRecoveryPath] = useState('');
  const generation = useRef(0);
  const loadingPatches = useRef(new Set<number>());
  const currentDrafts = useRef<PatchDrafts>({});
  const operationInProgress = useRef(false);
  const closeAfterOperation = useRef(false);
  const closing = useRef(false);

  const patches = bank?.patches ?? emptyPatches;
  const selected = patches.find((patch) => patch.memory === memory);
  const detail = memory !== null ? details[memory] : undefined;
  const original = detail && 'view' in detail ? detail.view : null;
  const draft = memory !== null ? drafts[memory] : undefined;
  const view = original && draft ? applyPatchDraft(original, draft) : original;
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

  useEffect(() => Events.On(BankfileCloseRequested, requestClose), [requestClose]);

  const finishOperation = useCallback(() => {
    operationInProgress.current = false;
    setOperation(null);
    if (closeAfterOperation.current) {
      closeAfterOperation.current = false;
      requestClose();
    }
  }, [requestClose]);

  const updateDrafts = useCallback((next: PatchDrafts) => {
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
    <Section extends PatchSection>(section: Section, value: NonNullable<PatchEdit[Section]>) => {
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
      updateDrafts(updatePatchDraft(currentDrafts.current, memory, original, section, value));
    },
    [memory, original, disabled, updateDrafts]
  );
  const editAmp = useCallback((value: NonNullable<PatchView['amp']>) => edit('amp', value), [edit]);
  const editCab = useCallback((value: NonNullable<PatchView['cab']>) => edit('cab', value), [edit]);
  const isPatchDirty = useCallback((number: number) => Boolean(drafts[number]), [drafts]);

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
      setDetails((current) => commitPatchEdits(current, edits));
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
    patchEditor: {
      backupPath: bank?.path,
      options: bank && {
        ampModels: bank.ampModels,
        gainModes: bank.gainModes,
        gainMax: bank.gainMax,
        ampLevelMax: bank.ampLevelMax,
        cabOptions: bank.cabOptions,
        cabLevelMax: bank.cabLevelMax,
      },
      patches,
      selected,
      loadingPatch: !detail,
      patchError: detail && 'error' in detail ? detail.error : null,
      view,
      dirty: Boolean(draft),
      ampDirty: Boolean(draft?.amp),
      cabDirty: Boolean(draft?.cab),
      pending: operation !== null,
      opening: operation === 'file',
      disabled,
      isPatchDirty,
      selectPatch,
      retryPatch,
      editAmp,
      editCab,
    },
    dirty,
    disabled,
    operation,
    error,
    saved,
    recoveryPath,
    confirmation,
    openFile,
    openRecovery,
    cancelConfirmation,
    confirmDiscard,
    save,
  };
}
