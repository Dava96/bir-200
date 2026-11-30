import { step } from '../support.ts';

export const probeInputPreference = async ({ field, probeSelect }) => {
  await probeSelect(field('select', 'Input Preference'));
};

export const inputProfileProbes = [
  [1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10],
].map((profiles) => {
  const name = `Input profiles ${profiles[0]}–${profiles.at(-1)}`;
  return [
    name,
    step(name, async ({ tab, wait, field, select, probeNumber, clean }) => {
      const inputTab = tab('Input');
      inputTab.click();
      await wait(() => inputTab.getAttribute('aria-selected') === 'true', 'Input selected');
      const profile = field('select', 'Setting');
      const original = profile.value;
      for (const index of profiles) {
        await select(profile, `input${index}`);
        clean();
        await probeNumber(`Setting ${index} Level (dB)`, -20, 20);
      }
      await select(profile, original);
    }),
  ];
});
