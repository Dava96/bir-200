import { Activity, type MouseEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ClockCounterClockwiseIcon } from '@phosphor-icons/react/dist/csr/ClockCounterClockwise';
import { FloppyDiskIcon } from '@phosphor-icons/react/dist/csr/FloppyDisk';
import { FolderOpenIcon } from '@phosphor-icons/react/dist/csr/FolderOpen';
import { ListBulletsIcon } from '@phosphor-icons/react/dist/csr/ListBullets';
import { SlidersHorizontalIcon } from '@phosphor-icons/react/dist/csr/SlidersHorizontal';
import { WaveformIcon } from '@phosphor-icons/react/dist/csr/Waveform';
import {
  ActionIcon,
  Alert,
  AppShell,
  Button,
  Menu,
  Modal,
  Popover,
  Progress,
  Tooltip,
  VisuallyHidden,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { BankFilePanel } from '../features/bank-file/BankFilePanel';
import { DeviceWAVDialog } from '../features/bank-file/DeviceWAVDialog';
import { useBankFileSession } from '../features/bank-file/useBankFileSession';
import { DeviceSettingsPanel } from '../features/device-settings/DeviceSettingsPanel';
import { DisplaySettings } from '../features/display/DisplaySettings';
import styles from './desktopShell.module.css';

const header = { height: { base: 92, xs: 68 } };
const confirmationTransition = { duration: 0 };
const confirmationCloseButton = { 'aria-label': 'Close discard confirmation' };
const restoreCloseButton = { 'aria-label': 'Close backup restore' };
const openIcon = <FolderOpenIcon size={17} aria-hidden />;
const saveIcon = <FloppyDiskIcon size={17} aria-hidden />;
const recoveryIcon = <ClockCounterClockwiseIcon size={15} aria-hidden />;
const operationLabel = {
  file: 'Opening backup',
  recovery: 'Opening recovery copy',
  connect: 'Reading the IR-200 over USB…',
  disconnect: 'Disconnecting the IR-200…',
  import: 'Restoring the backup to the IR-200…',
  export: 'Exporting a backup from the IR-200…',
  wav: 'Importing an impulse response to the IR-200…',
  'choose-wav': 'Choosing a WAV impulse response…',
};
const destinations = [
  { id: 'patches', label: 'Patches', Icon: ListBulletsIcon },
  { id: 'device', label: 'Device Settings', Icon: SlidersHorizontalIcon },
] as const;
const railTooltipEvents = { hover: true, focus: true, touch: false };

export function DesktopShell() {
  const [screen, setScreen] = useState<(typeof destinations)[number]['id']>('patches');
  const openBackupButton = useRef<HTMLButtonElement>(null);
  const saveBackupButton = useRef<HTMLButtonElement>(null);
  const deviceButton = useRef<HTMLButtonElement>(null);
  const recoveryButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const [recoveryOpened, { toggle: toggleRecovery, close: closeRecovery }] = useDisclosure(false);
  const {
    bank,
    backupRevision,
    patchEditor,
    deviceDraft,
    deviceDirty,
    editDeviceField,
    editDeviceEQ,
    editMemoryControl,
    editMIDIMap,
    dirty,
    disabled,
    operation,
    connectProgress,
    error,
    saved,
    patchNotice,
    recoveryPath,
    confirmation,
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
  } = useBankFileSession();
  const connected = Boolean(bank?.connected);
  const importing = confirmation === 'import';
  const confirmationAction = {
    file: 'Opening another backup',
    recovery: 'Opening the recovery copy',
    connect: connected ? 'Reloading the IR-200' : 'Connecting to the IR-200',
    disconnect: 'Disconnecting the IR-200',
    close: 'Closing BIR-200',
  };

  useEffect(() => {
    if (!returnFocus.current || confirmation || operation || wavFile) {
      return;
    }
    const trigger = returnFocus.current;
    returnFocus.current = null;
    if (document.activeElement === document.body) {
      const target =
        trigger.isConnected && !trigger.matches(':disabled')
          ? trigger
          : trigger.hasAttribute('data-device-toolbar')
            ? deviceButton.current
            : openBackupButton.current;
      target?.focus();
    }
  }, [confirmation, operation, wavFile]);

  const handleOpenFile = useCallback(() => {
    const trigger = document.activeElement;
    returnFocus.current =
      trigger instanceof HTMLElement && trigger !== document.body
        ? trigger
        : openBackupButton.current;
    openFile();
  }, [openFile]);

  const handleOpenRecovery = useCallback(() => {
    closeRecovery();
    recoveryButton.current?.focus();
    returnFocus.current = recoveryButton.current;
    openRecovery();
  }, [closeRecovery, openRecovery]);

  const handleSave = useCallback(() => {
    returnFocus.current = saveBackupButton.current;
    void save();
  }, [save]);

  const runDeviceAction = useCallback((action: () => void) => {
    returnFocus.current = deviceButton.current;
    action();
  }, []);
  const handleConnect = useCallback(
    () => runDeviceAction(connectDevice),
    [runDeviceAction, connectDevice]
  );
  const handleDisconnect = useCallback(
    () => runDeviceAction(disconnectDevice),
    [runDeviceAction, disconnectDevice]
  );
  const handleExport = useCallback(
    () => runDeviceAction(exportDeviceBackup),
    [runDeviceAction, exportDeviceBackup]
  );
  const handleImport = useCallback(
    () => runDeviceAction(importDeviceBackup),
    [runDeviceAction, importDeviceBackup]
  );
  const handleOpenWAV = useCallback(
    () => runDeviceAction(chooseDeviceWAV),
    [runDeviceAction, chooseDeviceWAV]
  );

  const selectScreen = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    const destination = destinations.find(({ id }) => id === event.currentTarget.value);
    if (destination) {
      setScreen(destination.id);
    }
  }, []);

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
          <span className={styles.openedFile} title={bank.path || bank.name}>
            {bank.name}
          </span>
        ) : null}
        <div className={styles.toolbarActions}>
          <Button
            ref={openBackupButton}
            className={styles.sourceButton}
            variant="default"
            loading={operation === 'file'}
            disabled={Boolean(operation)}
            onClick={handleOpenFile}
            leftSection={openIcon}
          >
            Open backup
          </Button>
          {connected ? (
            <Menu position="bottom-end" width={235}>
              <Menu.Target>
                <Button
                  ref={deviceButton}
                  data-device-toolbar
                  variant="default"
                  disabled={Boolean(operation)}
                >
                  Device
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item onClick={handleExport}>Export backup (.alb)…</Menu.Item>
                <Menu.Item onClick={handleImport}>Restore backup (.alb)…</Menu.Item>
                <Menu.Item onClick={handleOpenWAV}>Import WAV impulse response…</Menu.Item>
                <Menu.Divider />
                <Menu.Item onClick={handleConnect}>Reload from IR-200</Menu.Item>
                <Menu.Item onClick={handleDisconnect}>Disconnect</Menu.Item>
              </Menu.Dropdown>
            </Menu>
          ) : (
            <Button
              ref={deviceButton}
              data-device-toolbar
              variant="default"
              disabled={Boolean(operation)}
              onClick={handleConnect}
            >
              Connect via USB
            </Button>
          )}
          <Button
            ref={saveBackupButton}
            className={styles.sourceButton}
            loading={operation === 'save'}
            disabled={disabled || !bank}
            aria-disabled={!dirty || undefined}
            data-disabled={!dirty || undefined}
            tabIndex={dirty ? undefined : -1}
            onClick={handleSave}
            title={bank && !bank.readOnly && !connected ? `Save edits to ${bank.path}` : undefined}
            leftSection={saveIcon}
          >
            {connected ? 'Write to IR-200' : 'Save to File'}
          </Button>
          <DisplaySettings />
        </div>
      </AppShell.Header>
      <AppShell.Main className={styles.main}>
        <VisuallyHidden component="output">
          {bank && !bank.readOnly
            ? connected
              ? 'Connected to IR-200 via USB'
              : `Opened ${bank.name}`
            : ''}
        </VisuallyHidden>
        {error ? (
          <Alert className={styles.workspaceError} color="red" role="alert">
            {error}
          </Alert>
        ) : null}
        <div className={styles.editorStatus}>
          <output>
            {operation === 'save'
              ? connected
                ? 'Writing to the IR-200…'
                : 'Saving backup'
              : operation
                ? operationLabel[operation]
                : exportPath
                  ? `Exported ${exportPath.split(/[\\/]/).at(-1)}`
                  : bank?.readOnly
                    ? 'Recovery copy · read-only'
                    : saved
                      ? connected
                        ? 'Written to IR-200'
                        : 'File saved'
                      : ''}
          </output>
          {operation === 'connect' ? (
            <div className={styles.deviceLoadProgress}>
              <Progress size="sm" value={connectProgress} aria-label="Reading the IR-200" />
              <span aria-hidden>{connectProgress}%</span>
            </div>
          ) : null}
          <output>{patchNotice}</output>
          <output>
            {deviceDirty
              ? 'Unsaved device settings'
              : dirty && (screen !== 'patches' || !patchEditor.dirty)
                ? connected
                  ? 'Unwritten IR-200 edits'
                  : 'Unsaved backup edits'
                : ''}
          </output>
          {recoveryPath ? (
            <Popover
              position="bottom-end"
              width={300}
              opened={recoveryOpened}
              onDismiss={closeRecovery}
              transitionProps={confirmationTransition}
              returnFocus
              trapFocus
            >
              <Popover.Target>
                <Button
                  ref={recoveryButton}
                  className={styles.recoveryButton}
                  variant="subtle"
                  size="compact-sm"
                  disabled={Boolean(operation)}
                  onClick={toggleRecovery}
                  leftSection={recoveryIcon}
                >
                  Recovery copy
                </Button>
              </Popover.Target>
              <Popover.Dropdown>
                <strong>Original backup</strong>
                <p className={styles.recoveryLocation}>{recoveryPath}</p>
                <Button variant="default" size="xs" data-autofocus onClick={handleOpenRecovery}>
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
                  value={id}
                  onClick={selectScreen}
                >
                  <Icon size={21} aria-hidden />
                </ActionIcon>
              </Tooltip>
            ))}
          </nav>
          <Activity mode={screen === 'patches' ? 'visible' : 'hidden'}>
            <BankFilePanel editor={patchEditor} openFile={handleOpenFile} />
          </Activity>
          <Activity mode={screen === 'device' ? 'visible' : 'hidden'}>
            <DeviceSettingsPanel
              bank={bank}
              backupRevision={backupRevision}
              draft={deviceDraft}
              disabled={disabled}
              opening={operation === 'file'}
              openFile={handleOpenFile}
              patchEditor={patchEditor}
              onMemoryControlChange={editMemoryControl}
              onMIDIMapChange={editMIDIMap}
              onFieldChange={editDeviceField}
              onEQChange={editDeviceEQ}
            />
          </Activity>
        </div>
      </AppShell.Main>
      <Modal
        opened={confirmation !== null}
        onClose={cancelConfirmation}
        title={importing ? 'Restore a backup to the IR-200?' : 'Discard unsaved changes?'}
        closeButtonProps={importing ? restoreCloseButton : confirmationCloseButton}
        transitionProps={confirmationTransition}
        centered
      >
        {importing ? (
          <p>
            The selected backup replaces the pedal’s stored patches, device settings, and user IRs.
            {dirty ? ' Restoring also discards your current edits.' : ''}
          </p>
        ) : confirmation ? (
          <p>
            {confirmationAction[confirmation]} will discard the edits to {bank?.name}.
          </p>
        ) : null}
        <div className={styles.confirmActions}>
          <Button variant="default" data-autofocus onClick={cancelConfirmation}>
            {importing ? 'Cancel' : 'Keep editing'}
          </Button>
          <Button onClick={confirmDiscard}>
            {importing
              ? 'Choose backup…'
              : confirmation === 'close'
                ? 'Discard and close'
                : 'Discard changes'}
          </Button>
        </div>
      </Modal>
      {wavFile && bank?.userIRSlots ? (
        <DeviceWAVDialog
          file={wavFile}
          slots={bank.userIRSlots}
          dirty={dirty}
          onClose={closeWAV}
          onChoose={importDeviceWAV}
        />
      ) : null}
    </AppShell>
  );
}
