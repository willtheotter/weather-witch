// The weatherwitch.app site: static files from dist/, plus link previews.
// Only the page itself (`/`, `/compare`) and share cards (`/og/card.png`) pass through here (see run_worker_first in
// wrangler.site.toml); scripts, styles and images go straight to the assets.
import { previewFor } from './meta.js';
import { handleCard } from './og.js';

// HTMLRewriter escapes the text it writes, so a link can't inject markup.
const content = (value) => ({
  element(el) {
    el.setAttribute('content', value);
  },
});

export default {
  async fetch(request, env, ctx) {
    if (new URL(request.url).pathname === '/og/card.png') return handleCard(request, env, ctx);
    const response = await env.ASSETS.fetch(request);
    if (!(response.headers.get('content-type') ?? '').includes('text/html')) return response;

    const meta = previewFor(new URL(request.url));
    if (!meta) return response;

    const rewritten = new HTMLRewriter()
      .on('title', { element: (el) => el.setInnerContent(meta.title) })
      .on('meta[name="description"]', content(meta.description))
      .on('meta[property="og:title"]', content(meta.title))
      .on('meta[property="og:description"]', content(meta.description))
      .on('meta[property="og:url"]', content(meta.url))
      .on('meta[property="og:image"]', content(meta.image))
      .on('meta[property="og:image:alt"]', content(meta.imageAlt))
      .on('meta[name="twitter:title"]', content(meta.title))
      .on('meta[name="twitter:description"]', content(meta.description))
      .on('meta[name="twitter:image"]', content(meta.image))
      .on('meta[name="twitter:image:alt"]', content(meta.imageAlt))
      .transform(response);

    // The page now differs per link, so the file's ETag no longer describes it.
    const headers = new Headers(rewritten.headers);
    headers.delete('etag');
    return new Response(rewritten.body, { status: rewritten.status, headers });
  },
};
