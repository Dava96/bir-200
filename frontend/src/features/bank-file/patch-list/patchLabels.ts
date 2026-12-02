import type { ListedPatch } from '../patchEdits';

export function memoryLabel(memory: number) {
  return String(memory).padStart(3, '0');
}

export function patchName(patch: ListedPatch) {
  return patch.name || 'Unnamed patch';
}

export function slotLabel(patch: ListedPatch) {
  return `${memoryLabel(patch.slot)} — ${patchName(patch)}`;
}
