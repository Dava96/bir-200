import { useEffect, useState } from 'react';
import { Events } from '@wailsio/runtime';
import { Progress, VisuallyHidden } from '@mantine/core';
import { BankfileDeviceLoadProgress, BankfileDeviceRestoreStarted } from '../../../bindings/events';
import styles from './deviceLoadProgress.module.css';

const pendingProgressClasses = { section: styles.deviceProgressPending };
const pendingProgressWidth = 25;

function RestoreElapsed({ startedAt }: { startedAt: number }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(
      () => setSeconds(Math.floor((performance.now() - startedAt) / 1000)),
      1000
    );
    return () => window.clearInterval(timer);
  }, [startedAt]);
  const minutes = Math.floor(seconds / 60);
  const remaining = String(seconds % 60).padStart(2, '0');
  return (
    <span>
      Elapsed {minutes}:{remaining}
    </span>
  );
}

export function DeviceLoadProgress({
  restoring,
  initialStatus,
}: {
  restoring: boolean;
  initialStatus: string;
}) {
  const [progress, setProgress] = useState<number | null>(null);
  const [restoreStartedAt, setRestoreStartedAt] = useState<number | null>(null);
  useEffect(
    () =>
      Events.On(BankfileDeviceRestoreStarted, () => {
        setRestoreStartedAt(performance.now());
      }),
    []
  );
  useEffect(
    () =>
      Events.On(BankfileDeviceLoadProgress, ({ data }) => {
        if (data.Total > 0) {
          const percent = Math.floor((data.Loaded * 100) / data.Total);
          setProgress((current) => Math.max(current ?? 0, percent));
        }
      }),
    []
  );

  const reading = !restoring || progress !== null;
  const status =
    restoreStartedAt === null
      ? initialStatus
      : reading
        ? 'Backup restored. Reading the IR-200…'
        : 'Writing and verifying the backup on the IR-200…';

  return (
    <>
      <output aria-live="polite" aria-atomic="true">
        {status}
      </output>
      {reading || restoreStartedAt !== null ? (
        <div className={styles.deviceLoadProgress}>
          <Progress
            size="sm"
            value={reading ? (progress ?? 0) : pendingProgressWidth}
            aria-label={reading ? 'Reading the IR-200' : undefined}
            aria-hidden={reading ? undefined : true}
            classNames={reading ? undefined : pendingProgressClasses}
          />
          {reading ? (
            <span aria-hidden>{progress ?? 0}%</span>
          ) : (
            <VisuallyHidden component="progress" aria-label="Writing and verifying the backup" />
          )}
        </div>
      ) : null}
      {restoreStartedAt !== null ? <RestoreElapsed startedAt={restoreStartedAt} /> : null}
    </>
  );
}
