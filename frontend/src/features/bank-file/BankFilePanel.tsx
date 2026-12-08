import {
  type ReactNode,
  type UIEvent,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { FolderOpenIcon } from '@phosphor-icons/react/dist/csr/FolderOpen';
import { Alert, Button, Loader, Splitter, type SplitterProps } from '@mantine/core';
import { useElementSize, useLocalStorage } from '@mantine/hooks';
import { Mode } from '../../../bindings/github.com/Dava96/bir-200-core/ambience/models';
import type { PatchView } from '../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import type { useWorkspaceSession } from '../../app/useWorkspaceSession';
import { AmpEditor } from './amp/AmpEditor';
import { CabEditor } from './cabinet/CabEditor';
import { memoryLabel } from './patch-list/patchLabels';
import { PatchList } from './patch-list/PatchList';
import { PatchNameInput } from './patch-list/PatchNameInput';
import { SignalChain, type SignalBlock } from './signal-chain/SignalChain';
import { AmbienceEditor, EQEditor, LoopEditor, NoiseEditor } from './signal-chain/SignalInspector';
import styles from './bankFilePanel.module.css';

const openIcon = <FolderOpenIcon size={17} aria-hidden />;
const initialBlock: SignalBlock = { section: 'amp' };
const defaultChainHeight = 258;
const defaultShortChainHeight = 196;
const defaultChainFraction = 0.56;
const minChainHeight = 112;
const minInspectorHeight = 100;
const dividerSize = 6;
const resizeStep = '8px';
const resizeShiftStep = '32px';
const splitterClasses = { thumb: styles.splitThumb };

type DesktopEditor = ReturnType<typeof useWorkspaceSession>['patchEditor'];
type PatchSetMethod = 'exportPatchSet' | 'openPatchSet' | 'importPatchSet';
type Editor = Omit<DesktopEditor, PatchSetMethod | 'canCopyWithUserIRs'> &
  Partial<Pick<DesktopEditor, PatchSetMethod>> & {
    canCopyWithUserIRs: (memory: number) => Promise<boolean>;
  };
type WorkspaceGuide = {
  target: string;
  content: ReactNode;
  reveal?: { pane: 'chain' | 'inspector'; selector: string };
};

type Props = {
  editor: Editor;
  openFile: () => void;
  idPrefix?: string;
  preferredBlock?: SignalBlock;
  preferredChainHeight?: number;
  listReadOnly?: boolean;
  patchCopyLabel?: string;
  renderGuide?: (view: PatchView, block: SignalBlock) => WorkspaceGuide | null;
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
  options,
  disabled,
  edit,
  view,
  active,
  idPrefix,
}: {
  options: NonNullable<Editor['options']>;
  disabled: Editor['disabled'];
  edit: Editor['edit'];
  view: PatchView;
  active: SignalBlock;
  idPrefix: string;
}) {
  const changeAmp = useCallback(
    (value: NonNullable<PatchView['amp']>) => edit('amp', value),
    [edit]
  );
  const changeCab = useCallback(
    (value: NonNullable<PatchView['cab']>) => edit('cab', value),
    [edit]
  );
  const changeNoise = useCallback(
    (value: NonNullable<PatchView['noise']>) => edit('noise', value),
    [edit]
  );
  const changeLoop = useCallback(
    (value: NonNullable<PatchView['loop']>) => edit('loop', value),
    [edit]
  );
  const changeEq = useCallback((value: NonNullable<PatchView['eq']>) => edit('eq', value), [edit]);
  const changeAmbience = useCallback(
    (value: NonNullable<PatchView['ambience']>) => edit('ambience', value),
    [edit]
  );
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
          onChange={changeAmp}
        />
      ) : null;
    case 'cab':
      return view.cab ? (
        <CabEditor
          selectionId={`${idPrefix}cab-selection`}
          cab={view.cab}
          options={options.cabOptions}
          channel={channel}
          levelMax={options.cabLevelMax}
          adjustMax={options.signal.cabAdjustMax}
          disabled={disabled}
          onChange={changeCab}
        />
      ) : null;
    case 'noise':
      return view.noise ? (
        <NoiseEditor {...props} value={view.noise} onChange={changeNoise} />
      ) : null;
    case 'loop':
      return view.loop ? <LoopEditor {...props} value={view.loop} onChange={changeLoop} /> : null;
    case 'eq':
      return view.eq ? (
        <EQEditor {...props} value={view.eq} channel={channel} onChange={changeEq} />
      ) : null;
    case 'ambience':
      return view.ambience ? (
        <AmbienceEditor {...props} value={view.ambience} onChange={changeAmbience} />
      ) : null;
  }
}

