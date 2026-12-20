import { startE2EStack } from './e2eHarness.mjs';

export default async function globalSetup() {
  await startE2EStack();
}
