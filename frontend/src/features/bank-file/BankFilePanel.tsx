import { useMemo, useState } from 'react';
import { ChartLineIcon } from '@phosphor-icons/react/dist/csr/ChartLine';
import { FolderOpenIcon } from '@phosphor-icons/react/dist/csr/FolderOpen';
import { Alert, Button, Loader, Splitter, type SplitterProps } from '@mantine/core';
import { useElementSize, useLocalStorage } from '@mantine/hooks';
import { Mode } from '../../../bindings/github.com/Dava96/bir-200-core/ambience/models';
import type { PatchView } from '../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import { AmpEditor } from './amp/AmpEditor';
import { CabEditor } from './cabinet/CabEditor';
import { memoryLabel, PatchList } from './patch-list/PatchList';
import { PatchNameInput } from './patch-list/PatchNameInput';
import { ResponseGraph } from './response/ResponseGraph';
import { SignalChain, type SignalBlock } from './signal-chain/SignalChain';
import { AmbienceEditor, EQEditor, LoopEditor, NoiseEditor } from './signal-chain/SignalInspector';
import type { useBankFileSession } from './useBankFileSession';
import styles from './bankFilePanel.module.css';

const openIcon = <FolderOpenIcon size={17} aria-hidden />;
const responseIcon = <ChartLineIcon size={16} aria-hidden />;
const initialBlock: SignalBlock = { section: 'amp' };
const defaultChainHeight = 258;
const minChainHeight = 112;
const minInspectorHeight = 100;
const dividerSize = 6;
const resizeStep = '8px';
const resizeShiftStep = '32px';

type Editor = ReturnType<typeof useBankFileSession>['patchEditor'];
type Props = {
  editor: Editor;
  openFile: () => void;
};

function activeBlock(block: SignalBlock, view: PatchView): SignalBlock {
  if (block.section === 'cab' && view.cab?.linked) {
    return { section: 'cab', channel: 'a' };
  }
  if (block.section === 'eq' && view.eq?.linked) {
    return { section: 'eq', channel: 'a' };
  }
  if (block.section === 'ambience') {
    return view.ambience?.mode === Mode.DualMono
      ? { section: 'ambience', channel: block.channel ?? 'a' }
      : { section: 'ambience' };
  }
  return block;
}

function PatchInspector({
  editor,
  view,
  active,
}: {
  editor: Editor & { options: NonNullable<Editor['options']> };
  view: PatchView;
  active: SignalBlock;
}) {
  const { options, disabled, edit } = editor;
  const channel = active.channel ?? 'a';
  const props = { options: options.signal, disabled };
  const error =
    active.section === 'amp'
      ? view.ampError
      : active.section === 'cab'
        ? view.cabError
        : view.signalErrors?.[active.section];

  if (error) {
    return (
      <Alert color="red" role="alert">
        {error}
      </Alert>
    );
  }
  switch (active.section) {
    case 'amp':
      return view.amp ? (
        <AmpEditor
          amp={view.amp}
          ampModels={options.ampModels}
          gainModeOptions={options.gainModes}
          gainMax={options.gainMax}
          levelMax={options.ampLevelMax}
          disabled={disabled}
          onChange={(amp) => edit('amp', amp)}
        />
      ) : null;
    case 'cab':
      return view.cab ? (
        <CabEditor
          cab={view.cab}
          options={options.cabOptions}
          channel={channel}
          levelMax={options.cabLevelMax}
          adjustMax={options.signal.cabAdjustMax}
          disabled={disabled}
          onChange={(cab) => edit('cab', cab)}
        />
      ) : null;
    case 'noise':
      return view.noise ? (
        <NoiseEditor {...props} value={view.noise} onChange={(noise) => edit('noise', noise)} />
      ) : null;
    case 'loop':
      return view.loop ? (
        <LoopEditor {...props} value={view.loop} onChange={(loop) => edit('loop', loop)} />
      ) : null;
    case 'eq':
      return view.eq ? (
        <EQEditor {...props} value={view.eq} channel={channel} onChange={(eq) => edit('eq', eq)} />
      ) : null;
    case 'ambience':
      return view.ambience ? (
        <AmbienceEditor
          {...props}
          value={view.ambience}
          onChange={(ambience) => edit('ambience', ambience)}
        />
      ) : null;
  }
}

