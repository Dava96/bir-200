import { useCallback, useMemo, useState } from 'react';
import { GearSixIcon } from '@phosphor-icons/react/dist/csr/GearSix';
import {
  Button,
  ColorInput,
  ColorPicker,
  Group,
  type MantineColorScheme,
  Modal,
  Paper,
  Radio,
  SegmentedControl,
  Stack,
  Switch,
  Text,
  useMantineColorScheme,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  accentOptions,
  type ControlStyle,
  useDisplayPreferences,
} from '../../app/displayPreferences';
import { ParameterInput } from '../../components/ParameterInput';
import './displaySettings.css';

const schemes = [
  { value: 'auto', label: 'System default' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const;

const styles = [
  { value: 'sliders', label: 'Sliders' },
  { value: 'knobs', label: 'Knobs' },
] as const;

const settingsIcon = <GearSixIcon size={17} aria-hidden />;
const settingsCloseButton = { 'aria-label': 'Close application settings' };
const eyeDropperButton = { 'aria-label': 'Pick accent colour from the screen' };

function CustomAccent() {
  const { customAccent, setCustomAccent } = useDisplayPreferences();
  const [typedColour, setTypedColour] = useState<string | null>(null);
  const [pickerColour, setPickerColour] = useState<string | null>(null);
  const resetTypedColour = useCallback(() => setTypedColour(null), []);
  const commitPickerColour = useCallback(
    (value: string) => {
      setCustomAccent(value);
      setPickerColour(null);
      setTypedColour(null);
    },
    [setCustomAccent]
  );

  return (
    <Stack gap="xs">
      <ColorInput
        label="Custom accent colour"
        format="hex"
        value={pickerColour ?? typedColour ?? customAccent}
        onChange={setTypedColour}
        onChangeEnd={setCustomAccent}
        onBlur={resetTypedColour}
        withPicker={false}
        eyeDropperButtonProps={eyeDropperButton}
      />
      <details className="display-picker">
        <summary>Colour picker</summary>
        <ColorPicker
          value={pickerColour ?? customAccent}
          onChange={setPickerColour}
          onChangeEnd={commitPickerColour}
          saturationLabel="Accent saturation and brightness"
          hueLabel="Accent hue"
          fullWidth
        />
      </details>
    </Stack>
  );
}

export function DisplaySettings() {
  const [opened, { open, close }] = useDisclosure(false);
  const [previewValue, setPreviewValue] = useState(55);
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const {
    accent,
    customAccent,
    controlStyle,
    showAmpDB,
    setAccent,
    setControlStyle,
    setShowAmpDB,
  } = useDisplayPreferences();
  const swatches = useMemo(
    () =>
      accentOptions.map(({ value, label }) => ({
        value,
        label,
        style: {
          backgroundColor: value === 'custom' ? customAccent : `var(--mantine-color-${value}-7)`,
        },
      })),
    [customAccent]
  );

  return (
    <>
      <Button variant="default" onClick={open} leftSection={settingsIcon}>
        Settings
      </Button>
      <Modal
        opened={opened}
        onClose={close}
        title="Application settings"
        closeButtonProps={settingsCloseButton}
        centered
      >
        <Stack gap="lg">
          <Stack gap={6}>
            <Text id="display-appearance" size="sm" fw={600}>
              Appearance
            </Text>
            <SegmentedControl<MantineColorScheme>
              role="radiogroup"
              aria-labelledby="display-appearance"
              data={schemes}
              value={colorScheme}
              onChange={setColorScheme}
              fullWidth
            />
          </Stack>
          <Radio.Group label="Accent colour" value={accent} onChange={setAccent}>
            <div className="display-accents">
              {swatches.map(({ value, label, style }) => (
                <Radio.Card
                  className="display-accent"
                  key={value}
                  value={value}
                  tabIndex={value === accent ? 0 : -1}
                >
                  <span className="display-swatch" style={style} aria-hidden />
                  {label}
                </Radio.Card>
              ))}
            </div>
          </Radio.Group>
          {accent === 'custom' ? <CustomAccent /> : null}
          <Stack gap={6}>
            <Text id="display-parameter-controls" size="sm" fw={600}>
              Parameter controls
            </Text>
            <SegmentedControl<ControlStyle>
              role="radiogroup"
              aria-labelledby="display-parameter-controls"
              data={styles}
              value={controlStyle}
              onChange={setControlStyle}
              fullWidth
            />
            <Switch
              className="display-amp-db"
              label="Show estimated amp dB changes"
              aria-label="Show estimated amp dB changes"
              description="Show estimates alongside pedal values. Open Response to see the full curves."
              checked={showAmpDB}
              onChange={(event) => setShowAmpDB(event.currentTarget.checked)}
            />
            <Paper
              className="display-preview"
              component="section"
              aria-labelledby="display-control-preview"
              withBorder
              p="sm"
            >
              <Stack gap="xs">
                <Text id="display-control-preview" size="xs" fw={600}>
                  Control preview
                </Text>
                <ParameterInput
                  label="Example gain"
                  controlStyle={controlStyle}
                  value={previewValue}
                  max={100}
                  onChange={setPreviewValue}
                />
                <Text size="xs">
                  {controlStyle === 'knobs' ? 'Drag up or down' : 'Drag left or right'}, or use the
                  arrow keys.
                </Text>
              </Stack>
            </Paper>
          </Stack>
          <Group justify="flex-end">
            <Button onClick={close}>Done</Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}
