import { useCallback, useEffect, useRef, useState } from 'react';
import { ClockCounterClockwiseIcon } from '@phosphor-icons/react/dist/csr/ClockCounterClockwise';
import { FloppyDiskIcon } from '@phosphor-icons/react/dist/csr/FloppyDisk';
import { FolderOpenIcon } from '@phosphor-icons/react/dist/csr/FolderOpen';
import { SpeakerHifiIcon } from '@phosphor-icons/react/dist/csr/SpeakerHifi';
import { WaveformIcon } from '@phosphor-icons/react/dist/csr/Waveform';
import { Alert, Button, Loader, Modal, Popover, Tabs } from '@mantine/core';
import {
  Service,
  type PatchEdit,
  type PatchView,
  type Summary,
} from '../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import { DisplaySettings } from '../display/DisplaySettings';
import { AmpEditor } from './AmpEditor';
import { CabEditor } from './CabEditor';
import { memoryLabel, patchName, PatchList } from './PatchList';
import './editor.css';

type Source = 'file' | 'recovery';
type Operation = Source | 'save';
type Drafts = Partial<Record<number, PatchEdit>>;
type PatchDetails = { view: PatchView } | { error: string };

const emptyPatches: NonNullable<Summary['patches']> = [];
const tabClasses = { tab: 'editor-tab' };
const openIcon = <FolderOpenIcon size={17} aria-hidden />;
const saveIcon = <FloppyDiskIcon size={17} aria-hidden />;
const ampIcon = <WaveformIcon size={15} aria-hidden />;
const cabIcon = <SpeakerHifiIcon size={15} aria-hidden />;
const recoveryIcon = <ClockCounterClockwiseIcon size={15} aria-hidden />;

function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : String(cause);
}

