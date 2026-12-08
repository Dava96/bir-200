export const lcdColumnCount = 16;
export const lcdPhrases = ['why be', 'limited', 'to such', 'a small', 'screen?'] as const;
export const lcdBackground = ['#6b50d7', '#4c34ab'] as const;
export const lcdInk = '#f6f0ff';
export const lcdInverse = '#3a2886';
export const lcdLegends = {
  menu: 'MENU:DELETE',
  enter: 'ENTER:EXECUTE',
  char: 'CHAR',
  cursor: 'CURSOR',
  set: 'Aa0!',
} as const;

export type NameLCDFrame = {
  text: string;
  cursor: number | null;
  from: string;
  direction: -1 | 1;
  roll: number;
};

type Detent = Omit<NameLCDFrame, 'roll'> & {
  start: number;
  duration: number;
  moving: boolean;
};

const detents: Detent[] = [];
let duration = 0;

function step(
  text: string,
  cursor: number | null,
  time: number,
  from = '',
  direction: -1 | 1 = 1,
  moving = false
) {
  detents.push({
    text: text.padEnd(lcdColumnCount, ' '),
    cursor,
    from,
    direction,
    start: duration,
    duration: time,
    moving,
  });
  duration += time;
}

const alphabet = 'abcdefghijklmnopqrstuvwxyz?';
const rollPace = [0.028, 0.024, 0.025, 0.035, 0.058];
step('', 0, 0.21);

for (const phrase of lcdPhrases) {
  let typed = '';
  [...phrase].forEach((char, cursor) => {
    if (char === ' ') {
      typed += char;
      step(typed, cursor, 0.07);
      return;
    }

    const target = alphabet.indexOf(char);
    const leadIn = rollPace.length - 1;
    let previous = ' ';
    rollPace.forEach((time, index) => {
      const position = (target + index - leadIn + alphabet.length) % alphabet.length;
      const glyph = alphabet[position];
      step(typed + glyph, cursor, time, previous, 1, true);
      previous = glyph;
    });
    typed += char;
  });

  step(phrase, phrase.length, phrase === 'screen?' ? 1.55 : 1.05);
  for (let cursor = phrase.length - 1; cursor >= 0; cursor--) {
    const removed = phrase[cursor];
    step(phrase.slice(0, cursor), cursor, 0.046, removed, -1, true);
  }
  step('', 0, 0.08);
}

export const lcdRollSeconds = duration;
export const lcdFadeSeconds = 0.45;

export function introLCDFrameAt(seconds: number): NameLCDFrame {
  let lower = 0;
  let upper = detents.length - 1;
  while (lower < upper) {
    const pivot = Math.ceil((lower + upper) / 2);
    if (detents[pivot].start <= seconds) lower = pivot;
    else upper = pivot - 1;
  }

  const { moving, start, duration: hold, ...state } = detents[lower];
  const roll = moving ? Math.max(0, Math.min(1, (seconds - start) / (hold * 0.62))) : 1;
  return { ...state, roll };
}
