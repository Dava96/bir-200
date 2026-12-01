import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clipboard, Events } from '@wailsio/runtime';
import { BankfileCloseRequested } from '../../../bindings/events';
import {
  Service,
  type CabOption,
  type DeviceSettingsEdit,
  type EQSettings,
  type PatchEdit,
  type PatchRow,
  type PatchView,
  type SharedPatch,
  type Summary,
} from '../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import {
  applyPatchDraft,
  commitPatchEdits,
  patchEdit,
  type PatchDetails,
  type PatchDetailsByMemory,
  type PatchDrafts,
  type PatchEditSection,
  updatePatchDraft,
} from './patchEdits';

type Source = 'file' | 'recovery';
type Confirmation = Source | 'close';
type Operation = Source | 'save' | 'patch-file';
export type PatchAction = 'copy' | 'copy-with-user-irs' | 'paste' | 'duplicate' | 'delete';

const emptyDeviceEdit: DeviceSettingsEdit = { values: {}, eq: null, midiMap: {} };
const emptyPatches: NonNullable<Summary['patches']> = [];

export type ListedPatch = PatchRow & { slot: number };

function hasDeviceEdits(draft: DeviceSettingsEdit) {
  return (
    draft.eq !== null ||
    Object.keys(draft.values ?? {}).length > 0 ||
    Object.keys(draft.midiMap ?? {}).length > 0
  );
}

function pendingReplacements(drafts: PatchDrafts) {
  return Object.values(drafts).filter((edit): edit is PatchEdit => Boolean(edit?.replacement));
}

function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : String(cause);
}