export function BankFilePanel() {
  const [bank, setBank] = useState<Summary | null>(null);
  const [memory, setMemory] = useState<number | null>(null);
  const [details, setDetails] = useState<Partial<Record<number, PatchDetails>>>({});
  const [drafts, setDrafts] = useState<Drafts>({});
  const [operation, setOperation] = useState<Operation | null>(null);
  const [confirmOpen, setConfirmOpen] = useState<Source | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [recoveryPath, setRecoveryPath] = useState('');
  const generation = useRef(0);

  const patches = bank?.patches ?? emptyPatches;
  const selected = patches.find((patch) => patch.memory === memory);
  const detail = memory !== null ? details[memory] : undefined;
  const original = detail && 'view' in detail ? detail.view : null;
  const draft = memory !== null ? drafts[memory] : undefined;
  const amp = draft?.amp ?? original?.amp;
  const cab = draft?.cab ?? original?.cab;
  const dirty = Object.keys(drafts).length > 0;
  const disabled = Boolean(operation || bank?.readOnly);

  useEffect(() => {
    if (bank) {
      void Service.SetDirty(dirty).catch(() => {});
    }
  }, [bank, dirty]);

  const loadPatch = useCallback(async (number: number) => {
    const openedGeneration = generation.current;
    let result: PatchDetails;
    try {
      const view = await Service.Patch(number);
      result = view ? { view } : { error: 'The patch could not be read.' };
    } catch (cause) {
      result = { error: errorMessage(cause) };
    }
    if (generation.current === openedGeneration) {
      setDetails((current) => (current[number] ? current : { ...current, [number]: result }));
    }
  }, []);

  const selectPatch = useCallback(
    (number: number) => {
      setMemory(number);
      if (!details[number]) {
        void loadPatch(number);
      }
    },
    [details, loadPatch]
  );

  const open = useCallback(
    async (source: Source) => {
      setConfirmOpen(null);
      setOperation(source);
      setError('');
      try {
        const opened = source === 'file' ? await Service.Open() : await Service.OpenRecovery();
        if (!opened) {
          return;
        }
        generation.current++;
        setBank(opened);
        setDrafts({});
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
        setOperation(null);
      }
    },
    [loadPatch]
  );

  const requestOpen = useCallback(
    (source: Source) => {
      if (dirty) {
        setConfirmOpen(source);
      } else {
        void open(source);
      }
    },
    [dirty, open]
  );
  const openFile = useCallback(() => requestOpen('file'), [requestOpen]);
  const openRecovery = useCallback(() => requestOpen('recovery'), [requestOpen]);
  const cancelOpen = useCallback(() => setConfirmOpen(null), []);
  const discardAndOpen = useCallback(() => {
    if (confirmOpen) {
      void open(confirmOpen);
    }
  }, [confirmOpen, open]);

  const edit = useCallback(
    (section: 'amp' | 'cab', value: PatchView['amp'] | PatchView['cab']) => {
      if (memory === null || original === null || disabled) {
        return;
      }
      setSaved(false);
      setDrafts((current) => {
        const changed = JSON.stringify(value) !== JSON.stringify(original[section]);
        const existing = current[memory] ?? { memory, amp: null, cab: null };
        const entry = { ...existing, [section]: changed ? value : null } as PatchEdit;
        const next = { ...current };
        if (entry.amp || entry.cab) {
          next[memory] = entry;
        } else {
          delete next[memory];
        }
        return next;
      });
    },
    [memory, original, disabled]
  );
  const editAmp = useCallback((value: NonNullable<PatchView['amp']>) => edit('amp', value), [edit]);
  const editCab = useCallback((value: NonNullable<PatchView['cab']>) => edit('cab', value), [edit]);

  const save = useCallback(async () => {
    const edits = Object.values(drafts).filter((entry): entry is PatchEdit => Boolean(entry));
    if (disabled || edits.length === 0) {
      return;
    }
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
      setDrafts({});
      setSaved(true);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setOperation(null);
    }
  }, [drafts, disabled]);

  return (
    <div className="bank-workspace">
      <header className="workspace-toolbar">
        <div className="workspace-brand">
          <span className="brand-mark" aria-hidden>
            <WaveformIcon size={23} weight="bold" />
          </span>
          <h1>BIR-200</h1>
        </div>
        {bank ? (
          <span className="opened-file" title={bank.path}>
            {bank.name}
          </span>
        ) : null}
        <div className="toolbar-actions">
          <Button
            variant="default"
            loading={operation === 'file'}
            disabled={Boolean(operation)}
            onClick={openFile}
            leftSection={openIcon}
          >
            Open backup
          </Button>
          <Button
            loading={operation === 'save'}
            disabled={!dirty || disabled}
            onClick={save}
            title={bank && !bank.readOnly ? `Save edits to ${bank.path}` : undefined}
            leftSection={saveIcon}
          >
            Save to File
          </Button>
          <DisplaySettings />
        </div>
      </header>
      <div className="workspace-body">
        <PatchList
          key={bank?.path}
          patches={patches}
          selected={memory}
          edits={drafts}
          onSelect={selectPatch}
          disabled={Boolean(operation)}
        />
        <main className="workspace-editor">
          {error ? (
            <Alert className="workspace-error" color="red" role="alert">
              {error}
            </Alert>
          ) : null}
          {bank && selected ? (
            <>
              <div className="patch-heading">
                <h2>
                  <span className="memory-number">{memoryLabel(selected.memory)}</span>{' '}
                  {patchName(selected)}
                </h2>
                {draft ? <span className="unsaved-status">Unsaved changes</span> : null}
              </div>
              <Tabs defaultValue="amp" className="editor-tabs" classNames={tabClasses}>
                <div className="editor-scroll">
                  {detail && 'error' in detail ? (
                    <Alert color="red" role="alert">
                      {detail.error}
                    </Alert>
                  ) : null}
                  {!detail ? <Loader size="sm" aria-label="Loading patch" /> : null}
                  <Tabs.Panel value="amp">
                    {amp ? (
                      <AmpEditor amp={amp} bank={bank} disabled={disabled} onChange={editAmp} />
                    ) : null}
                    {original?.ampError ? (
                      <Alert color="red" role="alert">
                        {original.ampError}
                      </Alert>
                    ) : null}
                  </Tabs.Panel>
                  <Tabs.Panel value="cab">
                    {cab ? (
                      <CabEditor cab={cab} bank={bank} disabled={disabled} onChange={editCab} />
                    ) : null}
                    {original?.cabError ? (
                      <Alert color="red" role="alert">
                        {original.cabError}
                      </Alert>
                    ) : null}
                  </Tabs.Panel>
                </div>
                <div className="editor-dock">
                  <Tabs.List aria-label="Patch sections">
                    <Tabs.Tab
                      value="amp"
                      aria-label={draft?.amp ? 'Amp, unsaved changes' : 'Amp'}
                      leftSection={ampIcon}
                    >
                      Amp{' '}
                      {draft?.amp ? (
                        <span className="dirty-mark" aria-hidden>
                          *
                        </span>
                      ) : null}
                    </Tabs.Tab>
                    <Tabs.Tab
                      value="cab"
                      aria-label={draft?.cab ? 'Cab, unsaved changes' : 'Cab'}
                      leftSection={cabIcon}
                    >
                      Cab{' '}
                      {draft?.cab ? (
                        <span className="dirty-mark" aria-hidden>
                          *
                        </span>
                      ) : null}
                    </Tabs.Tab>
                  </Tabs.List>
                  <div className="editor-status">
                    {bank.readOnly || saved ? (
                      <output>{bank.readOnly ? 'Recovery copy · read-only' : 'File saved'}</output>
                    ) : null}
                    {recoveryPath ? (
                      <Popover position="top-end" width={300} trapFocus>
                        <Popover.Target>
                          <Button
                            variant="subtle"
                            size="compact-sm"
                            disabled={Boolean(operation)}
                            leftSection={recoveryIcon}
                          >
                            Recovery copy
                          </Button>
                        </Popover.Target>
                        <Popover.Dropdown>
                          <strong>Original backup</strong>
                          <p className="recovery-location">{recoveryPath}</p>
                          <Button variant="default" size="xs" onClick={openRecovery}>
                            Open recovery copy
                          </Button>
                        </Popover.Dropdown>
                      </Popover>
                    ) : null}
                  </div>
                </div>
              </Tabs>
            </>
          ) : (
            <div className="empty-editor">
              <h2>{bank ? 'No patches in this backup' : 'Open an IR-200 backup'}</h2>
              {bank ? null : (
                <>
                  <p>Browse and edit the patches stored in an .alb file.</p>
                  <Button loading={operation === 'file'} onClick={openFile} leftSection={openIcon}>
                    Open .alb backup
                  </Button>
                </>
              )}
            </div>
          )}
        </main>
      </div>
      <Modal
        opened={confirmOpen !== null}
        onClose={cancelOpen}
        title="Discard unsaved changes?"
        centered
      >
        <p>Opening another backup will discard the edits to {bank?.name}.</p>
        <div className="confirm-actions">
          <Button variant="default" data-autofocus onClick={cancelOpen}>
            Keep editing
          </Button>
          <Button onClick={discardAndOpen}>Discard changes</Button>
        </div>
      </Modal>
    </div>
  );
}
