import { useEffect, useState } from 'react';
import type { AmpSettings } from '../../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import type { AmpChange } from '../../../../bindings/github.com/Dava96/bir-200/internal/responsepreview';
import { AmpChanges } from '../../../../bindings/github.com/Dava96/bir-200/internal/responsepreview/service';

export const ampChangeControls = [
  { key: 'gain', label: 'Gain' },
  { key: 'level', label: 'Level' },
  { key: 'bass', label: 'Bass' },
  { key: 'middle', label: 'Middle' },
  { key: 'treble', label: 'Treble' },
  { key: 'soloLevel', label: 'Solo level' },
] as const;

export type AmpControl = (typeof ampChangeControls)[number]['key'];
type Result = { amp: AmpSettings; changes: Partial<Record<AmpControl, AmpChange>> | null };

export function useAmpChanges(amp: AmpSettings | null) {
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (!amp) {
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void AmpChanges(amp).then(
        (changes) => {
          if (active) {
            setResult({ amp, changes });
          }
        },
        () => {
          if (active) {
            setResult({ amp, changes: null });
          }
        }
      );
    }, 50);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [amp]);

  return result?.amp === amp ? result : null;
}
