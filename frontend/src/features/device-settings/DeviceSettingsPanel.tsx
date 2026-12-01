import { type ChangeEvent, useCallback, useMemo, useState } from 'react';
import {
  Button,
  NativeSelect,
  type NativeSelectProps,
  SegmentedControl,
  Switch,
  Tabs,
} from '@mantine/core';
import type {
  DeviceSettingsEdit,
  DeviceSettingsField,
  DeviceSettingsGroup,
  EQSettings,
  Summary,
} from '../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import { BoundedNumberInput } from '../../components/BoundedNumberInput';
import { EQEditor } from '../bank-file/signal-chain/SignalInspector';
import styles from './deviceSettings.module.css';

type Props = {
  bank: Summary | null;
  backupRevision: number;
  draft: DeviceSettingsEdit;
  disabled: boolean;
  opening: boolean;
  openFile: () => void;
  onFieldChange: (key: string, original: number, value: number) => void;
  onEQChange: (value: EQSettings) => void;
};

const eqChannels = [
  { value: 'a', label: 'Channel A' },
  { value: 'b', label: 'Channel B' },
];

const selectOrder: NativeSelectProps['inputWrapperOrder'] = [
  'label',
  'input',
  'description',
  'error',
];

const fieldDescriptions: Record<string, string> = {
  inputPreference:
    'Memory uses the input setting selected by each patch. Settings 1–10 apply the same profile to all patches.',
  autoOff: 'The 20-minute option requires pedal firmware 1.10 or later.',
  usbMode: 'Vendor uses the BOSS driver on Windows or macOS. Generic is for iOS.',
  vendorDryOut: 'Unprocessed guitar sent to the computer.',
  vendorEffectsIn: 'Computer audio sent into the IR-200 effects.',
  vendorEffectsOut: 'Processed guitar sent to the computer.',
  genericEffectsOut: 'Processed guitar sent to the computer.',
  vendorMixIn: 'Computer audio mixed into the output.',
  genericMixIn: 'Computer audio mixed into the output.',
  vendorLoopbackLevel: 'Amount of computer audio sent back to the computer.',
  genericLoopbackLevel: 'Amount of computer audio sent back to the computer.',
};

const groupDescriptions: Record<string, string> = {
  output:
    'Choose the type for your connection. Combo Amp 1 is for one speaker and Combo Amp 2 is for two.',
  memory: 'Sets the range of memories you can select on the pedal.',
  expression: 'Carries the expression pedal’s current value over when you switch memories.',
  modules: 'Turn the amp, cabinet, and ambience blocks on or off across all memories.',
};

function settingsTabs(groups: DeviceSettingsGroup[]) {
  const tabs = new Map<string, { id: string; title: string; groups: DeviceSettingsGroup[] }>();
  for (const group of groups) {
    const id = group.id.startsWith('usb-') ? 'usb' : group.id;
    const title =
      id === 'usb'
        ? 'USB'
        : id === 'expression'
          ? 'EXP Hold'
          : id === 'modules'
            ? 'Modules'
            : group.title;
    const tab = tabs.get(id);
    if (tab) {
      tab.groups.push(group);
    } else {
      tabs.set(id, { id, title, groups: [group] });
    }
  }
  return [...tabs.values()];
}

function SettingField({
  field,
  value,
  disabled,
  onFieldChange,
}: {
  field: DeviceSettingsField;
  value: number;
  disabled: boolean;
  onFieldChange: Props['onFieldChange'];
}) {
  const { key, value: original, choices } = field;
  const data = useMemo(
    () => choices?.map(({ value, label }) => ({ value: String(value), label })),
    [choices]
  );
  const onChange = useCallback(
    (value: number) => onFieldChange(key, original, value),
    [onFieldChange, key, original]
  );
  const changeToggle = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => onChange(Number(event.currentTarget.checked)),
    [onChange]
  );
  const changeChoice = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => onChange(Number(event.currentTarget.value)),
    [onChange]
  );
  if (field.toggle) {
    return (
      <Switch
        label={field.label}
        checked={Boolean(value)}
        disabled={disabled}
        onChange={changeToggle}
      />
    );
  }
  if (data?.length) {
    return (
      <NativeSelect
        inputWrapperOrder={selectOrder}
        label={field.label}
        description={fieldDescriptions[field.key]}
        value={String(value)}
        data={data}
        disabled={disabled}
        onChange={changeChoice}
      />
    );
  }
  return (
    <BoundedNumberInput
      label={field.label}
      description={fieldDescriptions[field.key]}
      value={value}
      min={field.min}
      max={field.max}
      disabled={disabled}
      onChange={onChange}
    />
  );
}

