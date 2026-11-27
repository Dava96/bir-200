import { Container, Stack, Title } from "@mantine/core";

import { BankFilePanel } from "../features/bank-file/BankFilePanel";

export function App() {
  return (
    <Container component="main" size="sm" py="xl">
      <Stack gap="lg">
        <Title order={1}>BIR-200</Title>
        <BankFilePanel />
      </Stack>
    </Container>
  );
}
