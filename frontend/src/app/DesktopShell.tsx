import { Activity, useEffect, useRef, useState } from 'react';
import { ClockCounterClockwiseIcon } from '@phosphor-icons/react/dist/csr/ClockCounterClockwise';
import { FloppyDiskIcon } from '@phosphor-icons/react/dist/csr/FloppyDisk';
import { FolderOpenIcon } from '@phosphor-icons/react/dist/csr/FolderOpen';
import { ListBulletsIcon } from '@phosphor-icons/react/dist/csr/ListBullets';
import { SlidersHorizontalIcon } from '@phosphor-icons/react/dist/csr/SlidersHorizontal';
import { WaveformIcon } from '@phosphor-icons/react/dist/csr/Waveform';
import { ActionIcon, Alert, AppShell, Button, Modal, Popover, Tooltip } from '@mantine/core';
import { BankFilePanel } from '../features/bank-file/BankFilePanel';
import { useBankFileSession } from '../features/bank-file/useBankFileSession';
import { DeviceSettingsPanel } from '../features/device-settings/DeviceSettingsPanel';
import { DisplaySettings } from '../features/display/DisplaySettings';
import styles from './desktopShell.module.css';

const header = { height: { base: 92, xs: 68 } };
const confirmationTransition = { exitDuration: 0 };
const confirmationCloseButton = { 'aria-label': 'Close discard confirmation' };
const openIcon = <FolderOpenIcon size={17} aria-hidden />;
const saveIcon = <FloppyDiskIcon size={17} aria-hidden />;
const recoveryIcon = <ClockCounterClockwiseIcon size={15} aria-hidden />;
const destinations = [
  { id: 'patches', label: 'Patches', Icon: ListBulletsIcon },
  { id: 'device', label: 'Device Settings', Icon: SlidersHorizontalIcon },
] as const;
const railTooltipEvents = { hover: true, focus: true, touch: false };

export function DesktopShell() {
  const [screen, setScreen] = useState<(typeof destinations)[number]['id']>('patches');
  const openBackupButton = useRef<HTMLButtonElement>(null);
  const restoreOpenBackupFocus = useRef(false);
  const {
    bank,
    backupRevision,
    patchEditor,
    deviceDraft,
    deviceDirty,
    editDeviceField,
    editDeviceEQ,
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

  useEffect(() => {
    if (restoreOpenBackupFocus.current && !confirmation && !operation) {
      restoreOpenBackupFocus.current = false;
      openBackupButton.current?.focus();
    }
  }, [confirmation, operation]);

  function handleDiscard() {
    if (confirmation === 'file') {
      restoreOpenBackupFocus.current = true;
    }
    confirmDiscard();
  }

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
            ref={openBackupButton}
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
        <div className={styles.editorStatus}>
          {bank?.readOnly || saved ? (
            <output>{bank?.readOnly ? 'Recovery copy · read-only' : 'File saved'}</output>
          ) : null}
          <output>{deviceDirty ? 'Unsaved device settings' : ''}</output>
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
        <div className={styles.workspace}>
          <nav aria-label="Workspace" className={styles.navigationRail}>
            {destinations.map(({ id, label, Icon }) => (
              <Tooltip
                key={id}
                label={label}
                position="right"
                events={railTooltipEvents}
                disabled={screen === id}
              >
                <ActionIcon
                  className={styles.navigationButton}
                  size={36}
                  variant={screen === id ? 'light' : 'subtle'}
                  aria-label={label}
                  aria-current={screen === id ? 'page' : undefined}
                  onClick={() => setScreen(id)}
                >
                  <Icon size={21} aria-hidden />
                </ActionIcon>
              </Tooltip>
            ))}
          </nav>
          <Activity mode={screen === 'patches' ? 'visible' : 'hidden'}>
            <BankFilePanel editor={patchEditor} openFile={openFile} />
          </Activity>
          <Activity mode={screen === 'device' ? 'visible' : 'hidden'}>
            <DeviceSettingsPanel
              bank={bank}
              backupRevision={backupRevision}
              draft={deviceDraft}
              disabled={disabled}
              opening={operation === 'file'}
              openFile={openFile}
              onFieldChange={editDeviceField}
              onEQChange={editDeviceEQ}
            />
          </Activity>
        </div>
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
          <Button onClick={handleDiscard}>
            {confirmation === 'close' ? 'Discard and close' : 'Discard changes'}
          </Button>
        </div>
      </Modal>
    </AppShell>
  );
}
