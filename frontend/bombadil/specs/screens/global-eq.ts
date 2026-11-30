export const probeEQLink = async ({ field, panel, flip, check, dirty, settle }) => {
  const link = field('[role="switch"]', 'EQ A/B Link');
  const originalLink = link.checked;
  if (originalLink) {
    await flip(link);
  }
  const channel = async (name) => {
    field('input[type="radio"]', `Channel ${name}`).labels[0].click();
    await settle();
    check(
      panel().querySelector('h3').textContent.trim(),
      `Global EQ ${name}`,
      'EQ channel heading'
    );
  };
  await channel('B');
  const originalB = field('[role="switch"]', 'Equalizer').checked;
  await flip(field('[role="switch"]', 'Equalizer'));
  dirty();
  const graphic = field('input[type="radio"]', 'Graphic');
  const originalGraphic = graphic.checked;
  const chooseMode = async (name) => {
    field('input[type="radio"]', name).labels[0].click();
    await settle();
    check(field('input[type="radio"]', name).checked, true, 'EQ mode');
  };
  await chooseMode(originalGraphic ? 'Parametric' : 'Graphic');
  await channel('A');
  const originalA = field('[role="switch"]', 'Equalizer').checked;
  await channel('B');
  check(
    field('[role="switch"]', 'Equalizer').checked,
    !originalB,
    'EQ B draft survives channel switch'
  );
  check(
    field('input[type="radio"]', 'Graphic').checked,
    !originalGraphic,
    'EQ B mode draft survives channel switch'
  );
  await chooseMode(originalGraphic ? 'Graphic' : 'Parametric');
  await flip(field('[role="switch"]', 'Equalizer'));
  await channel('A');
  check(field('[role="switch"]', 'Equalizer').checked, originalA, 'EQ A unaffected by B edits');
  await flip(field('[role="switch"]', 'Equalizer'));
  dirty();
  await flip(field('[role="switch"]', 'Equalizer'));
  await flip(link);
  check(panel().querySelector('h3').textContent.trim(), 'Global EQ A/B', 'linked EQ heading');
  if (!originalLink) {
    await flip(link);
  }
};

export const eqProbes = [
  {
    name: 'Parametric gains',
    mode: 'Parametric',
    gains: ['Low gain', 'Low-mid gain', 'High-mid gain', 'High gain', 'Level'],
  },
  { name: 'Low-mid filter', mode: 'Parametric', choices: ['Low-mid frequency', 'Low-mid Q'] },
  { name: 'High-mid filter', mode: 'Parametric', choices: ['High-mid frequency', 'High-mid Q'] },
  {
    name: 'Graphic low bands',
    mode: 'Graphic',
    gains: ['31.5 Hz', '63 Hz', '125 Hz', '250 Hz', '500 Hz'],
  },
  {
    name: 'Graphic high bands and level',
    mode: 'Graphic',
    gains: ['1 kHz', '2 kHz', '4 kHz', '8 kHz', '16 kHz', 'Level'],
  },
];

export function eqProbe(channel, { mode, gains = [], choices = [] }) {
  return async ({ tab, wait, field, flip, probeNumber, probeCombobox, clean }) => {
    const eqTab = tab('Global EQ');
    eqTab.click();
    await wait(() => eqTab.getAttribute('aria-selected') === 'true', 'Global EQ selected');
    const link = field('[role="switch"]', 'EQ A/B Link');
    const linked = link.checked;
    if (linked) {
      await flip(link);
    }
    async function radio(label) {
      const input = field('input[type="radio"]', label);
      input.labels[0].click();
      await wait(() => input.checked, `${label} selected`);
    }
    await radio(`Channel ${channel}`);
    const originalMode = field('input[type="radio"]', 'Graphic').checked ? 'Graphic' : 'Parametric';
    await radio(mode);
    for (const control of gains) {
      await probeNumber(`${control} (dB) value`, -20, 20);
    }
    for (const control of choices) {
      await probeCombobox(control);
    }
    await radio(originalMode);
    if (linked) {
      await flip(link);
    }
    clean();
  };
}
