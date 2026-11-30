import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { generateColors } from '@mantine/colors-generator';
import {
  createTheme,
  DEFAULT_THEME,
  localStorageColorSchemeManager,
  MantineProvider,
  SegmentedControl,
} from '@mantine/core';
import { useLocalStorage } from '@mantine/hooks';

export const accentOptions = [
  { value: 'copper', label: 'Copper' },
  { value: 'blue', label: 'Blue' },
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
  showAmpDB: boolean;
  setAccent: (value: string) => void;
  setCustomAccent: (value: string) => void;
  setControlStyle: (value: ControlStyle) => void;
  setShowAmpDB: (value: boolean) => void;
};

const DisplayContext = createContext<DisplayPreferences | null>(null);
const colorSchemeManager = localStorageColorSchemeManager({ key: 'bir-200-color-scheme' });
const defaultAccent = 'copper';
const hexColour = /^#[\da-f]{6}$/i;
const contrastLuminanceThreshold = 0.179;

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
    defaultValue: 'sliders',
    getInitialValueInEffect: false,
  });
  const [storedShowAmpDB, setShowAmpDB] = useLocalStorage<boolean>({
    key: 'bir-200-show-amp-db',
    defaultValue: false,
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
  const controlStyle = storedControlStyle === 'knobs' ? 'knobs' : 'sliders';
  const theme = useMemo(
    () =>
      createTheme({
        primaryColor: accent,
        primaryShade: 7,
        autoContrast: true,
        luminanceThreshold: contrastLuminanceThreshold,
        defaultRadius: 'sm',
        fontFamily: '"Segoe UI", system-ui, sans-serif',
        colors: {
          custom: generateColors(customAccent),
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
      showAmpDB: storedShowAmpDB === true,
      setAccent: setStoredAccent,
      setCustomAccent: (value) => {
        if (hexColour.test(value)) {
          setStoredCustomAccent(value.toLowerCase());
        }
      },
      setControlStyle,
      setShowAmpDB,
    }),
    [
      accent,
      customAccent,
      controlStyle,
      storedShowAmpDB,
      setStoredAccent,
      setStoredCustomAccent,
      setControlStyle,
      setShowAmpDB,
    ]
  );

  return (
    <MantineProvider
      theme={theme}
      colorSchemeManager={colorSchemeManager}
      defaultColorScheme="auto"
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
