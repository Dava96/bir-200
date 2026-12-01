import { type ChangeEvent, useCallback, useMemo, useState } from 'react';
import { NativeSelect } from '@mantine/core';
import { memoryLabel } from '../bank-file/patch-list/PatchList';
import { selectOrder } from './SettingField';
import styles from './deviceSettings.module.css';

const memoryCount = 128;
const memoryOptions = [
  { value: '0', label: 'Unmapped' },
  ...Array.from({ length: memoryCount }, (_, index) => ({
    value: String(index + 1),
    label: `Memory ${memoryLabel(index + 1)}`,
  })),
];

type Destinations = Partial<Record<`${number}`, number>>;

export function MIDIProgramMap({
  destinations,
  edits,
  disabled,
  onChange,
}: {
  destinations: Destinations | null | undefined;
  edits: Destinations | null;
  disabled: boolean;
  onChange: (program: number, original: number, value: number) => void;
}) {
  const [selectedProgram, setSelectedProgram] = useState<`${number}`>('1');
  const programs = useMemo(
    () =>
      Object.keys(destinations ?? {}).map((value) => ({
        value: value as `${number}`,
        label: `Program ${value}`,
      })),
    [destinations]
  );
  const program =
    destinations?.[selectedProgram] === undefined ? programs[0]?.value : selectedProgram;
  const original = program ? destinations?.[program] : undefined;
  const current = (program ? edits?.[program] : undefined) ?? original;
  const changeProgram = useCallback((event: ChangeEvent<HTMLSelectElement>) => {
    setSelectedProgram(event.currentTarget.value as `${number}`);
  }, []);
  const changeDestination = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => {
      if (program && original !== undefined) {
        onChange(Number(program), original, Number(event.currentTarget.value));
      }
    },
    [onChange, original, program]
  );

  return (
    <section className={styles.group} aria-labelledby="midi-map-title">
      <div className={styles.groupHeading}>
        <h3 id="midi-map-title">MIDI Program Change Map</h3>
        <p className={styles.note}>
          When Receive program changes is enabled, an incoming program number recalls its assigned
          memory. For example, map Program 12 to Memory 042 to recall that patch from a MIDI
          controller.
        </p>
      </div>
      {current === undefined ? (
        <p className={styles.note}>The program change map is unavailable in this backup.</p>
      ) : (
        <div className={styles.fields}>
          <NativeSelect
            inputWrapperOrder={selectOrder}
            label="Program change"
            value={program}
            data={programs}
            onChange={changeProgram}
          />
          <NativeSelect
            inputWrapperOrder={selectOrder}
            label="Destination memory"
            description="Choose Unmapped to leave this program without a destination."
            value={String(current)}
            data={memoryOptions}
            disabled={disabled}
            onChange={changeDestination}
          />
        </div>
      )}
    </section>
  );
}
