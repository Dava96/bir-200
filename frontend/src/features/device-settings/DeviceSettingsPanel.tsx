import { type ChangeEvent, useCallback, useMemo, useState } from 'react';
import { Button, NativeSelect, SegmentedControl, Tabs } from '@mantine/core';
import type {
  DeviceSettingsEdit,
  DeviceSettingsField,
  DeviceSettingsGroup,
  EQSettings,
  Summary,
} from '../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import { EQEditor } from '../bank-file/signal-chain/SignalInspector';
import type { useBankFileSession } from '../bank-file/useBankFileSession';
import { ControlAssignments, controlTabs } from './ControlAssignments';
import { MIDIProgramMap } from './MIDIProgramMap';
import { selectOrder, SettingField } from './SettingField';
import styles from './deviceSettings.module.css';

type Props = {
  bank: Summary | null;
  backupRevision: number;
  draft: DeviceSettingsEdit;
  disabled: boolean;
  opening: boolean;
  patchEditor: ReturnType<typeof useBankFileSession>['patchEditor'];
  onMemoryControlChange: (key: string, value: number) => void;
  onMIDIMapChange: (program: number, original: number, value: number) => void;
  openFile: () => void;
  onFieldChange: (key: string, original: number, value: number) => void;
  onEQChange: (value: EQSettings) => void;
};

const eqChannels = [
  { value: 'a', label: 'Channel A' },
  { value: 'b', label: 'Channel B' },
];

const fieldDescriptions: Record<string, string> = {
  inputPreference:
    'Memory uses the input setting selected by each patch. Settings 1–10 apply the same profile to all patches.',
  midiReceiveChannel: 'Match the sending device’s channel. Off disables incoming MIDI messages.',
  midiTransmitChannel: 'Choose an output channel or use the same one as Receive channel.',
  midiPCIn: 'Allow an external MIDI device to recall memories through the program change map.',
  midiPCOut: 'Send program changes to connected MIDI devices.',
  midiCCIn: 'Allow incoming control changes to operate the assigned controls.',
  midiCCOut: 'Send control changes to connected MIDI devices.',
  midiThru: 'Forward messages received at MIDI In to USB, MIDI Out, or both.',
  usbThru: 'Forward messages received over USB to MIDI Out, USB, or both.',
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
  'midi-cc':
    'Match each control change number to the one sent by your controller. Off clears that assignment.',
  modules: 'Turn the amp, cabinet, and ambience blocks on or off across all memories.',
};

function settingsTabs(groups: DeviceSettingsGroup[]) {
  const tabs = new Map<string, { id: string; title: string; groups: DeviceSettingsGroup[] }>();
  for (const group of groups) {
    if (controlTabs.some(({ groups }) => groups.includes(group.id))) {
      continue;
    }
    const id = group.id.startsWith('usb-') ? 'usb' : group.id === 'midi-cc' ? 'midi' : group.id;
    const title =
      id === 'usb'
        ? 'USB'
        : id === 'expression'
          ? 'Expression Pedal Hold'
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
  const midi = tabs.get('midi');
  tabs.delete('midi');
  return [
    ...tabs.values(),
    ...controlTabs.map(({ id, title }) => ({ id, title, groups: [] })),
    { id: 'midi', title: 'MIDI Settings', groups: midi?.groups ?? [] },
    { id: 'midi-pc-map', title: 'MIDI Program Change Map', groups: [] },
  ];
}

export function DeviceSettingsPanel({
  bank,
  backupRevision,
  draft,
  disabled,
  opening,
  patchEditor,
  onMemoryControlChange,
  onMIDIMapChange,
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
  const groups = settings?.groups;
  const tabs = useMemo(() => settingsTabs(groups ?? []), [groups]);
  const activeTab = tabs.some((tab) => tab.id === selectedTab) ? selectedTab : tabs[0]?.id;
  const activeControlTab = controlTabs.find(({ id }) => id === activeTab);
  const sectionOptions = useMemo(
    () => tabs.map(({ id, title }) => ({ value: id, label: title })),
    [tabs]
  );
  const changeSection = useCallback((event: ChangeEvent<HTMLSelectElement>) => {
    setSelectedTab(event.currentTarget.value);
  }, []);
  const input = groups?.find((group) => group.id === 'input');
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
  const output = groups?.find((group) => group.id === 'output');
  const outputLink =
    draft.values?.outputsLinked ??
    output?.fields?.find((field) => field.key === 'outputsLinked')?.value;

  function renderFields(fields: DeviceSettingsField[] | null) {
    return fields?.map((field) => (
      <SettingField
        key={field.key}
        field={field}
        value={draft.values?.[field.key] ?? field.value}
        description={fieldDescriptions[field.key]}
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
        {bank ? <p>Settings stored in {bank.name}</p> : null}
      </header>
      {bank ? (
        <Tabs
          className={styles.tabs}
          value={activeTab}
          onChange={setSelectedTab}
          variant="pills"
          orientation="vertical"
        >
          <NativeSelect
            className={styles.sectionPicker}
            label="Device settings section"
            value={activeTab ?? ''}
            data={sectionOptions}
            onChange={changeSection}
          />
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
                {activeControlTab?.id === tab.id ? (
                  <ControlAssignments
                    groups={groups}
                    groupIds={activeControlTab.groups}
                    description={activeControlTab.description}
                    patchEditor={patchEditor}
                    disabled={disabled}
                    values={draft.values}
                    onSystemChange={onFieldChange}
                    onMemoryChange={onMemoryControlChange}
                  />
                ) : tab.id === 'midi-pc-map' ? (
                  <MIDIProgramMap
                    destinations={settings?.midiMap}
                    edits={draft.midiMap}
                    disabled={disabled}
                    onChange={onMIDIMapChange}
                  />
                ) : tab.id === 'midi' && tab.groups.length === 0 ? (
                  <p className={styles.note}>MIDI settings are unavailable in this backup.</p>
                ) : (
                  tab.groups.map(renderGroup)
                )}
              </div>
            </Tabs.Panel>
          ))}
        </Tabs>
      ) : (
        <div className={styles.empty}>
          <p>Open an IR-200 backup to view and edit its device settings.</p>
          <Button variant="default" onClick={openFile} loading={opening}>
            Open .alb backup
          </Button>
        </div>
      )}
    </section>
  );
}
