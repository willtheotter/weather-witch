// AI-written "witch's reading" from the facts the app already shows.
// Responses are cached by a hash of the facts, so each place gets at most
// one generation per hour, and each visitor's IP is rate limited
// (READING_LIMITER in wrangler.toml) so the endpoint can't be run up.
import { cacheKey, httpError, json, sha256 } from './http.js';

const SYSTEM = `You write the daily "witch's reading" for Weather Witch, a weather app.
Using only the JSON facts provided, write two or three short paragraphs, under 110 words in total.
Lead with what matters most: official alerts and high-level signals first, then today, then the next notable change.
Write in plain, warm language with at most a light touch of whimsy; clarity always wins.
Mention model disagreement only when it affects plans.
Never invent numbers, places, warnings or advice that the facts don't support. Use the units given.
No headings, lists, emoji or sign-off.`;

export async function handleReading(request, env, ctx) {
  if (!env.ANTHROPIC_API_KEY) throw httpError(501, 'AI readings are not configured');
  if (env.READING_LIMITER) {
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    const { success } = await env.READING_LIMITER.limit({ key: ip });
    if (!success) throw httpError(429, 'Too many readings requested. Try again in a minute.');
  }
  const body = await request.text();
  if (body.length > 12000) throw httpError(413, 'Request too large');
  let facts;
  try {
    facts = JSON.parse(body);
  } catch {
    throw httpError(400, 'Invalid JSON');
  }

  const key = cacheKey(request, `reading/${await sha256(JSON.stringify(facts))}`);
  const hit = await caches.default.match(key);
  if (hit) return hit;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: env.READING_MODEL || 'claude-haiku-5-5',
      max_tokens: 400,
      system: SYSTEM,
      messages: [{ role: 'user', content: `Facts:\n${JSON.stringify(facts)}` }],
    }),
  });
  if (!res.ok) {
    console.error('Anthropic API error', res.status, await res.text());
    throw httpError(502, 'The reading service is unavailable');
  }
  const data = await res.json();
  const text = (data.content ?? [])
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('\n')
    .trim();

  const response = json({ text }, 200, { 'Cache-Control': 'public, max-age=3600' });
  ctx.waitUntil(caches.default.put(key, response.clone()));
  return response;
}
