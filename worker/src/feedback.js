// POST /feedback { topic, message, contact?, website? } → { ok }
// Stores a message from the About page in weather_feedback. Read them with:
//   npx wrangler d1 execute lightmeup-db --remote --command \
//     "SELECT created_at, topic, message, contact FROM weather_feedback ORDER BY id DESC LIMIT 50"

import { httpError, json, sha256 } from './http.js';

export const TOPICS = ['problem', 'idea', 'data', 'other'];
export const MAX_MESSAGE = 2000;
const MAX_CONTACT = 200;
const PER_HOUR = 5;

/**
 * Checks and tidies a feedback body. Returns { topic, message, contact } or
 * { spam: true } when the hidden "website" field was filled in (bots fill
 * every field); throws a 400 for anything a person needs to fix.
 */
export function cleanFeedback(body) {
  if (!body || typeof body !== 'object') throw httpError(400, 'Invalid feedback');
  if (typeof body.website === 'string' && body.website.trim()) return { spam: true };
  const topic = TOPICS.includes(body.topic) ? body.topic : 'other';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (message.length < 3) throw httpError(400, 'Please write a message');
  if (message.length > MAX_MESSAGE) throw httpError(400, `Please keep it under ${MAX_MESSAGE} characters`);
  const contact = typeof body.contact === 'string' ? body.contact.trim().slice(0, MAX_CONTACT) : '';
  return { topic, message, contact: contact || null };
}

export async function handleFeedback(request, env) {
  if (request.method !== 'POST') throw httpError(405, 'Use POST');
  if (!env.DB) throw httpError(503, 'Feedback is not configured');
  let body;
  try {
    body = await request.json();
  } catch {
    throw httpError(400, 'Invalid JSON');
  }
  const clean = cleanFeedback(body);
  // Pretend to accept spam so bots don't learn to skip the trap.
  if (clean.spam) return json({ ok: true });

  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const sender = (await sha256(`${ip}|${new Date().toISOString().slice(0, 10)}`)).slice(0, 16);
  const recent = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM weather_feedback WHERE sender = ? AND created_at > datetime('now', '-1 hour')"
  )
    .bind(sender)
    .first();
  if ((recent?.n ?? 0) >= PER_HOUR) throw httpError(429, 'Thanks! That’s a lot of messages for one hour. Please try again later.');

  await env.DB.prepare('INSERT INTO weather_feedback (topic, message, contact, sender) VALUES (?, ?, ?, ?)')
    .bind(clean.topic, clean.message, clean.contact, sender)
    .run();
  return json({ ok: true });
}
