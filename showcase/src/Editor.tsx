import { BookOpenTextIcon } from '@phosphor-icons/react/dist/csr/BookOpenText';
import { FloppyDiskIcon } from '@phosphor-icons/react/dist/csr/FloppyDisk';
import { FolderOpenIcon } from '@phosphor-icons/react/dist/csr/FolderOpen';
import { ListNumbersIcon } from '@phosphor-icons/react/dist/csr/ListNumbers';
import { WaveformIcon } from '@phosphor-icons/react/dist/csr/Waveform';
import { ActionIcon, Button, Menu } from '@mantine/core';
import type { PatchView } from '../../frontend/bindings/github.com/Dava96/bir-200/internal/bankfile/models';
import { BankFilePanel } from '../../frontend/src/features/bank-file/BankFilePanel';
import type { SignalBlock } from '../../frontend/src/features/bank-file/signal-chain/SignalChain';
import { DisplaySettings } from '../../frontend/src/features/display/DisplaySettings';
import type { DemoSession } from './useDemoSession';
import shell from '../../frontend/src/app/desktopShell.module.css';
import styles from './editorExample.module.css';

export type Workflow = 'cabinets' | 'sharing';

const startingBlocks: Record<Workflow, SignalBlock> = {
  cabinets: { section: 'cab', channel: 'a' },
  sharing: { section: 'amp' },
};

const cabinetSteps = {
  'open-cabinet': 'Select Cabinet A/B in the signal chain.',
  'unlink-cabinet': 'Switch off Cabinet A/B Link.',
  'select-cabinet-b': 'Select Cabinet B in the signal chain.',
  'choose-cabinet-ir': 'Choose an IR for Cabinet B that differs from Cabinet A.',
  complete: 'Cabinet A and Cabinet B now use different IRs.',
};

const cabinetGuideTargets = {
  'open-cabinet': { pane: 'chain', selector: 'button[data-section="cab"]' },
  'unlink-cabinet': { pane: 'inspector', selector: '.mantine-Switch-track' },
  'select-cabinet-b': { pane: 'chain', selector: 'button[data-section="cab"][data-channel="b"]' },
  'choose-cabinet-ir': { pane: 'inspector', selector: 'input[id$="cab-selection"]' },
  complete: undefined,
} as const;

function renderCabinetGuide(view: PatchView, active: SignalBlock) {
  if (!view.cab) return null;
  const { linked, a, b } = view.cab;
  let target: keyof typeof cabinetSteps;
  let step: number;
  if (linked) {
    target = active.section === 'cab' ? 'unlink-cabinet' : 'open-cabinet';
    step = 1;
  } else if (a.selection !== b.selection) {
    target = 'complete';
    step = 3;
  } else if (active.section !== 'cab' || active.channel !== 'b') {
    target = 'select-cabinet-b';
    step = 2;
  } else {
    target = 'choose-cabinet-ir';
    step = 3;
  }
  return {
    target,
    reveal: cabinetGuideTargets[target],
    content: (
      <p className={styles.cabinetGuide} role="status">
        <strong>{target === 'complete' ? 'Done' : `Step ${step} of 3`}</strong>
        <span>{cabinetSteps[target]}</span>
      </p>
    ),
  };
}

export function Editor({
  workflow,
  session,
  reveal = false,
}: {
  workflow: Workflow;
  session: DemoSession;
  reveal?: boolean;
}) {
  return (
    <section
      aria-label={reveal ? 'Cabinet editor preview' : 'BIR-200 desktop editor demo'}
      className={`${shell.shell} ${styles.example} desktop-example`}
      data-editor-reveal={reveal || undefined}
    >
      <div className={`${shell.workspaceToolbar} ${styles.toolbar}`}>
        <div className={shell.workspaceBrand}>
          <span className={shell.brandMark} aria-hidden>
            <WaveformIcon size={23} weight="bold" />
          </span>
          <h2 className={styles.brandName}>BIR-200</h2>
        </div>
        <Menu position="bottom-start" returnFocus>
          <Menu.Target>
            <button type="button" className={shell.openedFile} aria-label="Studio Demo sample bank">
              Studio Demo.alb
            </button>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item onClick={() => void session.share()}>Share demo link</Menu.Item>
            <Menu.Item onClick={session.reset}>Reset sample bank</Menu.Item>
          </Menu.Dropdown>
        </Menu>
        <div className={shell.toolbarActions}>
          <Button
            variant="default"
            leftSection={<FolderOpenIcon size={17} aria-hidden />}
            disabled
            title="Available in the desktop app"
          >
            Open backup
          </Button>
          <Button variant="default" disabled title="Available in the desktop app">
            Connect via USB
          </Button>
          <Button
            disabled={!session.dirty}
            leftSection={<FloppyDiskIcon size={17} aria-hidden />}
            onClick={session.save}
          >
            Save demo
          </Button>
          <DisplaySettings preserveScrollbar />
        </div>
      </div>
      <div className={`${shell.main} ${styles.main}`}>
        <div className={`${shell.workspace} ${styles.workspace}`}>
          <nav className={shell.navigationRail} aria-label="Workspace">
            <ActionIcon
              className={shell.navigationButton}
              component="span"
              role="img"
              aria-current="page"
              size={36}
              variant="light"
              aria-label="Patches"
            >
              <ListNumbersIcon size={21} weight="bold" aria-hidden />
            </ActionIcon>
            <ActionIcon
              className={shell.navigationButton}
              size={36}
              variant="subtle"
              aria-label="Device Settings"
              disabled
            >
              <span className={shell.pedalIcon} aria-hidden />
            </ActionIcon>
            <ActionIcon
              className={shell.navigationButton}
              component="a"
              href="https://www.boss.info/global/support/by_product/ir-200/"
              size={36}
              variant="subtle"
              aria-label="IR-200 manual and sound list"
            >
              <BookOpenTextIcon size={21} weight="duotone" aria-hidden />
            </ActionIcon>
          </nav>
          <BankFilePanel
            editor={session.editor}
            openFile={session.reset}
            idPrefix={reveal ? 'reveal-' : 'demo-'}
            preferredBlock={startingBlocks[workflow]}
            preferredChainHeight={reveal ? 220 : undefined}
            renderGuide={workflow === 'cabinets' ? renderCabinetGuide : undefined}
            listReadOnly
            patchCopyLabel="Share demo link"
          />
        </div>
        <div className={shell.editorStatus} data-loaded>
          <output aria-live="polite">{session.status}</output>
          <button type="button" className={styles.shareAction} onClick={() => void session.share()}>
            Share demo link
          </button>
          <span>Browser demo</span>
        </div>
      </div>
    </section>
  );
}