function PatchWorkspace({
  editor,
  openFile,
  idPrefix = '',
  preferredBlock = initialBlock,
  preferredChainHeight,
  renderGuide,
}: Props) {
  const {
    options,
    edit,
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
  const [selection, setSelection] = useState({ preferredBlock, block: preferredBlock });
  const block = selection.preferredBlock === preferredBlock ? selection.block : preferredBlock;
  const chainId = `${idPrefix}patch-signal-chain`;
  const inspectorId = `${idPrefix}patch-inspector`;
  const inspectorRef = useRef<HTMLDivElement>(null);
  const chainPaneRef = useRef<HTMLDivElement>(null);
  const inspectorScroll = useRef(0);
  const hasView = view !== null;
  const selectedMemory = selected?.memory;
  useLayoutEffect(() => {
    if (hasView && inspectorRef.current) {
      inspectorRef.current.scrollTop = inspectorScroll.current;
    }
  }, [hasView, selectedMemory]);

  const rememberInspectorScroll = useCallback(
    (event: UIEvent<HTMLDivElement>) => {
      if (hasView) {
        inspectorScroll.current = event.currentTarget.scrollTop;
      }
    },
    [hasView]
  );

  const selectBlock = useCallback(
    (next: SignalBlock) => {
      const current = view ? activeBlock(block, view) : block;
      if (next.section !== current.section || next.channel !== current.channel) {
        inspectorScroll.current = 0;
        inspectorRef.current?.scrollTo(0, 0);
      }
      setSelection({ preferredBlock, block: next });
    },
    [block, preferredBlock, view]
  );
  const [storedChainHeight, setStoredChainHeight] = useLocalStorage<number | null>({
    key: `bir-200-${idPrefix}signal-chain-height`,
    defaultValue: null,
    getInitialValueInEffect: false,
  });
  const { ref: splitterRef, height: splitHeight } = useElementSize<HTMLDivElement>();
  const responsiveHeight =
    splitHeight > 0
      ? Math.min(
          defaultChainHeight,
          Math.max(defaultShortChainHeight, Math.floor(splitHeight * defaultChainFraction))
        )
      : defaultChainHeight;
  const preferredHeight =
    typeof storedChainHeight === 'number' &&
    Number.isFinite(storedChainHeight) &&
    storedChainHeight >= minChainHeight
      ? storedChainHeight
      : (preferredChainHeight ?? responsiveHeight);
  const maxChainHeight = Math.max(minChainHeight, splitHeight - minInspectorHeight - dividerSize);
  const chainHeight = splitHeight > 0 ? Math.min(preferredHeight, maxChainHeight) : preferredHeight;
  const paneSizes = useMemo<SplitterProps['sizes']>(() => [`${chainHeight}px`, 100], [chainHeight]);

  const updatePaneSizes = useCallback(
    (sizes: NonNullable<SplitterProps['sizes']>) => {
      const height = Math.round(Number.parseFloat(String(sizes[0])));
      if (Number.isFinite(height)) {
        setStoredChainHeight(Math.max(minChainHeight, height));
      }
    },
    [setStoredChainHeight]
  );

  const getSplitterHandleProps = useCallback(() => {
    return {
      'aria-label': 'Resize signal chain',
      'aria-description': 'Use the Up and Down arrow keys to resize.',
      className: styles.splitHandle,
      'aria-controls': chainId,
      onDoubleClick: () => setStoredChainHeight(null),
    };
  }, [chainId, setStoredChainHeight]);

  const changeName = useCallback((name: string) => edit('name', name), [edit]);

  const active = view ? activeBlock(block, view) : block;
  const guide = view && renderGuide?.(view, active);
  const guidePane = guide?.reveal?.pane;
  const guideSelector = guide?.reveal?.selector;
  useLayoutEffect(() => {
    if (!guidePane || !guideSelector) {
      return;
    }
    const pane = guidePane === 'chain' ? chainPaneRef.current : inspectorRef.current;
    const control = pane?.querySelector(guideSelector);
    if (!pane || !control) {
      return;
    }
    const viewport = pane.getBoundingClientRect();
    const bounds = control.getBoundingClientRect();
    const padding = 10;
    if (bounds.top < viewport.top + padding) {
      pane.scrollTop += bounds.top - viewport.top - padding;
    } else if (bounds.bottom > viewport.bottom - padding) {
      pane.scrollTop += bounds.bottom - viewport.bottom + padding;
    }
    if (bounds.left < viewport.left + padding) {
      pane.scrollLeft += bounds.left - viewport.left - padding;
    } else if (bounds.right > viewport.right - padding) {
      pane.scrollLeft += bounds.right - viewport.right + padding;
    }
  }, [guidePane, guideSelector, selectedMemory]);

  if (!options || !selected || !nameLimits) {
    return (
      <div className={styles.emptyEditor}>
        <h2>{options ? 'No patches in this backup' : 'Open a backup or connect an IR-200'}</h2>
        {options ? null : (
          <>
            <Button loading={opening} disabled={pending} onClick={openFile} leftSection={openIcon}>
              Open .alb backup
            </Button>
          </>
        )}
      </div>
    );
  }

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
            onChange={changeName}
          />
        </h2>
        <output className={styles.unsavedStatus}>{dirty ? 'Unsaved changes' : ''}</output>
      </div>
      {guide ? guide.content : null}
      <Splitter
        ref={splitterRef}
        data-guide-target={guide ? guide.target : undefined}
        className={styles.splitWorkspace}
        classNames={splitterClasses}
        orientation="vertical"
        lineSize={dividerSize}
        handleColor="transparent"
        sizes={paneSizes}
        onSizeChange={updatePaneSizes}
        step={resizeStep}
        shiftStep={resizeShiftStep}
        resetOnDoubleClick={false}
        getHandleProps={getSplitterHandleProps}
      >
        <Splitter.Pane
          ref={chainPaneRef}
          defaultSize={`${defaultChainHeight}px`}
          min={`${minChainHeight}px`}
          className={styles.splitPane}
          id={chainId}
        >
          {view ? (
            <SignalChain
              view={view}
              options={options}
              titleId={`${idPrefix}signal-chain-title`}
              inspectorId={inspectorId}
              active={active}
              draft={editor.draft}
              onSelect={selectBlock}
            />
          ) : null}
        </Splitter.Pane>
        <Splitter.Pane
          ref={inspectorRef}
          defaultSize={100}
          min={`${minInspectorHeight}px`}
          className={styles.splitInspector}
          id={inspectorId}
          tabIndex={editor.readOnly ? 0 : undefined}
          role={editor.readOnly ? 'region' : undefined}
          aria-label={editor.readOnly ? 'Read-only patch settings' : undefined}
          onScroll={rememberInspectorScroll}
        >
          <div className={styles.inspector}>
            {view ? (
              <PatchInspector
                key={selected.memory}
                options={options}
                disabled={editor.disabled}
                edit={edit}
                view={view}
                active={active}
                idPrefix={idPrefix}
              />
            ) : loadingPatch ? (
              <output>
                <Loader size="sm" aria-label="Loading patch" />
              </output>
            ) : patchError ? (
              <Alert color="red" role="alert">
                {patchError}
                <Button variant="subtle" size="xs" disabled={pending} onClick={retryPatch}>
                  Retry patch
                </Button>
              </Alert>
            ) : null}
          </div>
        </Splitter.Pane>
      </Splitter>
    </>
  );
}

