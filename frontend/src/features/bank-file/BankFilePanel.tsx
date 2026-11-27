import { Alert, Button, Paper, Stack, Text, Title } from "@mantine/core";
import { useState } from "react";

import {
  Service,
  type Summary,
} from "../../../bindings/github.com/Dava96/bir-200/internal/bankfile";

export function BankFilePanel() {
  const [backup, setBackup] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);

  async function openBackup() {
    setOpening(true);
    setError(null);
    try {
      const selected = await Service.Open();
      if (selected) {
        setBackup(selected);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setOpening(false);
    }
  }

  return (
    <Stack align="start">
      <Text>Inspect a BOSS IR-200 backup file.</Text>
      <Button onClick={openBackup} loading={opening}>
        Open .alb backup
      </Button>
      {error ? (
        <Alert color="red" title="Could not open backup" role="alert">
          {error}
        </Alert>
      ) : null}
      {backup ? (
        <Paper withBorder p="md" w="100%" aria-live="polite">
          <Title order={2} size="h4">
            {backup.name}
          </Title>
          <Text>{backup.device}</Text>
          <Text>Format revision {backup.formatRevision}</Text>
          <Text>{backup.patchCount} stored patches</Text>
        </Paper>
      ) : null}
    </Stack>
  );
}
