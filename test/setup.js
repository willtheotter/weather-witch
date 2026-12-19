// Runs before every unit test file. Tests answer fetch() with recorded
// fixtures (src/data/providers/__fixtures__/stub.ts or vi.stubGlobal);
// anything that slips through fails loudly instead of calling a live API.
import { vi } from 'vitest';

vi.stubEnv('VITE_DATA_MODE', 'mock');

globalThis.fetch = async (input) => {
  const url = typeof input === 'string' ? input : input?.url ?? String(input);
  throw new Error(`Unit tests must not call live APIs (no stub for ${url})`);
};
