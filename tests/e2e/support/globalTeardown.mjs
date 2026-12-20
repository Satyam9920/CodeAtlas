import { stopE2EStack } from './e2eHarness.mjs';

export default async function globalTeardown() {
  await stopE2EStack();
}
