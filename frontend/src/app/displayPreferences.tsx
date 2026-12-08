import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { generateColors } from '@mantine/colors-generator';
import {
  createTheme,
  type CSSVariablesResolver,
  DEFAULT_THEME,
  localStorageColorSchemeManager,
  MantineProvider,
  SegmentedControl,
} from '@mantine/core';
import { useLocalStorage } from '@mantine/hooks';
import styles from './desktopShell.module.css';

export const accentOptions = [
  { value: 'blue', label: 'Blue' },
  { value: 'copper', label: 'Copper' },
  { value: 'teal', label: 'Teal' },
  { value: 'grape', label: 'Purple' },
  { value: 'green', label: 'Green' },
  { value: 'custom', label: 'Custom' },
] as const;

type Accent = (typeof accentOptions)[number]['value'];
export type ControlStyle = 'sliders' | 'knobs';

type DisplayPreferences = {
  accent: Accent;
  customAccent: string;
  controlStyle: ControlStyle;
  setAccent: (value: string) => void;
  setCustomAccent: (value: string) => void;
  setControlStyle: (value: ControlStyle) => void;
};

const DisplayContext = createContext<DisplayPreferences | null>(null);
const colorSchemeManager = localStorageColorSchemeManager({ key: 'bir-200-color-scheme' });
const defaultAccent = 'blue';
const defaultControlStyle: ControlStyle = 'knobs';
const hexColour = /^#[\da-f]{6}$/i;
const contrastLuminanceThreshold = 0.179;
const cssVariablesResolver: CSSVariablesResolver = () => ({
  variables: {},
  light: { '--mantine-color-dimmed': '#625d58' },
  dark: {
    '--mantine-color-dimmed': 'var(--mantine-color-dark-1)',
    '--mantine-color-placeholder': 'var(--mantine-color-dark-2)',
  },
});

export function DisplayProvider({ children }: { children: ReactNode }) {
  const [storedAccent, setStoredAccent] = useLocalStorage<string>({
    key: 'bir-200-accent',
    defaultValue: defaultAccent,
    getInitialValueInEffect: false,
  });
  const [storedCustomAccent, setStoredCustomAccent] = useLocalStorage<string | null>({
    key: 'bir-200-custom-accent',
    defaultValue: null,
    getInitialValueInEffect: false,
  });
  const [storedControlStyle, setControlStyle] = useLocalStorage<ControlStyle>({
    key: 'bir-200-control-style',
    defaultValue: defaultControlStyle,
    getInitialValueInEffect: false,
  });
  const requestedAccent = storedAccent === 'pink' ? 'custom' : storedAccent;
  const accent =
    accentOptions.find(({ value }) => value === requestedAccent)?.value ?? defaultAccent;
  const customAccent =
    typeof storedCustomAccent === 'string' && hexColour.test(storedCustomAccent)
      ? storedCustomAccent
      : storedAccent === 'pink'
        ? DEFAULT_THEME.colors.pink[7]
        : DEFAULT_THEME.colors.indigo[7];
  const controlStyle = storedControlStyle === 'sliders' ? 'sliders' : defaultControlStyle;
  const theme = useMemo(
    () =>
      createTheme({
        primaryColor: accent,
        primaryShade: 7,
        autoContrast: true,
        luminanceThreshold: contrastLuminanceThreshold,
        defaultRadius: 'sm',
        focusClassName: styles.focusRing,
        fontFamily: '"Inter Variable", "Segoe UI", system-ui, sans-serif',
        fontFamilyMonospace: '"IBM Plex Mono", "Cascadia Mono", Consolas, monospace',
        colors: {
          custom: generateColors(customAccent),
          blue: [
            '#e7f5ff',
            '#d0ebff',
            '#a5d8ff',
            '#74c0fc',
            '#57b4fa',
            '#339af0',
            '#2284db',
            '#1768b7',
            '#145a9f',
            '#104779',
          ],
          dark: [
            '#f4f7fb',
            '#bac5d1',
            '#9aa8b8',
            '#77879a',
            '#4b5b6e',
            '#394656',
            '#2c3744',
            '#222a34',
            '#1b222b',
            '#131920',
          ],
          copper: [
            '#fff2e9',
            '#ffe3d1',
            '#ffc3a0',
            '#ffa373',
            '#f5874f',
            '#e77435',
            '#d76129',
            '#bd4918',
            '#a83d11',
            '#8a2e0b',
          ],
        },
        components: {
          SegmentedControl: SegmentedControl.extend({ defaultProps: { color: accent } }),
        },
      }),
    [accent, customAccent]
  );
  const preferences = useMemo<DisplayPreferences>(
    () => ({
      accent,
      customAccent,
      controlStyle,
      setAccent: setStoredAccent,
      setCustomAccent: (value) => {
        if (hexColour.test(value)) {
          setStoredCustomAccent(value.toLowerCase());
        }
      },
      setControlStyle,
    }),
    [accent, customAccent, controlStyle, setStoredAccent, setStoredCustomAccent, setControlStyle]
  );

  return (
    <MantineProvider
      theme={theme}
      cssVariablesResolver={cssVariablesResolver}
      colorSchemeManager={colorSchemeManager}
      defaultColorScheme="dark"
    >
      <DisplayContext value={preferences}>{children}</DisplayContext>
    </MantineProvider>
  );
}

export function useDisplayPreferences() {
  const preferences = useContext(DisplayContext);
  if (!preferences) {
    throw new Error('Missing display preferences provider');
  }
  return preferences;
}
