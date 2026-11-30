export const probeOutputSelect = async ({ field, select, flip, check, dirty, probeSelect }) => {
  const link = field('[role="switch"]', 'A/B Link');
  const outputA = field('select', 'Output A Type');
  const outputB = field('select', 'Output B Type');
  const originalLink = link.checked;
  const originalA = outputA.value;
  const originalB = outputB.value;
  check(outputB.disabled, originalLink, 'Output B availability follows link');
  if (originalLink) {
    await flip(link);
  }
  await probeSelect(outputB);
  await select(outputB, originalB === '10' ? '0' : '10');
  dirty();
  const editedB = outputB.value;
  await flip(link);
  check(outputB.disabled, true, 'linked Output B disabled');
  await probeSelect(outputA);
  await select(outputA, originalA === '10' ? '0' : '10');
  await flip(link);
  check(outputB.value, editedB, 'unlinked Output B restores its independent draft');
  await select(outputA, originalA);
  await select(outputB, originalB);
  if (originalLink) {
    await flip(link);
  }
};
