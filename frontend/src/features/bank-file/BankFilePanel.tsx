import { FolderOpenIcon } from '@phosphor-icons/react/dist/csr/FolderOpen';
import { SpeakerHifiIcon } from '@phosphor-icons/react/dist/csr/SpeakerHifi';
import { WaveformIcon } from '@phosphor-icons/react/dist/csr/Waveform';
import { Alert, Button, Loader, Tabs } from '@mantine/core';
import type {
  AmpSettings,
  CabSettings,
  PatchRow,
  PatchView,
  Summary,
} from '../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import { AmpEditor } from './amp/AmpEditor';
import { CabEditor } from './cabinet/CabEditor';
import { memoryLabel, patchName, PatchList } from './patch-list/PatchList';
import styles from './bankFilePanel.module.css';

const tabClasses = { tab: styles.editorTab };
const openIcon = <FolderOpenIcon size={17} aria-hidden />;
const ampIcon = <WaveformIcon size={15} aria-hidden />;
const cabIcon = <SpeakerHifiIcon size={15} aria-hidden />;

type Props = {
  editor: {
    backupPath: string | undefined;
    options: Pick<
      Summary,
      'ampModels' | 'gainModes' | 'gainMax' | 'ampLevelMax' | 'cabOptions' | 'cabLevelMax'
    > | null;
    patches: PatchRow[];
    selected: PatchRow | undefined;
    loadingPatch: boolean;
    patchError: string | null;
    view: PatchView | null;
    dirty: boolean;
    ampDirty: boolean;
    cabDirty: boolean;
    pending: boolean;
    opening: boolean;
    disabled: boolean;
    isPatchDirty: (memory: number) => boolean;
    selectPatch: (memory: number) => void;
    retryPatch: () => void;
    editAmp: (value: AmpSettings) => void;
    editCab: (value: CabSettings) => void;
  };
  openFile: () => void;
};

export function BankFilePanel({ editor, openFile }: Props) {
  const {
    backupPath,
    options,
    patches,
    selected,
    loadingPatch,
    patchError,
    view,
    dirty,
    ampDirty,
    cabDirty,
    pending,
    opening,
    disabled,
    isPatchDirty,
    selectPatch,
    retryPatch,
    editAmp,
    editCab,
  } = editor;

  return (
    <div className={styles.workspaceBody}>
      <PatchList
        key={backupPath}
        patches={patches}
        selected={selected?.memory ?? null}
        isPatchDirty={isPatchDirty}
        onSelect={selectPatch}
        disabled={pending}
      />
      <section className={styles.workspaceEditor} aria-label="Patch editor">
        {options && selected ? (
          <>
            <div className={styles.patchHeading}>
              <h2>
                <span className={styles.memoryNumber}>{memoryLabel(selected.memory)}</span>{' '}
                {patchName(selected)}
              </h2>
              {dirty ? <span className={styles.unsavedStatus}>Unsaved changes</span> : null}
            </div>
            <Tabs defaultValue="amp" className={styles.editorTabs} classNames={tabClasses}>
              <div className={styles.editorDock}>
                <Tabs.List aria-label="Patch sections">
                  <Tabs.Tab
                    value="amp"
                    aria-label={ampDirty ? 'Amp, unsaved changes' : 'Amp'}
                    leftSection={ampIcon}
                  >
                    Amp{' '}
                    {ampDirty ? (
                      <span className={styles.dirtyMark} aria-hidden>
                        *
                      </span>
                    ) : null}
                  </Tabs.Tab>
                  <Tabs.Tab
                    value="cab"
                    aria-label={cabDirty ? 'Cab, unsaved changes' : 'Cab'}
                    leftSection={cabIcon}
                  >
                    Cab{' '}
                    {cabDirty ? (
                      <span className={styles.dirtyMark} aria-hidden>
                        *
                      </span>
                    ) : null}
                  </Tabs.Tab>
                </Tabs.List>
              </div>
              <div className={styles.editorScroll}>
                {patchError ? (
                  <Alert color="red" role="alert">
                    {patchError}
                    <Button variant="subtle" size="xs" disabled={pending} onClick={retryPatch}>
                      Retry patch
                    </Button>
                  </Alert>
                ) : null}
                {loadingPatch ? <Loader size="sm" aria-label="Loading patch" /> : null}
                <Tabs.Panel value="amp" tabIndex={0}>
                  {view?.amp ? (
                    <AmpEditor
                      amp={view.amp}
                      ampModels={options.ampModels}
                      gainModeOptions={options.gainModes}
                      gainMax={options.gainMax}
                      levelMax={options.ampLevelMax}
                      disabled={disabled}
                      onChange={editAmp}
                    />
                  ) : null}
                  {view?.ampError ? (
                    <Alert color="red" role="alert">
                      {view.ampError}
                    </Alert>
                  ) : null}
                </Tabs.Panel>
                <Tabs.Panel value="cab" tabIndex={0}>
                  {view?.cab ? (
                    <CabEditor
                      cab={view.cab}
                      options={options.cabOptions}
                      levelMax={options.cabLevelMax}
                      disabled={disabled}
                      onChange={editCab}
                    />
                  ) : null}
                  {view?.cabError ? (
                    <Alert color="red" role="alert">
                      {view.cabError}
                    </Alert>
                  ) : null}
                </Tabs.Panel>
              </div>
            </Tabs>
          </>
        ) : (
          <div className={styles.emptyEditor}>
            <h2>{options ? 'No patches in this backup' : 'Open an IR-200 backup'}</h2>
            {options ? null : (
              <>
                <p>Browse and edit the patches stored in an .alb file.</p>
                <Button loading={opening} onClick={openFile} leftSection={openIcon}>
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
