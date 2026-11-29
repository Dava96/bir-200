import { useEffect, useRef, useState } from 'react';
import type {
  AmpSettings,
  CabSettings,
} from '../../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import type { Preview } from '../../../../bindings/github.com/Dava96/bir-200/internal/responsepreview';
import { Estimate } from '../../../../bindings/github.com/Dava96/bir-200/internal/responsepreview/service';

type Request = { amp: AmpSettings | null; cab: CabSettings | null };
type Queue = { active: boolean; running: boolean; next: Request | null };

export function useResponseEstimate(amp: AmpSettings | null, cab: CabSettings | null) {
  const [state, setState] = useState<{ preview: Preview | null; failed: boolean }>({
    preview: null,
    failed: false,
  });
  const queue = useRef<Queue>({ active: false, running: false, next: null });

  useEffect(() => {
    const work = queue.current;
    work.active = true;
    return () => {
      work.active = false;
      work.next = null;
    };
  }, []);

  useEffect(() => {
    const work = queue.current;
    work.next = { amp, cab };
    if (work.running) {
      return;
    }

    async function update() {
      work.running = true;
      try {
        while (work.active && work.next) {
          const next = work.next;
          work.next = null;
          try {
            const preview = await Estimate(next.amp, next.cab);
            if (work.active) {
              setState({ preview, failed: false });
            }
          } catch {
            if (work.active && !work.next) {
              setState({ preview: null, failed: true });
            }
          }
        }
      } finally {
        work.running = false;
      }
    }

    void update();
  }, [amp, cab]);

  return state;
}
