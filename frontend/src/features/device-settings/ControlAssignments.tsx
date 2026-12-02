import { type ChangeEvent, useCallback, useMemo } from 'react';
import { NativeSelect } from '@mantine/core';
import type {
  DeviceSettingsField,
  DeviceSettingsGroup,
  PatchView,
} from '../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import { memoryLabel } from '../bank-file/patch-list/PatchList';
import type { ListedPatch } from '../bank-file/patchEdits';
import { selectOrder, SettingField } from './SettingField';
import styles from './deviceSettings.module.css';

export const controlTabs = [
  {
    id: 'down-up',
    title: 'Down and Up Footswitches',
    groups: ['down', 'up'],
    description: 'Assign an action to each built-in footswitch.',
  },
  {
    id: 'ctl',
    title: 'External Footswitches',
    groups: ['ctl1', 'ctl2'],
    description: 'Assign actions to footswitches connected to the control jack.',
  },
  {
    id: 'exp',
    title: 'Expression Pedal',
    groups: ['exp'],
    description: 'Choose what a connected expression pedal controls and set its range.',
  },
];

const memorySource = 0;
type Values = Record<string, number | undefined>;

const sourceDescription =
  'Memory uses the selected patch’s assignment. System shares one assignment across all patches.';

const footswitchDescriptions: Record<string, string> = {
  Function: 'Choose what happens when you press this footswitch.',
  Memory: 'Step to the previous or next memory, or recall a specific memory.',
  Solo: 'Toggle changes the solo state on each press. Momentary activates solo while held.',
  EQ: 'Choose which equalizer channels the footswitch turns on or off.',
};

function assignmentDescription(key: string, group: string) {
  if (group === 'exp') {
    if (key === 'expFunction') {
      return 'Set the parameter the pedal adjusts, such as amplifier gain or effects loop return level.';
    }
    return key.endsWith('Minimum')
      ? 'Value with the pedal heel down.'
      : 'Value with the pedal toe down.';
  }
  return footswitchDescriptions[key.slice(group.length)];
}

function sourceField(group: DeviceSettingsGroup) {
  return group.fields?.find(({ key }) => key === `${group.id}Preference`);
}

function fieldValue(field: DeviceSettingsField | undefined, values: Values | null) {
  return field ? (values?.[field.key] ?? (field.unavailable ? undefined : field.value)) : undefined;
}

export type MemoryAssignmentEditor = {
  patches: ListedPatch[];
  selected: ListedPatch | undefined;
  selectPatch: (memory: number) => void;
  view: PatchView | null;
  patchError: string | null;
  loadingPatch: boolean;
};

export function ControlAssignments({
  groups,
  groupIds,
  description,
  patchEditor,
  pending,
  disabled,
  values,
  onSystemChange,
  onMemoryChange,
}: {
  groups: DeviceSettingsGroup[] | null | undefined;
  groupIds: string[];
  description: string;
  patchEditor: MemoryAssignmentEditor;
  pending: boolean;
  disabled: boolean;
  values: Values | null;
  onSystemChange: (key: string, original: number, value: number) => void;
  onMemoryChange: (key: string, value: number) => void;
}) {
  const { patches, selected, selectPatch, view, patchError, loadingPatch } = patchEditor;
  const assignedGroups = groups?.filter(({ id }) => groupIds.includes(id)) ?? [];
  const usesMemory = assignedGroups.some(
    (group) => fieldValue(sourceField(group), values) === memorySource
  );
  const memoryOptions = useMemo(
    () =>
      patches.map(({ slot, memory, name }) => ({
        value: String(memory),
        label: name ? `${memoryLabel(slot)} · ${name}` : memoryLabel(slot),
      })),
    [patches]
  );
  const changeMemory = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => {
      selectPatch(Number(event.currentTarget.value));
    },
    [selectPatch]
  );
  const changeMemoryField = useCallback(
    (key: string, _original: number, value: number) => {
      onMemoryChange(key, value);
    },
    [onMemoryChange]
  );

  if (assignedGroups.length === 0) {
    return <p className={styles.note}>These assignments are unavailable in this backup.</p>;
  }

  return (
    <>
      <p className={styles.note}>{description}</p>
      {usesMemory && selected ? (
        <NativeSelect
          inputWrapperOrder={selectOrder}
          label="Memory to edit"
          description="Select the patch for controls set to Memory."
          value={String(selected.memory)}
          data={memoryOptions}
          disabled={pending}
          onChange={changeMemory}
        />
      ) : null}
      {assignedGroups.map((group) => {
        const source = sourceField(group);
        const sourceValue = fieldValue(source, values);
        const perMemory = sourceValue === memorySource;
        function assignmentValue(field: DeviceSettingsField | undefined) {
          if (sourceValue === undefined || !field) {
            return undefined;
          }
          return perMemory ? view?.controls?.[field.key] : fieldValue(field, values);
        }
        const fields = group.fields ?? [];
        const functionField = fields.find(({ key }) => key === `${group.id}Function`);
        const functionValue = assignmentValue(functionField);
        const heading = `device-section-${group.id}`;
        return (
          <section className={styles.group} key={group.id} aria-labelledby={heading}>
            <h3 id={heading}>{group.title}</h3>
            <div className={styles.fields}>
              {source && sourceValue !== undefined ? (
                <SettingField
                  field={source}
                  value={sourceValue}
                  description={sourceDescription}
                  disabled={disabled}
                  onFieldChange={onSystemChange}
                />
              ) : null}
              {fields.map((field) => {
                const { visibleWhen } = field;
                const dependency = visibleWhen && fields.find(({ key }) => key === visibleWhen.key);
                if (
                  field === source ||
                  (visibleWhen && visibleWhen.value !== assignmentValue(dependency ?? undefined))
                ) {
                  return null;
                }
                const value = assignmentValue(field);
                return value === undefined ? null : (
                  <SettingField
                    key={`${field.key}-${perMemory ? selected?.memory : 'system'}`}
                    field={field}
                    value={value}
                    description={assignmentDescription(field.key, group.id)}
                    disabled={disabled}
                    onFieldChange={perMemory ? changeMemoryField : onSystemChange}
                  />
                );
              })}
            </div>
            {sourceValue === undefined ? (
              <output className={styles.note}>
                The settings source is unreadable. This assignment cannot be edited.
              </output>
            ) : functionValue === undefined ? (
              <output className={styles.note}>
                {perMemory && selected
                  ? (patchError ??
                    (loadingPatch
                      ? 'Loading memory settings…'
                      : 'This memory has no readable assignment.'))
                  : 'This assignment is unavailable in the backup.'}
              </output>
            ) : null}
          </section>
        );
      })}
    </>
  );
}