export function DeviceSettingsPanel({
  bank,
  backupRevision,
  draft,
  disabled,
  opening,
  openFile,
  onFieldChange,
  onEQChange,
}: Props) {
  const [eqChannel, setEQChannel] = useState('a');
  const [selectedTab, setSelectedTab] = useState<string | null>(null);
  const [selectedProfile, setSelectedProfile] = useState('');
  const settings = bank?.deviceSettings;
  const eq = draft.eq ?? settings?.eq;
  const channel = eq?.linked || eqChannel === 'a' ? 'a' : 'b';
  const groups = settings?.groups ?? [];
  const tabs = settingsTabs(groups);
  const activeTab = tabs.some((tab) => tab.id === selectedTab) ? selectedTab : tabs[0]?.id;
  const input = groups.find((group) => group.id === 'input');
  const inputFields = input?.fields;
  const profileFields = useMemo(
    () => inputFields?.filter((field) => field.key !== 'inputPreference') ?? [],
    [inputFields]
  );
  const profileChoices = useMemo(
    () =>
      profileFields.map((field) => ({
        value: field.key,
        label: field.label.replace(' Level (dB)', ''),
      })),
    [profileFields]
  );
  const changeProfile = useCallback((event: ChangeEvent<HTMLSelectElement>) => {
    setSelectedProfile(event.currentTarget.value);
  }, []);
  const profile = profileFields.find((field) => field.key === selectedProfile) ?? profileFields[0];
  const output = groups.find((group) => group.id === 'output');
  const outputLink =
    draft.values?.outputsLinked ??
    output?.fields?.find((field) => field.key === 'outputsLinked')?.value;

  function renderFields(fields: DeviceSettingsField[] | null) {
    return fields?.map((field) => (
      <SettingField
        key={field.key}
        field={field}
        value={draft.values?.[field.key] ?? field.value}
        disabled={disabled || (field.key === 'outputB' && Boolean(outputLink))}
        onFieldChange={onFieldChange}
      />
    ));
  }

  function renderGroup(group: DeviceSettingsGroup) {
    if (group.id === 'eq' && eq && bank) {
      return (
        <div className={styles.group} key={group.id}>
          {!eq.linked ? (
            <SegmentedControl
              role="radiogroup"
              aria-label="Global EQ channel"
              value={channel}
              onChange={setEQChannel}
              data={eqChannels}
            />
          ) : null}
          <EQEditor
            titlePrefix={group.title}
            value={eq}
            channel={channel}
            options={bank.signal}
            disabled={disabled}
            onChange={onEQChange}
          />
        </div>
      );
    }
    return (
      <section
        className={styles.group}
        key={group.id}
        aria-labelledby={`device-section-${group.id}`}
      >
        <div className={styles.groupHeading}>
          <h3 id={`device-section-${group.id}`}>{group.title}</h3>
          {groupDescriptions[group.id] ? (
            <p className={styles.note}>{groupDescriptions[group.id]}</p>
          ) : null}
        </div>
        <div className={styles.fields}>
          {group === input && profile ? (
            <>
              {renderFields(group.fields?.filter((field) => field.key === 'inputPreference') ?? [])}
              <NativeSelect
                inputWrapperOrder={selectOrder}
                label="Setting"
                description="Select the input profile whose level you want to edit."
                value={profile.key}
                data={profileChoices}
                onChange={changeProfile}
              />
              {renderFields([profile])}
            </>
          ) : (
            renderFields(group.fields)
          )}
        </div>
        {group === output && outputLink ? (
          <p className={styles.note}>Linked outputs use Output A’s type.</p>
        ) : null}
      </section>
    );
  }

  return (
    <section className={styles.screen} aria-labelledby="device-settings-title">
      <header className={styles.header}>
        <h2 id="device-settings-title">Device Settings</h2>
        {bank ? <p>Global settings stored in {bank.name}</p> : null}
      </header>
      {bank && tabs.length > 0 ? (
        <Tabs className={styles.tabs} value={activeTab} onChange={setSelectedTab} variant="pills">
          <Tabs.List className={styles.tabList} aria-label="Device settings sections">
            {tabs.map((tab) => (
              <Tabs.Tab className={styles.tab} key={tab.id} value={tab.id}>
                {tab.title}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          {tabs.map((tab) => (
            <Tabs.Panel className={styles.tabPanel} key={tab.id} value={tab.id} tabIndex={0}>
              <div className={styles.groups} key={backupRevision}>
                {tab.groups.map(renderGroup)}
              </div>
            </Tabs.Panel>
          ))}
        </Tabs>
      ) : bank ? (
        <p className={styles.empty}>This backup has no supported device settings.</p>
      ) : (
        <div className={styles.empty}>
          <p>Open an IR-200 backup to view and edit its global settings.</p>
          <Button variant="default" onClick={openFile} loading={opening}>
            Open .alb backup
          </Button>
        </div>
      )}
    </section>
  );
}
