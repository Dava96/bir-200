import { ClockCounterClockwiseIcon } from '@phosphor-icons/react/dist/csr/ClockCounterClockwise';
import { FloppyDiskIcon } from '@phosphor-icons/react/dist/csr/FloppyDisk';
import { FolderOpenIcon } from '@phosphor-icons/react/dist/csr/FolderOpen';
import { SpeakerHifiIcon } from '@phosphor-icons/react/dist/csr/SpeakerHifi';
import { WaveformIcon } from '@phosphor-icons/react/dist/csr/Waveform';
import { Alert, Button, Loader, Modal, Popover, Tabs } from '@mantine/core';
import { DisplaySettings } from '../display/DisplaySettings';
import { AmpEditor } from './AmpEditor';
import { CabEditor } from './CabEditor';
import { memoryLabel, patchName, PatchList } from './PatchList';
import { useBankFileSession } from './useBankFileSession';
import './editor.css';

const tabClasses = { tab: 'editor-tab' };
const confirmationTransition = { exitDuration: 0 };
const openIcon = <FolderOpenIcon size={17} aria-hidden />;
const saveIcon = <FloppyDiskIcon size={17} aria-hidden />;
const ampIcon = <WaveformIcon size={15} aria-hidden />;
const cabIcon = <SpeakerHifiIcon size={15} aria-hidden />;
const recoveryIcon = <ClockCounterClockwiseIcon size={15} aria-hidden />;

export function BankFilePanel() {
  const {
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
  } = useBankFileSession();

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
                      <Button
                        variant="subtle"
                        size="xs"
                        disabled={Boolean(operation)}
                        onClick={retryPatch}
                      >
                        Retry patch
                      </Button>
                    </Alert>
                  ) : null}
                  {!detail ? <Loader size="sm" aria-label="Loading patch" /> : null}
                  <Tabs.Panel value="amp">
                    {amp ? (
                      <AmpEditor
                        amp={amp}
                        ampModels={bank.ampModels}
                        gainModeOptions={bank.gainModes}
                        gainMax={bank.gainMax}
                        levelMax={bank.ampLevelMax}
                        disabled={disabled}
                        onChange={editAmp}
                      />
                    ) : null}
                    {original?.ampError ? (
                      <Alert color="red" role="alert">
                        {original.ampError}
                      </Alert>
                    ) : null}
                  </Tabs.Panel>
                  <Tabs.Panel value="cab">
                    {cab ? (
                      <CabEditor
                        cab={cab}
                        options={bank.cabOptions}
                        levelMax={bank.cabLevelMax}
                        disabled={disabled}
                        onChange={editCab}
                      />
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
        opened={confirmation !== null}
        onClose={cancelConfirmation}
        title="Discard unsaved changes?"
        transitionProps={confirmationTransition}
        centered
      >
        <p>
          {confirmation === 'close' ? 'Closing BIR-200' : 'Opening another backup'} will discard the
          edits to {bank?.name}.
        </p>
        <div className="confirm-actions">
          <Button variant="default" data-autofocus onClick={cancelConfirmation}>
            Keep editing
          </Button>
          <Button onClick={confirmDiscard}>
            {confirmation === 'close' ? 'Discard and close' : 'Discard changes'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
