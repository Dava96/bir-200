import { ClockCounterClockwiseIcon } from '@phosphor-icons/react/dist/csr/ClockCounterClockwise';
import { FloppyDiskIcon } from '@phosphor-icons/react/dist/csr/FloppyDisk';
import { FolderOpenIcon } from '@phosphor-icons/react/dist/csr/FolderOpen';
import { WaveformIcon } from '@phosphor-icons/react/dist/csr/Waveform';
import { Alert, AppShell, Button, Modal, Popover } from '@mantine/core';
import { BankFilePanel } from '../features/bank-file/BankFilePanel';
import { useBankFileSession } from '../features/bank-file/useBankFileSession';
import { DisplaySettings } from '../features/display/DisplaySettings';
import styles from './desktopShell.module.css';

const header = { height: { base: 92, xs: 68 } };
const confirmationTransition = { exitDuration: 0 };
const confirmationCloseButton = { 'aria-label': 'Close discard confirmation' };
const openIcon = <FolderOpenIcon size={17} aria-hidden />;
const saveIcon = <FloppyDiskIcon size={17} aria-hidden />;
const recoveryIcon = <ClockCounterClockwiseIcon size={15} aria-hidden />;
export function DesktopShell() {
  const {
    bank,
    patchEditor,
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
  } = useBankFileSession();

  return (
    <AppShell className={styles.shell} header={header}>
      <AppShell.Header className={styles.workspaceToolbar}>
        <div className={styles.workspaceBrand}>
          <span className={styles.brandMark} aria-hidden>
            <WaveformIcon size={23} weight="bold" />
          </span>
          <h1>BIR-200</h1>
        </div>
        {bank ? (
          <span className={styles.openedFile} title={bank.path}>
            {bank.name}
          </span>
        ) : null}
        <div className={styles.toolbarActions}>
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
            disabled={disabled || !bank}
            aria-disabled={!dirty || undefined}
            data-disabled={!dirty || undefined}
            tabIndex={dirty ? undefined : -1}
            onClick={save}
            title={bank && !bank.readOnly ? `Save edits to ${bank.path}` : undefined}
            leftSection={saveIcon}
          >
            Save to File
          </Button>
          <DisplaySettings />
        </div>
      </AppShell.Header>
      <AppShell.Main className={styles.main}>
        {error ? (
          <Alert className={styles.workspaceError} color="red" role="alert">
            {error}
          </Alert>
        ) : null}
        {bank?.readOnly || saved || recoveryPath ? (
          <div className={styles.editorStatus}>
            {bank?.readOnly || saved ? (
              <output>{bank?.readOnly ? 'Recovery copy · read-only' : 'File saved'}</output>
            ) : null}
            {recoveryPath ? (
              <Popover position="bottom-end" width={300} trapFocus>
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
                  <p className={styles.recoveryLocation}>{recoveryPath}</p>
                  <Button variant="default" size="xs" onClick={openRecovery}>
                    Open recovery copy
                  </Button>
                </Popover.Dropdown>
              </Popover>
            ) : null}
          </div>
        ) : null}
        <BankFilePanel editor={patchEditor} openFile={openFile} />
      </AppShell.Main>
      <Modal
        opened={confirmation !== null}
        onClose={cancelConfirmation}
        title="Discard unsaved changes?"
        closeButtonProps={confirmationCloseButton}
        transitionProps={confirmationTransition}
        centered
      >
        <p>
          {confirmation === 'close' ? 'Closing BIR-200' : 'Opening another backup'} will discard the
          edits to {bank?.name}.
        </p>
        <div className={styles.confirmActions}>
          <Button variant="default" data-autofocus onClick={cancelConfirmation}>
            Keep editing
          </Button>
          <Button onClick={confirmDiscard}>
            {confirmation === 'close' ? 'Discard and close' : 'Discard changes'}
          </Button>
        </div>
      </Modal>
    </AppShell>
  );
}
