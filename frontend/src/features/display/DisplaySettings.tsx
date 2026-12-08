import { useCallback, useMemo, useState } from 'react';
import { EyedropperIcon } from '@phosphor-icons/react/dist/csr/Eyedropper';
import { GearSixIcon } from '@phosphor-icons/react/dist/csr/GearSix';
import {
  ActionIcon,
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
  Text,
  useMantineColorScheme,
} from '@mantine/core';
import { useDisclosure, useEyeDropper } from '@mantine/hooks';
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
function CustomAccent() {
  const { customAccent, setCustomAccent } = useDisplayPreferences();
  const { supported: eyeDropperSupported, open: openEyeDropper } = useEyeDropper();
  const [typedColour, setTypedColour] = useState<string | null>(null);
  const [pickerColour, setPickerColour] = useState<string | null>(null);
  const [screenPickStatus, setScreenPickStatus] = useState('');
  const resetTypedColour = useCallback(() => setTypedColour(null), []);
  const commitPickerColour = useCallback(
    (value: string) => {
      setCustomAccent(value);
      setPickerColour(null);
      setTypedColour(null);
      setScreenPickStatus('');
    },
    [setCustomAccent]
  );

  const changeTypedColour = useCallback((value: string) => {
    setTypedColour(value);
    setScreenPickStatus('');
  }, []);

  const pickScreenColour = useCallback(async () => {
    setScreenPickStatus('');
    try {
      const picked = await openEyeDropper();
      if (picked) {
        commitPickerColour(picked.sRGBHex);
        setScreenPickStatus(`Picked ${picked.sRGBHex}.`);
      }
    } catch {
      setScreenPickStatus('No colour picked. Enter a hex value or use Colour picker.');
    }
  }, [commitPickerColour, openEyeDropper]);

  const eyeDropper = useMemo(
    () =>
      eyeDropperSupported ? (
        <ActionIcon
          aria-label="Pick accent colour from the screen"
          color="gray"
          variant="subtle"
          onClick={pickScreenColour}
        >
          <EyedropperIcon size={16} aria-hidden />
        </ActionIcon>
      ) : undefined,
    [eyeDropperSupported, pickScreenColour]
  );

  return (
    <Stack gap="xs">
      <ColorInput
        label="Custom accent colour"
        format="hex"
        value={pickerColour ?? typedColour ?? customAccent}
        onChange={changeTypedColour}
        onChangeEnd={setCustomAccent}
        onBlur={resetTypedColour}
        withPicker={false}
        withEyeDropper={false}
        rightSection={eyeDropper}
      />
      <output className="display-picker-status">{screenPickStatus}</output>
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

const preserveScrollbarProps = { removeScrollBar: false };

export function DisplaySettings({
  preserveScrollbar = false,
}: { preserveScrollbar?: boolean } = {}) {
  const [opened, { open, close }] = useDisclosure(false);
  const [previewValue, setPreviewValue] = useState(55);
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const { accent, customAccent, controlStyle, setAccent, setControlStyle } =
    useDisplayPreferences();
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
      <Button
        variant="default"
        aria-haspopup="dialog"
        aria-expanded={opened}
        onClick={open}
        leftSection={settingsIcon}
      >
        Settings
      </Button>
      <Modal
        opened={opened}
        onClose={close}
        title="Application settings"
        closeButtonProps={settingsCloseButton}
        removeScrollProps={preserveScrollbar ? preserveScrollbarProps : undefined}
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
