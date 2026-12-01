import type { Ref } from 'react';
import { Button, Menu } from '@mantine/core';

export function DeviceActions({
  connected,
  pending,
  buttonRef,
  onConnect,
  onExport,
  onRestore,
  onWAV,
  onDisconnect,
}: {
  connected: boolean;
  pending: boolean;
  buttonRef: Ref<HTMLButtonElement>;
  onConnect: () => void;
  onExport: () => void;
  onRestore: () => void;
  onWAV: () => void;
  onDisconnect: () => void;
}) {
  if (!connected) {
    return (
      <Button
        ref={buttonRef}
        data-device-toolbar
        variant="default"
        disabled={pending}
        onClick={onConnect}
      >
        Connect via USB
      </Button>
    );
  }

  return (
    <Menu position="bottom-end" width={235}>
      <Menu.Target>
        <Button ref={buttonRef} data-device-toolbar variant="default" disabled={pending}>
          Device
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item onClick={onExport}>Export backup (.alb)…</Menu.Item>
        <Menu.Item onClick={onRestore}>Restore backup (.alb)…</Menu.Item>
        <Menu.Item onClick={onWAV}>Import WAV impulse response…</Menu.Item>
        <Menu.Divider />
        <Menu.Item onClick={onConnect}>Reload from IR-200</Menu.Item>
        <Menu.Item onClick={onDisconnect}>Disconnect</Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
