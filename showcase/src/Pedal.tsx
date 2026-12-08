import { useState } from 'react';
import { MathUtils } from 'three';
import type { Workflow } from './Editor';
import type { PedalKey } from './pedalModel';
import { PedalScene } from './PedalScene';

type Screen = 'play' | 'menu' | 'memory' | 'cabinet' | 'write' | 'target' | 'name';
type Knob = 'amp' | 'cabinet' | 'ambience' | 'memory';
type Key = Knob | 'menu' | 'exit';
const names = ['112 NATURAL', '212 TWIN', '412 BRIT'];
const characterSets = [
  ' ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  ' abcdefghijklmnopqrstuvwxyz',
  ' 0123456789',
  ' -_!?+',
];
const rotateWithin = (value: number, direction: number, length: number) =>
  (value + direction + length) % length;

type CabinetCue =
  | { step: number; hint: string; key: Key; action: 'press' }
  | { step: number; hint: string; key: Knob; action: 'turn' }
  | { hint: string; action: 'done' };

function cabinetCue(
  screen: Screen,
  linked: boolean,
  side: number,
  split: boolean
): CabinetCue | undefined {
  if (screen === 'play' || screen === 'memory') {
    return {
      step: 1,
      key: 'cabinet',
      action: 'press',
      hint: 'Press the highlighted Cabinet control.',
    };
  }
  if (screen === 'menu') {
    return {
      step: 1,
      key: 'amp',
      action: 'press',
      hint: 'Press Amp under Memory, then press Cabinet.',
    };
  }
  if (screen !== 'cabinet') return undefined;
  if (linked) {
    return {
      step: 2,
      key: 'amp',
      action: 'turn',
      hint: 'Turn the Amp knob to switch A/B Link off. Use the highlighted + below or click the knob.',
    };
  }
  if (split) return { action: 'done', hint: 'Cabinet A and Cabinet B now use different IRs.' };
  if (side === 0) {
    return {
      step: 3,
      key: 'memory',
      action: 'turn',
      hint: 'Choose Switch to Cab B below or click the highlighted Memory knob.',
    };
  }
  return {
    step: 4,
    key: 'cabinet',
    action: 'turn',
    hint: 'Turn the Cabinet knob to choose a different IR. Use the highlighted + below or click the knob.',
  };
}

