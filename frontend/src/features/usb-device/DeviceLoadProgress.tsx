import { useEffect, useState } from 'react';
import { Progress, VisuallyHidden } from '@mantine/core';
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
  percent,
  restoreStartedAt,
}: {
  percent: number | null;
  restoreStartedAt: number | null;
}) {
  return (
    <>
      <div className={styles.deviceLoadProgress}>
        <Progress
          size="sm"
          color="var(--editor-accent)"
          value={percent ?? pendingProgressWidth}
          aria-label={percent !== null ? 'Reading the IR-200' : undefined}
          aria-hidden={percent === null ? true : undefined}
          classNames={percent === null ? pendingProgressClasses : undefined}
        />
        {percent !== null ? (
          <span aria-hidden>{percent}%</span>
        ) : (
          <VisuallyHidden component="progress" aria-label="Writing and verifying the backup" />
        )}
      </div>
      {restoreStartedAt !== null ? <RestoreElapsed startedAt={restoreStartedAt} /> : null}
    </>
  );
}