export function useBankFileSession() {
  const [bank, setBank] = useState<Summary | null>(null);
  const [backupRevision, setBackupRevision] = useState(0);
  const [memory, setMemory] = useState<number | null>(null);
  const [details, setDetails] = useState<PatchDetailsByMemory>({});
  const [drafts, setDrafts] = useState<PatchDrafts>({});
  const [replacementDetails, setReplacementDetails] = useState<
    Partial<Record<number, { view: PatchView; irs: CabOption[] }>>
  >({});
  const [deviceDraft, setDeviceDraft] = useState(emptyDeviceEdit);
  const [order, setOrder] = useState<number[] | null>(null);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [patchNotice, setPatchNotice] = useState('');
  const [recoveryPath, setRecoveryPath] = useState('');
  const generation = useRef(0);
  const loadingPatches = useRef(new Set<number>());
  const currentDrafts = useRef<PatchDrafts>({});
  const currentDeviceDraft = useRef(emptyDeviceEdit);
  const currentOrder = useRef<number[] | null>(null);
  const operationInProgress = useRef(false);
  const closeAfterOperation = useRef(false);
  const closing = useRef(false);

  const storedPatches = bank?.patches ?? emptyPatches;
  const patches = useMemo<ListedPatch[]>(
    () =>
      (order ? order.map((number) => storedPatches[number - 1]) : storedPatches).map(
        (patch, index) => ({
          memory: patch.memory,
          name:
            drafts[patch.memory]?.name ?? replacementDetails[patch.memory]?.view.name ?? patch.name,
          slot: index + 1,
        })
      ),
    [drafts, order, replacementDetails, storedPatches]
  );
  const selected = patches.find((patch) => patch.memory === memory);
  const detail = memory !== null ? (replacementDetails[memory] ?? details[memory]) : undefined;
  const original = detail && 'view' in detail ? detail.view : null;
  const draft = memory !== null ? drafts[memory] : undefined;
  const view = original && draft ? applyPatchDraft(original, draft) : original;
  const deviceDirty = hasDeviceEdits(deviceDraft);
  const dirty = order !== null || Object.keys(drafts).length > 0 || deviceDirty;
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
    const field = document.activeElement;
    if (field instanceof HTMLInputElement && field.hasAttribute('data-commit-on-blur')) {
      field.blur();
    }
    if (operationInProgress.current) {
      closeAfterOperation.current = true;
    } else if (
      currentOrder.current ||
      Object.keys(currentDrafts.current).length > 0 ||
      hasDeviceEdits(currentDeviceDraft.current)
    ) {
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

  const updateDeviceDraft = useCallback((next: DeviceSettingsEdit) => {
    currentDeviceDraft.current = next;
    setDeviceDraft(next);
  }, []);

  const updateOrder = useCallback((next: number[] | null) => {
    currentOrder.current = next;
    setOrder(next);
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
      if (!replacementDetails[number] && (!details[number] || 'error' in details[number])) {
        void loadPatch(number);
      }
    },
    [details, loadPatch, replacementDetails]
  );
  const movePatch = useCallback(
    (number: number, slot: number) => {
      if (disabled || operationInProgress.current || closing.current) {
        return;
      }
      const next = currentOrder.current?.slice() ?? storedPatches.map((patch) => patch.memory);
      const from = next.indexOf(number);
      const to = slot - 1;
      if (from < 0 || to < 0 || to >= next.length || from === to) {
        return;
      }
      next.splice(from, 1);
      next.splice(to, 0, number);
      updateOrder(next.every((entry, index) => entry === index + 1) ? null : next);
      setSaved(false);
      selectPatch(number);
    },
    [disabled, selectPatch, storedPatches, updateOrder]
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
      setPatchNotice('');
      try {
        const opened = source === 'file' ? await Service.Open() : await Service.OpenRecovery();
        if (!opened) {
          return;
        }
        generation.current++;
        loadingPatches.current = new Set();
        setBank(opened);
        setBackupRevision((revision) => revision + 1);
        updateDrafts({});
        setReplacementDetails({});
        updateDeviceDraft(emptyDeviceEdit);
        updateOrder(null);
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
    [finishOperation, loadPatch, updateDeviceDraft, updateDrafts, updateOrder]
  );

  const requestOpen = useCallback(
    (source: Source) => {
      if (operationInProgress.current || closing.current) {
        return;
      }
      if (
        currentOrder.current ||
        Object.keys(currentDrafts.current).length > 0 ||
        hasDeviceEdits(currentDeviceDraft.current)
      ) {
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
    <Section extends PatchEditSection>(
      section: Section,
      value: NonNullable<PatchEdit[Section]>
    ) => {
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
  const editMemoryControl = useCallback(
    (key: string, value: number) => {
      if (memory === null || !original?.controls) {
        return;
      }
      const controls = currentDrafts.current[memory]?.controls ?? original.controls;
      edit('controls', { ...controls, [key]: value });
    },
    [edit, memory, original]
  );

  const editMIDIMap = useCallback(
    (program: number, original: number, value: number) => {
      if (disabled || operationInProgress.current || closing.current) {
        return;
      }
      const midiMap = { ...currentDeviceDraft.current.midiMap };
      const key = `${program}` as const;
      if (value === original) {
        delete midiMap[key];
      } else {
        midiMap[key] = value;
      }
      setSaved(false);
      updateDeviceDraft({ ...currentDeviceDraft.current, midiMap });
    },
    [disabled, updateDeviceDraft]
  );

  const editDeviceField = useCallback(
    (key: string, original: number, value: number) => {
      if (disabled || operationInProgress.current || closing.current) {
        return;
      }
      const values = { ...currentDeviceDraft.current.values };
      if (value === original) {
        delete values[key];
      } else {
        values[key] = value;
      }
      setSaved(false);
      updateDeviceDraft({ ...currentDeviceDraft.current, values });
    },
    [disabled, updateDeviceDraft]
  );

  function editDeviceEQ(value: EQSettings) {
    if (disabled || operationInProgress.current || closing.current) {
      return;
    }
    setSaved(false);
    const eq = JSON.stringify(value) === JSON.stringify(bank?.deviceSettings.eq) ? null : value;
    updateDeviceDraft({ ...currentDeviceDraft.current, eq });
  }

  const isPatchDirty = (patch: ListedPatch) =>
    Boolean(drafts[patch.memory]) || patch.memory !== patch.slot;

  const canCopyWithUserIRs = useCallback(
    (memory: number) =>
      Service.CopyWithUserIRsAvailable(currentDrafts.current[memory] ?? patchEdit(memory)),
    []
  );

  const preparePatch = async (action: PatchAction, patch: ListedPatch) => {
    const copy = action === 'copy' || action === 'copy-with-user-irs';
    if (!bank || operationInProgress.current || closing.current || (bank.readOnly && !copy)) {
      return null;
    }
    operationInProgress.current = true;
    setError('');
    setPatchNotice('');
    try {
      if (action === 'paste') {
        const pending = Object.values(currentDrafts.current).filter((edit): edit is PatchEdit =>
          Boolean(edit?.replacement && edit.memory !== patch.memory)
        );
        return await Service.ReadSharedPatch(await Clipboard.Text(), pending);
      }
      if (action === 'delete') {
        return await Service.FactoryPatch(patch.slot);
      }
      const edit = currentDrafts.current[patch.memory] ?? patchEdit(patch.memory);
      if (action === 'duplicate') {
        return await Service.DuplicatePatch(edit);
      }
      const shared =
        action === 'copy-with-user-irs'
          ? await Service.SharePatchWithUserIRs(edit)
          : await Service.SharePatch(edit);
      if (copy && shared) {
        await Clipboard.SetText(shared.text);
        const name = shared.view?.name || 'Unnamed patch';
        const slot = String(patch.slot).padStart(3, '0');
        const included = action === 'copy-with-user-irs' ? ' with its user IRs' : '';
        setPatchNotice(`Copied memory ${slot} ${name}${included} to the clipboard.`);
      }
      return shared;
    } catch (cause) {
      setError(errorMessage(cause));
      return null;
    } finally {
      finishOperation();
    }
  };

  const runPatchFile = async <Result>(action: () => Promise<Result>) => {
    operationInProgress.current = true;
    setOperation('patch-file');
    setError('');
    setPatchNotice('');
    try {
      return await action();
    } finally {
      finishOperation();
    }
  };

  const exportPatchSet = (memories: number[], includeUserIRs: boolean) => {
    if (!bank || operationInProgress.current || closing.current) {
      return Promise.resolve(false);
    }
    return runPatchFile(async () => {
      const drafts = currentDrafts.current;
      const edits = memories.map((number) => drafts[number] ?? patchEdit(number));
      const pending = includeUserIRs ? pendingReplacements(drafts) : [];
      const name = await Service.ExportPatchSet(edits, pending, includeUserIRs);
      if (name) {
        setPatchNotice(
          `Exported ${memories.length} ${memories.length === 1 ? 'patch' : 'patches'} to ${name}.`
        );
      }
      return Boolean(name);
    });
  };

  const openPatchSet = async () => {
    if (!bank || bank.readOnly || operationInProgress.current || closing.current) {
      return null;
    }
    try {
      return await runPatchFile(() => Service.OpenPatchSet());
    } catch (cause) {
      setError(errorMessage(cause));
      return null;
    }
  };

  const importPatchSet = (memories: number[]) => {
    if (!bank || bank.readOnly || operationInProgress.current || closing.current) {
      return Promise.resolve(false);
    }
    return runPatchFile(async () => {
      const drafts = currentDrafts.current;
      const destinations = new Set(memories);
      const pending = Object.values(drafts).filter((edit): edit is PatchEdit =>
        Boolean(edit && !destinations.has(edit.memory))
      );
      const shared = await Service.PreparePatchSet(pending);
      if (!shared || shared.length !== memories.length) {
        throw new Error('The patch set no longer matches the selected destination memories.');
      }
      const nextDrafts = { ...drafts };
      const imported: typeof replacementDetails = {};
      for (const [index, number] of memories.entries()) {
        const patch = shared[index];
        if (!patch?.view) {
          throw new Error('The patch set contains a patch that could not be read.');
        }
        nextDrafts[number] = { ...patchEdit(number), replacement: patch.text };
        imported[number] = { view: patch.view, irs: patch.irs ?? [] };
      }
      updateDrafts(nextDrafts);
      setReplacementDetails((current) => ({ ...current, ...imported }));
      setSaved(false);
      setPatchNotice(
        `Staged ${memories.length} ${memories.length === 1 ? 'patch' : 'patches'}. Choose Save to File to keep the changes.`
      );
      return true;
    });
  };

  const replacePatch = (memory: number, shared: SharedPatch) => {
    const { view } = shared;
    if (!view || disabled || operationInProgress.current || closing.current) {
      return;
    }
    updateDrafts({
      ...currentDrafts.current,
      [memory]: { ...patchEdit(memory), replacement: shared.text },
    });
    setReplacementDetails((current) => ({ ...current, [memory]: { view, irs: shared.irs ?? [] } }));
    setError('');
    setSaved(false);
  };

  const save = useCallback(async () => {
    const edits = Object.values(currentDrafts.current).filter((entry): entry is PatchEdit =>
      Boolean(entry)
    );
    const reordered = currentOrder.current;
    const device = currentDeviceDraft.current;
    if (
      disabled ||
      (!reordered && edits.length === 0 && !hasDeviceEdits(device)) ||
      operationInProgress.current ||
      closing.current
    ) {
      return;
    }
    operationInProgress.current = true;
    setOperation('save');
    setError('');
    setPatchNotice('');
    try {
      const result = await Service.Save(edits, reordered ?? [], device);
      setRecoveryPath(result.recoveryPath);
      if (result.failure) {
        setError(result.failure);
        return;
      }
      setBank(
        (current) =>
          current && {
            ...current,
            patches: result.patches,
            deviceSettings: result.deviceSettings,
            cabOptions: result.cabOptions,
          }
      );
      if ((reordered || Object.keys(replacementDetails).length > 0) && memory !== null) {
        generation.current++;
        loadingPatches.current = new Set();
        const slot = reordered ? reordered.indexOf(memory) + 1 : memory;
        setDetails({});
        setMemory(slot);
        void loadPatch(slot);
      } else {
        setDetails((current) => commitPatchEdits(current, edits));
      }
      updateDrafts({});
      setReplacementDetails({});
      updateDeviceDraft(emptyDeviceEdit);
      updateOrder(null);
      setSaved(true);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      finishOperation();
    }
  }, [
    disabled,
    finishOperation,
    loadPatch,
    memory,
    replacementDetails,
    updateDeviceDraft,
    updateDrafts,
    updateOrder,
  ]);

  const importedIRs = memory !== null ? replacementDetails[memory]?.irs : undefined;
  const cabOptions = importedIRs?.length
    ? [
        ...(bank?.cabOptions ?? []),
        ...importedIRs.filter(
          (ir) => !bank?.cabOptions?.some((option) => option.value === ir.value)
        ),
      ]
    : (bank?.cabOptions ?? null);

  return {
    bank,
    patchEditor: {
      backupPath: bank?.path,
      nameLimits: bank?.patchNames,
      options: bank && {
        ampModels: bank.ampModels,
        gainModes: bank.gainModes,
        gainMax: bank.gainMax,
        ampLevelMax: bank.ampLevelMax,
        cabOptions,
        cabLevelMax: bank.cabLevelMax,
        signal: bank.signal,
      },
      patches,
      selected,
      loadingPatch: !detail,
      patchError: detail && 'error' in detail ? detail.error : null,
      view,
      dirty: selected ? isPatchDirty(selected) : false,
      draft,
      pending: operation !== null,
      opening: operation === 'file',
      disabled,
      isPatchDirty,
      selectPatch,
      movePatch,
      retryPatch,
      canCopyWithUserIRs,
      preparePatch,
      replacePatch,
      exportPatchSet,
      openPatchSet,
      importPatchSet,
      edit,
    },
    deviceDraft,
    backupRevision,
    deviceDirty,
    editDeviceField,
    editDeviceEQ,
    editMemoryControl,
    editMIDIMap,
    dirty,
    disabled,
    operation,
    error,
    saved,
    patchNotice,
    recoveryPath,
    confirmation,
    openFile,
    openRecovery,
    cancelConfirmation,
    confirmDiscard,
    save,
  };
}
