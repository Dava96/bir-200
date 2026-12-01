import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyPatchDraft, commitPatchEdits, patchEdit, updatePatchDraft } from './patchEdits.ts';

const amp = {
  model: 0,
  gain: 10,
  level: 0,
  bass: 0,
  middle: 0,
  treble: 0,
  gainMode: 0,
  solo: false,
  soloLevel: 0,
};
const cabChannel = { selection: 0, micLevel: 0, directMix: 0 };
const cab = { a: cabChannel, b: cabChannel };
const emptySignal = {
  name: null,
  controls: null,
  noise: null,
  loop: null,
  eq: null,
  ambience: null,
};
const original = { amp, cab, ampError: '', cabError: '' };
const changedAmp = { ...amp, gain: 25 };
const changedCab = { ...cab, b: { ...cab.b, micLevel: 40 } };

test('reverting one patch section preserves other sections and memories', () => {
  let drafts = updatePatchDraft({}, 1, original, 'amp', changedAmp);
  drafts = updatePatchDraft(drafts, 1, original, 'cab', changedCab);
  drafts = updatePatchDraft(drafts, 2, original, 'amp', changedAmp);
  drafts = updatePatchDraft(drafts, 1, original, 'amp', amp);

  assert.deepEqual(drafts[1], { memory: 1, amp: null, cab: changedCab, ...emptySignal });
  assert.deepEqual(drafts[2], { memory: 2, amp: changedAmp, cab: null, ...emptySignal });
  drafts = updatePatchDraft(drafts, 1, original, 'cab', cab);
  assert.equal(drafts[1], undefined);
  assert.deepEqual(Object.keys(drafts), ['2']);
});

test('committing a save updates only the saved sections and preserves read errors', () => {
  const readError = { error: 'Could not load patch' };
  const details = { 1: { view: original }, 2: readError, 3: { view: original } };
  const edits = [
    { memory: 1, amp: changedAmp, cab: null },
    { memory: 2, amp: null, cab: changedCab },
    { memory: 3, amp: changedAmp, cab: changedCab },
  ];
  const committed = commitPatchEdits(details, edits);

  assert.deepEqual(committed[1], { view: { ...original, amp: changedAmp } });
  assert.equal(committed[2], readError);
  assert.deepEqual(committed[3], { view: { ...original, amp: changedAmp, cab: changedCab } });
  assert.equal(details[1].view, original);
  assert.deepEqual(updatePatchDraft({}, 1, committed[1].view, 'amp', changedAmp), {});
});

test('reverting a section keeps the whole patch replacement staged', () => {
  const replacement = { ...patchEdit(1), replacement: 'shared patch' };
  let drafts = updatePatchDraft({ 1: replacement }, 1, original, 'amp', changedAmp);
  assert.deepEqual(applyPatchDraft(original, drafts[1]), { ...original, amp: changedAmp });
  drafts = updatePatchDraft(drafts, 1, original, 'amp', amp);
  assert.deepEqual(drafts[1], replacement);
});
