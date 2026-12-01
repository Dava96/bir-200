import type {
  PatchEdit,
  PatchRow,
  PatchView,
} from '../../../bindings/github.com/Dava96/bir-200/internal/bankfile';

export type PatchAction = 'copy' | 'copy-with-user-irs' | 'paste' | 'duplicate' | 'delete';
export type ListedPatch = PatchRow & { slot: number };

type PatchSections = Omit<PatchEdit, 'memory' | 'replacement'>;
export type PatchEditSection = keyof PatchSections;
export type PatchSection = Exclude<PatchEditSection, 'name' | 'controls'>;
export type PatchDrafts = Partial<Record<number, PatchEdit>>;
export type PatchDetails = { view: PatchView } | { error: string };
export type PatchDetailsByMemory = Partial<Record<number, PatchDetails>>;

const emptySections: PatchSections = {
  name: null,
  controls: null,
  amp: null,
  cab: null,
  noise: null,
  loop: null,
  eq: null,
  ambience: null,
};

export function patchEdit(memory: number): PatchEdit {
  return { memory, ...emptySections };
}

export function updatePatchDraft<Section extends PatchEditSection>(
  drafts: PatchDrafts,
  memory: number,
  original: PatchView,
  section: Section,
  value: NonNullable<PatchSections[Section]>
): PatchDrafts {
  const { memory: _, ...sections } = drafts[memory] ?? patchEdit(memory);
  const changed = JSON.stringify(value) !== JSON.stringify(original[section]);
  const edited = { ...sections, [section]: changed ? value : null };
  const next = { ...drafts };

  if (Object.values(edited).some((settings) => settings !== null)) {
    next[memory] = { memory, ...edited };
  } else {
    delete next[memory];
  }
  return next;
}

export function applyPatchDraft(original: PatchView, draft: PatchEdit): PatchView {
  const { memory: _, replacement: _replacement, ...sections } = draft;
  const edited = Object.entries(sections).filter(([, settings]) => settings !== null);
  return { ...original, ...Object.fromEntries(edited) };
}

export function commitPatchEdits(
  details: PatchDetailsByMemory,
  edits: PatchEdit[]
): PatchDetailsByMemory {
  const next = { ...details };
  for (const edit of edits) {
    const previous = next[edit.memory];
    if (previous && 'view' in previous) {
      next[edit.memory] = { view: applyPatchDraft(previous.view, edit) };
    }
  }
  return next;
}