export function Pedal({ workflow }: { workflow: Workflow }) {
  const [screen, setScreen] = useState<Screen>('play');
  const [linked, setLinked] = useState(true);
  const [stereo, setStereo] = useState(true);
  const [side, setSide] = useState(0);
  const [cabinets, setCabinets] = useState([0, 0]);
  const [name, setName] = useState('Studio Clean');
  const [characters, setCharacters] = useState(name.padEnd(16, ' '));
  const [index, setIndex] = useState(0);
  const [set, setSet] = useState(0);
  const [slot, setSlot] = useState(1);
  const [savedSlot, setSavedSlot] = useState(1);
  const [turns, setTurns] = useState<Partial<Record<PedalKey, number>>>({});

  function push(key: Key) {
    if (key === 'exit') {
      const parent: Record<Screen, Screen> = {
        play: 'play',
        menu: 'play',
        memory: 'menu',
        cabinet: 'memory',
        write: 'play',
        target: 'write',
        name: 'target',
      };
      setScreen(parent[screen]);
    } else if (key === 'menu') {
      if (screen === 'name') {
        setCharacters((value) => value.slice(0, index) + value.slice(index + 1) + ' ');
      } else {
        setScreen('menu');
      }
    } else if (screen === 'play' && key === 'cabinet') {
      setSide(0);
      setScreen('cabinet');
    } else if (screen === 'menu' && key === 'amp') {
      setScreen('memory');
    } else if (screen === 'memory' && key === 'cabinet') {
      setSide(0);
      setScreen('cabinet');
    } else if (screen === 'cabinet' && key === 'memory' && !linked) {
      setSide((value) => 1 - value);
    } else if (screen === 'write' && key === 'amp') {
      setSlot(savedSlot);
      setScreen('target');
    } else if (screen === 'target' && key === 'memory') {
      setCharacters(name.padEnd(16, ' '));
      setIndex(0);
      setSet(0);
      setScreen('name');
    } else if (screen === 'name' && key === 'memory') {
      setName(characters.trimEnd() || 'Unnamed');
      setSavedSlot(slot);
      setScreen('play');
    }
  }

  function turn(key: Knob, direction: number) {
    setTurns((previous) => ({ ...previous, [key]: (previous[key] ?? 0) + direction }));
    if (screen === 'cabinet') {
      if (key === 'amp') {
        if (!linked) setSide(0);
        setLinked((value) => !value);
      } else if (key === 'memory' && !linked) {
        setSide((value) => 1 - value);
      } else if (key === 'cabinet') {
        setCabinets((value) =>
          value.map((cabinet, channel) =>
            channel === side ? rotateWithin(cabinet, direction, names.length) : cabinet
          )
        );
      } else if (key === 'ambience') {
        setStereo((value) => !value);
      }
    } else if (screen === 'target' && key === 'amp') {
      setSlot((value) => rotateWithin(value - 1, direction, 128) + 1);
    } else if (screen === 'name') {
      if (key === 'amp') {
        const alphabet = characterSets[set];
        setCharacters((value) => {
          const current = Math.max(0, alphabet.indexOf(value[index]));
          return (
            value.slice(0, index) +
            alphabet[rotateWithin(current, direction, alphabet.length)] +
            value.slice(index + 1)
          );
        });
      } else if (key === 'cabinet') {
        setIndex((value) => MathUtils.clamp(value + direction, 0, 15));
      } else if (key === 'ambience') {
        setSet((value) => rotateWithin(value, direction, characterSets.length));
      }
    }
  }

  const memoryNumber = (memory: number) => String(memory).padStart(3, '0');
  let title: string;
  let body;
  let soft: string;
  if (screen === 'cabinet') {
    title = 'CABINET ' + (linked ? 'A/B' : side ? 'B' : 'A');
    body = (linked ? 'ON' : 'OFF') + ' · ' + names[cabinets[side]];
    soft = 'A/B LINK   CAB TYPE   OUT MODE';
  } else if (screen === 'name') {
    title = 'WRITE / MEMORY NAME';
    body = characters;
    soft = 'CHAR       CURSOR        Aa0!';
  } else {
    const pages = {
      play: [
        'IR-200 / MEMORY',
        memoryNumber(savedSlot) + ' ' + name,
        stereo ? 'CABINET OUTPUT · STEREO' : 'CABINET OUTPUT · MONO MIX',
      ],
      menu: ['MENU', 'MEMORY', 'MEMORY   CONTROL    GLOBAL'],
      memory: ['MENU > MEMORY', 'CABINET', 'AMP       CABINET      EQ'],
      write: ['WRITE UTILITY', 'WRITE', 'WRITE   EXCHANGE   INITIALIZE'],
      target: ['WRITE / TARGET', memoryNumber(slot) + ' ' + name, 'TARGET          ENTER → NAME'],
    };
    [title, body, soft] = pages[screen];
  }

  const controls: { name: Key; label: string }[] = [
    { name: 'memory', label: 'Memory / Enter' },
    { name: 'amp', label: 'Amp' },
    { name: 'cabinet', label: 'Cabinet' },
    { name: 'menu', label: 'Menu' },
    { name: 'exit', label: 'Exit' },
  ];
  const turnControl: { knob: Knob; label: string }[] =
    screen === 'cabinet'
      ? [
          { knob: 'amp', label: 'A/B link' },
          { knob: 'cabinet', label: 'Cab type' },
          { knob: 'ambience', label: 'Output' },
          ...(!linked ? [{ knob: 'memory' as const, label: 'Cab A/B' }] : []),
        ]
      : screen === 'name'
        ? [
            { knob: 'amp', label: 'Character' },
            { knob: 'cabinet', label: 'Cursor' },
            { knob: 'ambience', label: 'Aa0!' },
          ]
        : screen === 'target'
          ? [{ knob: 'amp', label: 'Target' }]
          : [];
  const hint =
    screen === 'play' && workflow === 'sharing'
      ? 'Choose MENU + EXIT to open Write Utility and rename the memory.'
      : screen === 'play'
        ? 'Press CABINET to open the cabinet menu.'
        : screen === 'cabinet'
          ? linked
            ? 'Turn A/B link off to edit each cabinet separately.'
            : 'Use Cab A/B to switch sides, then turn Cab type.'
          : screen === 'write'
            ? 'Press AMP under WRITE.'
            : screen === 'target'
              ? 'Turn Target to select a slot, then press MEMORY.'
              : screen === 'name'
                ? 'Turn Character to select a letter. MENU deletes it and MEMORY saves the name.'
                : screen === 'menu'
                  ? 'Press AMP under MEMORY.'
                  : 'Press CABINET.';

  const defaultHighlight: Key =
    screen === 'play'
      ? workflow === 'sharing'
        ? 'menu'
        : 'cabinet'
      : screen === 'cabinet' || screen === 'write' || screen === 'menu'
        ? 'amp'
        : screen === 'memory'
          ? 'cabinet'
          : 'memory';
  const cue =
    workflow === 'cabinets'
      ? cabinetCue(screen, linked, side, cabinets[0] !== cabinets[1])
      : undefined;
  const highlightedControl = cue ? (cue.action === 'done' ? undefined : cue.key) : defaultHighlight;

  function usePedalControl(key: Key) {
    if (cue?.action === 'turn' && cue.key === key) {
      turn(cue.key, 1);
    } else {
      push(key);
    }
  }

  return (
    <div className="pedal-demo">
      <div className="pedal-view">
        <PedalScene
          display={{
            heading: title,
            line: body,
            footer: soft,
            cursor: screen === 'name' ? index : undefined,
          }}
          onPress={usePedalControl}
          highlight={highlightedControl}
          turns={turns}
          interactive
        />
      </div>
      <div className="pedal-instructions">
        <p role="status">
          <span className="pedal-current">
            {title} / {String(body).trimEnd()}
          </span>
          {cue ? (
            <strong className="pedal-step">
              {cue.action === 'done' ? 'Done' : `Step ${cue.step} of 4`}
            </strong>
          ) : null}
          {cue?.hint ?? hint}
        </p>
        <div className="pedal-keys pedal-press" role="group" aria-label="Press a pedal control">
          {controls.map(({ name, label }) => (
            <button
              type="button"
              key={name}
              aria-label={`Press ${label}`}
              data-highlight={
                (cue?.action === 'press' ? cue.key === name : !cue && defaultHighlight === name) ||
                undefined
              }
              onClick={() => push(name)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="pedal-keys pedal-shortcuts">
          <button type="button" onClick={() => setScreen('write')}>
            MENU + EXIT
          </button>
          {screen === 'cabinet' && !linked ? (
            <button
              type="button"
              data-highlight={(cue?.action === 'turn' && cue.key === 'memory') || undefined}
              onClick={() => push('memory')}
            >
              Switch to Cab {side === 0 ? 'B' : 'A'}
            </button>
          ) : null}
        </div>
        <div className="encoder-grid">
          {turnControl.map(({ knob, label }) => (
            <div key={knob} className="encoder" role="group" aria-label={label}>
              <span>{label}</span>
              <button
                type="button"
                aria-label={`Turn ${label} left`}
                onClick={() => turn(knob, -1)}
              >
                −
              </button>
              <button
                type="button"
                aria-label={`Turn ${label} right`}
                data-highlight={
                  (cue?.action === 'turn' && cue.key === knob && knob !== 'memory') || undefined
                }
                onClick={() => turn(knob, 1)}
              >
                +
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
