// Test helper: answers fetch() with recorded fixtures, chosen by a substring of
// the request URL. Unmatched URLs fail the test loudly.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { vi } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));

export const fixture = (name: string) => readFileSync(join(here, name), 'utf8');
export const fixtureJSON = <T = unknown>(name: string) => JSON.parse(fixture(name)) as T;

type Route = string | { status: number; body?: string };

/** `routes` maps a URL substring to a fixture file name (or a status to return). Returns the fetch mock. */
export function stubFetch(routes: Record<string, Route>) {
  const mock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const match = Object.keys(routes).find((k) => url.includes(k));
    if (!match) throw new Error(`No fixture for ${url}`);
    const route = routes[match];
    if (typeof route === 'string') {
      return new Response(fixture(route), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(route.body ?? '', { status: route.status });
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}

/** Each test gets a fresh module graph, so caches from earlier tests don't leak in. */
export async function freshImport<T>(path: string): Promise<T> {
  vi.resetModules();
  return (await import(/* @vite-ignore */ path)) as T;
}
