import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clipboard, Events } from '@wailsio/runtime';
import {
  BankfileCloseRequested,
  BankfileDeviceLoadProgress,
  BankfileDeviceRestoreStarted,
} from '../../bindings/events';
import {
  Service,
  type CabOption,
  type DeviceSettingsEdit,
  type EQSettings,
  type PatchEdit,
  type PatchView,
  type SharedPatch,
  type Summary,
  type WAVFile,
} from '../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import {
  applyPatchDraft,
  commitPatchEdits,
  patchEdit,
  type ListedPatch,
  type PatchAction,
  type PatchDetails,
  type PatchDetailsByMemory,
  type PatchDrafts,
  type PatchEditSection,
  updatePatchDraft,
} from '../features/bank-file/patchEdits';

type Source = 'file' | 'recovery' | 'connect' | 'disconnect' | 'import';
type Confirmation = Source | 'close';
type Operation = Source | 'save' | 'export' | 'wav' | 'choose-wav' | 'prepare-patch' | 'patch-file';
type WAVDestination = { slot: number; channel: number };
const openSource = {
  file: Service.Open,
  recovery: Service.OpenRecovery,
  connect: Service.ConnectDevice,
  import: Service.ImportDeviceBackup,
};

const emptyDeviceEdit: DeviceSettingsEdit = { values: {}, eq: null, midiMap: {} };
const emptyPatches: NonNullable<Summary['patches']> = [];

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

