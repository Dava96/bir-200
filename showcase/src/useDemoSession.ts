import { useState } from 'react';
import type { ComponentProps } from 'react';
import type { PatchView } from '../../frontend/bindings/github.com/Dava96/bir-200/internal/bankfile/models';
import type { BankFilePanel } from '../../frontend/src/features/bank-file/BankFilePanel';
import {
  applyPatchDraft,
  updatePatchDraft,
  type PatchDrafts,
} from '../../frontend/src/features/bank-file/patchEdits';
import { initialPatch, options, patchFromLocation, patchLink } from './showcaseData';

type Workspace = ComponentProps<typeof BankFilePanel>['editor'];

const samplePatches = [
  ['Twin Clean', 3, 15],
  ['Diamond Edge', 4, 39],
  ['Tweed Drive', 5, 57],
  ['British Lead', 7, 75],
  ['Modern High Gain', 6, 97],
  ['Natural Bass', 9, 121],
] as const;

export function useDemoSession() {
  const [bank, setBank] = useState(() => initialBank(patchFromLocation()));
  const [memory, selectPatch] = useState(1);
  const [drafts, setDrafts] = useState<PatchDrafts>({});
  const [shareURL, setShareURL] = useState('');
  const [status, setStatus] = useState('');
  const original = bank[memory - 1];
  const draft = drafts[memory];
  const view = draft ? applyPatchDraft(original, draft) : original;
  const patches = bank.map((patch, index) => ({
    name: drafts[index + 1]?.name ?? patch.name,
    memory: index + 1,
    slot: index + 1,
  }));
  const dirty = Object.keys(drafts).length > 0;

  const edit: Workspace['edit'] = (section, value) => {
    setStatus('');
    setDrafts((current) => updatePatchDraft(current, memory, original, section, value));
  };

  function save() {
    if (!dirty) return;
    setBank(
      bank.map((patch, index) => {
        const edited = drafts[index + 1];
        return edited ? applyPatchDraft(patch, edited) : patch;
      })
    );
    setDrafts({});
    setStatus('Demo edits saved');
  }

  function reset() {
    setBank(initialBank(initialPatch));
    selectPatch(1);
    setDrafts({});
    setStatus('Demo reset');
  }

  async function share(patch = view) {
    const link = patchLink(patch);
    setShareURL(link);
    try {
      await navigator.clipboard.writeText(link);
      setStatus('Demo link copied');
    } catch {
      setStatus('Select the link to copy it');
    }
  }

  const editor: Workspace = {
    options,
    nameLimits: options.patchNames,
    connected: false,
    readOnly: false,
    backupPath: 'demo-bank',
    loadingPatch: false,
    patchError: null,
    selected: patches[memory - 1],
    dirty: Boolean(draft),
    view,
    draft,
    patches,
    opening: false,
    disabled: false,
    pending: false,
    selectPatch,
    isPatchDirty: (row) => Boolean(drafts[row.memory]),
    edit,
    canCopyWithUserIRs: async () => false,
    preparePatch: async (action, row) => {
      if (action === 'copy') {
        const patch = bank[row.memory - 1];
        const edited = drafts[row.memory];
        await share(edited ? applyPatchDraft(patch, edited) : patch);
      }
      return null;
    },
    movePatch: () => {},
    retryPatch: () => {},
    replacePatch: () => {},
  };

  return { editor, dirty, save, reset, status, share, shareURL, closeShare: () => setShareURL('') };
}

function initialBank(firstPatch: PatchView): PatchView[] {
  return [
    firstPatch,
    ...samplePatches.map(([name, model, ir]) => ({
      ...initialPatch,
      name,
      amp: initialPatch.amp && { ...initialPatch.amp, model },
      cab: initialPatch.cab && {
        ...initialPatch.cab,
        a: {
          ...initialPatch.cab.a,
          selection: options.cabOptions?.[ir]?.value ?? initialPatch.cab.a.selection,
        },
        b: {
          ...initialPatch.cab.b,
          selection: options.cabOptions?.[ir]?.value ?? initialPatch.cab.b.selection,
        },
      },
    })),
  ];
}

export type DemoSession = ReturnType<typeof useDemoSession>;