export function BankFilePanel({
  editor,
  openFile,
  idPrefix,
  preferredBlock,
  preferredChainHeight,
  listReadOnly,
  patchCopyLabel,
  renderGuide,
}: Props) {
  const { exportPatchSet, openPatchSet, importPatchSet } = editor;
  const patchSetActions = useMemo(
    () =>
      exportPatchSet && openPatchSet && importPatchSet
        ? { exportPatchSet, openPatchSet, importPatchSet }
        : undefined,
    [exportPatchSet, openPatchSet, importPatchSet]
  );
  return (
    <div className={styles.workspaceBody}>
      <PatchList
        key={editor.backupPath}
        patches={editor.patches}
        selected={editor.selected?.memory ?? null}
        isPatchDirty={editor.isPatchDirty}
        onSelect={editor.selectPatch}
        onMove={editor.movePatch}
        preparePatch={editor.preparePatch}
        canCopyWithUserIRs={editor.canCopyWithUserIRs}
        replacePatch={editor.replacePatch}
        patchSetActions={patchSetActions}
        copyLabel={patchCopyLabel}
        connected={editor.connected}
        disabled={editor.pending}
        readOnly={listReadOnly ?? editor.disabled}
      />
      <section className={styles.workspaceEditor} aria-label="Patch editor">
        <PatchWorkspace
          key={editor.backupPath}
          editor={editor}
          openFile={openFile}
          idPrefix={idPrefix}
          preferredBlock={preferredBlock}
          preferredChainHeight={preferredChainHeight}
          renderGuide={renderGuide}
        />
      </section>
    </div>
  );
}