function PatchWorkspace({ editor, openFile }: Props) {
  const {
    options,
    selected,
    dirty,
    view,
    patchError,
    loadingPatch,
    pending,
    retryPatch,
    opening,
    nameLimits,
  } = editor;
  const [block, setBlock] = useState(initialBlock);
  const [showResponse, setShowResponse] = useState(false);
  const [storedChainHeight, setStoredChainHeight] = useLocalStorage<number | null>({
    key: 'bir-200-signal-chain-height',
    defaultValue: null,
    getInitialValueInEffect: false,
  });
  const { ref: splitterRef, height: splitHeight } = useElementSize<HTMLDivElement>();
  const preferredHeight =
    typeof storedChainHeight === 'number' &&
    Number.isFinite(storedChainHeight) &&
    storedChainHeight >= minChainHeight
      ? storedChainHeight
      : splitHeight > 0
        ? Math.min(defaultChainHeight, Math.max(minChainHeight, Math.floor(splitHeight / 2)))
        : defaultChainHeight;
  const maxChainHeight = Math.max(minChainHeight, splitHeight - minInspectorHeight - dividerSize);
  const chainHeight = splitHeight > 0 ? Math.min(preferredHeight, maxChainHeight) : preferredHeight;
  const paneSizes = useMemo<SplitterProps['sizes']>(() => [`${chainHeight}px`, 100], [chainHeight]);

  function updatePaneSizes(sizes: NonNullable<SplitterProps['sizes']>) {
    const height = Math.round(Number.parseFloat(String(sizes[0])));
    if (Number.isFinite(height)) {
      setStoredChainHeight(Math.max(minChainHeight, height));
    }
  }

  function getSplitterHandleProps() {
    return {
      'aria-label': 'Resize signal chain',
      'aria-description': 'Use the Up and Down arrow keys to resize.',
      className: styles.splitHandle,
      'aria-controls': 'patch-signal-chain',
      onDoubleClick: () => setStoredChainHeight(null),
    };
  }

  if (!options || !selected || !nameLimits) {
    return (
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
    );
  }

  const active = view ? activeBlock(block, view) : block;
  return (
    <>
      <div className={styles.patchHeading}>
        <h2>
          <span className={styles.memoryNumber}>{memoryLabel(selected.slot)}</span>
          <PatchNameInput
            key={selected.memory}
            name={selected.name}
            limits={nameLimits}
            disabled={editor.disabled || !view}
            onChange={(name) => editor.edit('name', name)}
          />
        </h2>
        <output className={styles.unsavedStatus}>{dirty ? 'Unsaved changes' : ''}</output>
        <Button
          className={styles.responseButton}
          variant={showResponse ? 'light' : 'default'}
          size="compact-sm"
          leftSection={responseIcon}
          aria-pressed={showResponse}
          aria-controls="patch-response"
          disabled={!view}
          onClick={() => setShowResponse((visible) => !visible)}
        >
          Response
        </Button>
      </div>
      <div className={styles.editorScroll} hidden={Boolean(view) && !showResponse}>
        {patchError ? (
          <div className={styles.inspector}>
            <Alert color="red" role="alert">
              {patchError}
              <Button variant="subtle" size="xs" disabled={pending} onClick={retryPatch}>
                Retry patch
              </Button>
            </Alert>
          </div>
        ) : null}
        {loadingPatch ? (
          <output className={styles.inspector}>
            <Loader size="sm" aria-label="Loading patch" />
          </output>
        ) : null}
        <div className={styles.responsePanel} id="patch-response" hidden={!showResponse}>
          {showResponse && view ? (
            view.amp || view.cab ? (
              <ResponseGraph key={selected.memory} amp={view.amp} cab={view.cab} />
            ) : (
              <output>Response unavailable for this patch.</output>
            )
          ) : null}
        </div>
      </div>
      {view && !showResponse ? (
        <Splitter
          ref={splitterRef}
          className={styles.splitWorkspace}
          orientation="vertical"
          lineSize={dividerSize}
          handleColor="var(--editor-strong-line)"
          sizes={paneSizes}
          onSizeChange={updatePaneSizes}
          step={resizeStep}
          shiftStep={resizeShiftStep}
          resetOnDoubleClick={false}
          getHandleProps={getSplitterHandleProps}
        >
          <Splitter.Pane
            defaultSize={`${defaultChainHeight}px`}
            min={`${minChainHeight}px`}
            className={styles.splitPane}
            id="patch-signal-chain"
          >
            <SignalChain
              view={view}
              options={options}
              active={active}
              draft={editor.draft}
              onSelect={setBlock}
            />
          </Splitter.Pane>
          <Splitter.Pane
            defaultSize={100}
            min={`${minInspectorHeight}px`}
            className={`${styles.splitInspector} ${styles.inspector}`}
            id="patch-inspector"
          >
            <PatchInspector
              key={selected.memory}
              editor={{ ...editor, options }}
              view={view}
              active={active}
            />
          </Splitter.Pane>
        </Splitter>
      ) : null}
    </>
  );
}

export function BankFilePanel({ editor, openFile }: Props) {
  return (
    <div className={styles.workspaceBody}>
      <PatchList
        key={editor.backupPath}
        patches={editor.patches}
        selected={editor.selected?.memory ?? null}
        isPatchDirty={editor.isPatchDirty}
        onSelect={editor.selectPatch}
        onMove={editor.movePatch}
        disabled={editor.pending}
        readOnly={editor.disabled}
      />
      <section className={styles.workspaceEditor} aria-label="Patch editor">
        <PatchWorkspace key={editor.backupPath} editor={editor} openFile={openFile} />
      </section>
    </div>
  );
}
