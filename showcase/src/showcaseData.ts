import type {
  PatchView,
  Summary,
} from '../../frontend/bindings/github.com/Dava96/bir-200/internal/bankfile/models';
import fixture from './demo-data.json';

type DemoOptions = Pick<
  Summary,
  | 'ampModels'
  | 'cabOptions'
  | 'signal'
  | 'gainModes'
  | 'gainMax'
  | 'ampLevelMax'
  | 'cabLevelMax'
  | 'patchNames'
>;
export const options: DemoOptions = fixture.options;
export const initialPatch: PatchView = fixture.patch;
export const project = 'https://github.com/Dava96/bir-200';
export const media = (file: string) => import.meta.env.BASE_URL + 'media/' + file;

const editableSections = ['amp', 'cab', 'noise', 'loop', 'eq', 'ambience'] as const;

function matchShape(value: unknown, example: unknown): boolean {
  if (example === null) return value === null;
  if (typeof example === 'object') {
    if (
      value === null ||
      typeof value !== 'object' ||
      Array.isArray(value) !== Array.isArray(example)
    ) {
      return false;
    }
    const fields = Object.keys(example);
    const values = value as Record<string, unknown>;
    return (
      Object.keys(values).length === fields.length &&
      Object.entries(example).every(
        ([field, reference]) => Object.hasOwn(values, field) && matchShape(values[field], reference)
      )
    );
  }
  return (
    typeof value === typeof example &&
    (typeof value !== 'number' || (Number.isFinite(value) && Math.abs(value) <= 100000))
  );
}

export function patchFromLocation(): PatchView {
  const serialized = new URLSearchParams(location.search).get('patch');
  if (serialized && serialized.length < 7000) {
    try {
      const candidate = JSON.parse(serialized);
      if (
        candidate &&
        typeof candidate.name === 'string' &&
        candidate.name.length <= options.patchNames.maxLength &&
        [...candidate.name].every((char) => options.patchNames.characters.includes(char)) &&
        editableSections.every((section) => matchShape(candidate[section], initialPatch[section]))
      ) {
        return Object.assign(
          {},
          initialPatch,
          ...editableSections.map((section) => ({ [section]: candidate[section] })),
          { name: candidate.name }
        );
      }
    } catch {
      // A malformed link opens the default demo patch.
    }
  }
  return initialPatch;
}

export function patchLink(patch: PatchView): string {
  const url = new URL(location.href);
  const values = editableSections.map((section) => [section, patch[section]]);
  url.searchParams.set(
    'patch',
    JSON.stringify(Object.fromEntries([['name', patch.name], ...values]))
  );
  url.hash = 'demo';
  return url.href;
}
