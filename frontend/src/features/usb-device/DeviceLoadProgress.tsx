import { useEffect, useState } from 'react';
import { Events } from '@wailsio/runtime';
import { Progress } from '@mantine/core';
import { BankfileDeviceLoadProgress } from '../../../bindings/events';
import styles from './deviceLoadProgress.module.css';

export function DeviceLoadProgress() {
  const [progress, setProgress] = useState(0);
  useEffect(
    () =>
      Events.On(BankfileDeviceLoadProgress, ({ data }) => {
        if (data.Total > 0) {
          setProgress(Math.floor((data.Loaded * 100) / data.Total));
        }
      }),
    []
  );

  return (
    <div className={styles.deviceLoadProgress}>
      <Progress size="sm" value={progress} aria-label="Reading the IR-200" />
      <span aria-hidden>{progress}%</span>
    </div>
  );
}