export function useWorkspaceSession() {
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
  const [deviceLoadPercent, setDeviceLoadPercent] = useState<number | null>(null);
  const [restoreStartedAt, setRestoreStartedAt] = useState<number | null>(null);
  const [closePending, setClosePending] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [closeError, setCloseError] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [exportPath, setExportPath] = useState('');
  const [wavFile, setWAVFile] = useState<WAVFile | null>(null);
  const [patchNotice, setPatchNotice] = useState('');
  const [liveNotice, setLiveNotice] = useState('');
  const [recoveryPath, setRecoveryPath] = useState('');
  const generation = useRef(0);
  const loadingPatches = useRef(new Set<number>());
  const currentDrafts = useRef<PatchDrafts>({});
  const currentDeviceDraft = useRef(emptyDeviceEdit);
  const currentOrder = useRef<number[] | null>(null);
  const pendingPreviews = useRef(new Map<number, PatchEdit>());
  const previewInProgress = useRef<Promise<void> | null>(null);
  const operationInProgress = useRef(false);
  const closeAfterOperation = useRef(false);
  const closing = useRef(false);
  const closeTrigger = useRef<HTMLElement | null>(null);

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

  const queuePreview = useCallback((edit: PatchEdit) => {
    pendingPreviews.current.set(edit.memory, edit);
    if (previewInProgress.current) {
      return;
    }
    const preview = async () => {
      let next = pendingPreviews.current.values().next().value;
      while (next) {
        pendingPreviews.current.delete(next.memory);
        try {
          const message = await Service.PreviewPatch(next);
          if (!pendingPreviews.current.has(next.memory)) {
            const slot = String(next.memory).padStart(3, '0');
            setLiveNotice(
              message ||
                (currentDrafts.current[next.memory]
                  ? `Live preview on memory ${slot} · unwritten`
                  : '')
            );
          }
        } catch (cause) {
          if (!pendingPreviews.current.has(next.memory)) {
            setLiveNotice(`Live preview failed. ${errorMessage(cause)}`);
          }
        }
        next = pendingPreviews.current.values().next().value;
      }
      previewInProgress.current = null;
    };
    previewInProgress.current = preview();
  }, []);

  const closeApp = useCallback((skipPreviewCleanup = false) => {
    if (closing.current) {
      return;
    }
    closing.current = true;
    setConfirmation(null);
    setCloseError('');
    pendingPreviews.current.clear();
    void (async () => {
      await previewInProgress.current;
      await Service.ConfirmClose(skipPreviewCleanup);
    })().catch((cause: unknown) => {
      closing.current = false;
      setCloseError(errorMessage(cause));
    });
  }, []);

  const closeWithoutPreviewCleanup = useCallback(() => closeApp(true), [closeApp]);
  const dismissCloseError = useCallback(() => {
    setCloseError('');
    const trigger = closeTrigger.current;
    closeTrigger.current = null;
    return trigger;
  }, []);

  const requestClose = useCallback(() => {
    if (closeError || closing.current) {
      return;
    }
    const field = document.activeElement;
    if (
      field instanceof HTMLElement &&
      field !== document.body &&
      !field.closest('[role="dialog"]')
    ) {
      closeTrigger.current = field;
    }
    if (field instanceof HTMLInputElement && field.hasAttribute('data-commit-on-blur')) {
      field.blur();
    }
    if (operationInProgress.current) {
      closeAfterOperation.current = true;
      setClosePending(true);
    } else if (
      currentOrder.current ||
      Object.keys(currentDrafts.current).length > 0 ||
      hasDeviceEdits(currentDeviceDraft.current)
    ) {
      setConfirmation('close');
    } else {
      closeApp();
    }
  }, [closeApp, closeError]);

  useEffect(() => Events.On(BankfileCloseRequested, requestClose), [requestClose]);

  const finishOperation = useCallback(
    (allowQueuedClose = true) => {
      operationInProgress.current = false;
      setOperation(null);
      const shouldClose = closeAfterOperation.current && allowQueuedClose;
      closeAfterOperation.current = false;
      setClosePending(false);
      if (shouldClose) {
        requestClose();
      }
    },
    [requestClose]
  );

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
    async (target: Source | WAVDestination) => {
      if (operationInProgress.current || closing.current) {
        return;
      }
      operationInProgress.current = true;
      setConfirmation(null);
      const source = typeof target === 'string' ? target : 'wav';
      setOperation(source);
      setError('');
      setPatchNotice('');
      setDeviceLoadPercent(null);
      setRestoreStartedAt(null);
      const stopLoadProgress =
        source === 'connect' || source === 'import'
          ? Events.On(BankfileDeviceLoadProgress, ({ data }) => {
              if (data.Total > 0) {
                const percent = Math.floor((data.Loaded * 100) / data.Total);
                setDeviceLoadPercent((current) => Math.max(current ?? 0, percent));
              }
            })
          : undefined;
      const stopRestoreStarted =
        source === 'import'
          ? Events.On(BankfileDeviceRestoreStarted, () => setRestoreStartedAt(performance.now()))
          : undefined;
      let allowQueuedClose = true;
      try {
        await previewInProgress.current;
        setLiveNotice('');
        let opened: Summary | null = null;
        if (target === 'disconnect') {
          setPatchNotice(await Service.DisconnectDevice());
        } else {
          opened =
            typeof target !== 'string'
              ? await Service.ImportDeviceWAV(target.slot, target.channel)
              : await openSource[target]();
          if (!opened) {
            return;
          }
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
        setExportPath('');
        setRecoveryPath('');
        if (source === 'import') {
          setPatchNotice('Backup restored to IR-200.');
        } else if (source === 'wav') {
          setPatchNotice('Impulse response imported to IR-200.');
        }
        const first = opened?.selectedMemory || opened?.patches?.[0]?.memory || null;
        setMemory(first);
        if (first !== null) {
          void loadPatch(first);
        }
      } catch (cause) {
        setError(errorMessage(cause));
        allowQueuedClose = source !== 'import';
      } finally {
        stopLoadProgress?.();
        stopRestoreStarted?.();
        finishOperation(allowQueuedClose);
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
        source === 'import' ||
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
  const connectDevice = useCallback(() => requestOpen('connect'), [requestOpen]);
  const disconnectDevice = useCallback(() => requestOpen('disconnect'), [requestOpen]);
  const importDeviceBackup = useCallback(() => requestOpen('import'), [requestOpen]);
  const chooseDeviceWAV = useCallback(async () => {
    if (operationInProgress.current || closing.current) {
      return;
    }
    operationInProgress.current = true;
    setOperation('choose-wav');
    setError('');
    try {
      setWAVFile(await Service.ChooseDeviceWAV());
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      finishOperation();
    }
  }, [finishOperation]);
  const closeWAV = useCallback(() => setWAVFile(null), []);
  const importDeviceWAV = useCallback(
    (slot: number, channel: number) => {
      closeWAV();
      void open({ slot, channel });
    },
    [closeWAV, open]
  );
  const exportDeviceBackup = useCallback(async () => {
    if (operationInProgress.current || closing.current) {
      return;
    }
    operationInProgress.current = true;
    setOperation('export');
    setError('');
    setExportPath('');
    try {
      setExportPath(await Service.ExportDeviceBackup());
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      finishOperation();
    }
  }, [finishOperation]);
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
      const next = updatePatchDraft(currentDrafts.current, memory, original, section, value);
      updateDrafts(next);
      if (bank?.connected) {
        queuePreview(next[memory] ?? patchEdit(memory));
      }
    },
    [bank?.connected, memory, original, disabled, queuePreview, updateDrafts]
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
    setOperation('prepare-patch');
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
      if (bank.connected) {
        for (const number of memories) {
          queuePreview(nextDrafts[number] ?? patchEdit(number));
        }
      }
      setReplacementDetails((current) => ({ ...current, ...imported }));
      setSaved(false);
      const saveLabel = bank.connected ? 'Write to IR-200' : 'Save to File';
      setPatchNotice(
        `Staged ${memories.length} ${memories.length === 1 ? 'patch' : 'patches'}. Choose ${saveLabel} to keep the changes.`
      );
      return true;
    });
  };

  const replacePatch = (memory: number, shared: SharedPatch) => {
    const { view } = shared;
    if (!view || disabled || operationInProgress.current || closing.current) {
      return;
    }
    const replacement = { ...patchEdit(memory), replacement: shared.text };
    updateDrafts({
      ...currentDrafts.current,
      [memory]: replacement,
    });
    if (bank?.connected) {
      queuePreview(replacement);
    }
    setReplacementDetails((current) => ({ ...current, [memory]: { view, irs: shared.irs ?? [] } }));
    setError('');
    setSaved(false);
  };

  const revealBackup = useCallback(() => {
    setError('');
    void Service.RevealBackup().catch((cause: unknown) => setError(errorMessage(cause)));
  }, []);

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
    setExportPath('');
    setPatchNotice('');
    try {
      await previewInProgress.current;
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
            userIRSlots: result.userIRSlots,
          }
      );
      if (
        (bank?.connected || reordered || Object.keys(replacementDetails).length > 0) &&
        memory !== null
      ) {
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
      setLiveNotice('');
      setPatchNotice(result.warning);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      finishOperation();
    }
  }, [
    bank?.connected,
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
    revealBackup,
    patchEditor: {
      connected: Boolean(bank?.connected),
      readOnly: Boolean(bank?.readOnly),
      backupPath: bank?.connected ? `usb-${backupRevision}` : bank?.path,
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
    deviceLoadPercent,
    restoreStartedAt,
    closePending,
    error,
    saved,
    patchNotice,
    liveNotice,
    recoveryPath,
    confirmation,
    closeError,
    closeWithoutPreviewCleanup,
    dismissCloseError,
    openFile,
    openRecovery,
    connectDevice,
    disconnectDevice,
    importDeviceBackup,
    chooseDeviceWAV,
    importDeviceWAV,
    closeWAV,
    wavFile,
    exportDeviceBackup,
    exportPath,
    cancelConfirmation,
    confirmDiscard,
    save,
  };
}
