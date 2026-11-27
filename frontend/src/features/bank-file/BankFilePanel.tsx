import { FolderOpenIcon } from '@phosphor-icons/react/dist/csr/FolderOpen';
import { SpeakerHifiIcon } from '@phosphor-icons/react/dist/csr/SpeakerHifi';
import { WaveformIcon } from '@phosphor-icons/react/dist/csr/Waveform';
import { Alert, Button, Loader, Tabs } from '@mantine/core';
import { AmpEditor } from './amp/AmpEditor';
import { CabEditor } from './cabinet/CabEditor';
import { memoryLabel, patchName, PatchList } from './patch-list/PatchList';
import type { useBankFileSession } from './useBankFileSession';
import styles from './bankFilePanel.module.css';

const tabClasses = { tab: styles.editorTab };
const openIcon = <FolderOpenIcon size={17} aria-hidden />;
const ampIcon = <WaveformIcon size={15} aria-hidden />;
const cabIcon = <SpeakerHifiIcon size={15} aria-hidden />;

type Props = {
  session: ReturnType<typeof useBankFileSession>;
};

export function BankFilePanel({ session }: Props) {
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
    disabled,
    operation,
    selectPatch,
    retryPatch,
    openFile,
    editAmp,
    editCab,
  } = session;

  return (
    <div className={styles.workspaceBody}>
      <PatchList
        key={bank?.path}
        patches={patches}
        selected={memory}
        edits={drafts}
        onSelect={selectPatch}
        disabled={Boolean(operation)}
      />
      <section className={styles.workspaceEditor} aria-label="Patch editor">
        {bank && selected ? (
          <>
            <div className={styles.patchHeading}>
              <h2>
                <span className={styles.memoryNumber}>{memoryLabel(selected.memory)}</span>{' '}
                {patchName(selected)}
              </h2>
              {draft ? <span className={styles.unsavedStatus}>Unsaved changes</span> : null}
            </div>
            <Tabs defaultValue="amp" className={styles.editorTabs} classNames={tabClasses}>
              <div className={styles.editorScroll}>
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
              <div className={styles.editorDock}>
                <Tabs.List aria-label="Patch sections">
                  <Tabs.Tab
                    value="amp"
                    aria-label={draft?.amp ? 'Amp, unsaved changes' : 'Amp'}
                    leftSection={ampIcon}
                  >
                    Amp{' '}
                    {draft?.amp ? (
                      <span className={styles.dirtyMark} aria-hidden>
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
                      <span className={styles.dirtyMark} aria-hidden>
                        *
                      </span>
                    ) : null}
                  </Tabs.Tab>
                </Tabs.List>
              </div>
            </Tabs>
          </>
        ) : (
          <div className={styles.emptyEditor}>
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
      </section>
    </div>
  );
}
