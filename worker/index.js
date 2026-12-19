// iamahsan.org — Cloudflare Worker with static assets.
// Serves the Gatsby `public/` build from the ASSETS binding.
// Admin API routes (/admin/*) are handled by the separate iamahsan-worker.

// Simple in‑memory rate‑limit for Turnstile verification (IP‑based)
const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute
const MAX_ATTEMPTS = 5; // max verification attempts per IP per window
const rateMap = new Map(); // ip -> { count, first }

export default {
  async fetch(request, env) {
    try {
      // Bot Management: block low‑score traffic (score 0‑100, lower = more bot‑like)
      const botScore = request.cf?.botScore ?? 99;
      if (botScore < 30) {
        return new Response('Bot detected', { status: 403 });
      }

      // Turnstile verification endpoint with IP rate limiting and cleanup
      const url = new URL(request.url);
      if (request.method === 'POST' && url.pathname === '/api/verify-turnstile') {
        // Clean up stale entries before checking
        const now = Date.now();
        for (const [k, e] of rateMap.entries()) {
          if (now - e.first > RATE_LIMIT_WINDOW_MS) {
            rateMap.delete(k);
          }
        }
        // Rate limiting: max MAX_ATTEMPTS requests per IP per RATE_LIMIT_WINDOW_MS
        const ip = request.headers.get('CF-Connecting-IP') || request.cf?.clientTcpIp;
        if (!ip) {
          return new Response(JSON.stringify({ ok: false, error: 'Unable to determine client IP' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        const entry = rateMap.get(ip);
        if (entry) {
          if (now - entry.first > RATE_LIMIT_WINDOW_MS) {
            // Reset window
            entry.count = 1;
            entry.first = now;
          } else {
            entry.count += 1;
          }
        } else {
          rateMap.set(ip, { count: 1, first: now });
        }
        const current = rateMap.get(ip);
        if (current.count > MAX_ATTEMPTS) {
          return new Response(JSON.stringify({ ok: false, error: 'Rate limit exceeded' }), {
            status: 429,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        const { token } = await request.json();
        const secret = env.TURNSTILE_SECRET; // must be set via `wrangler secret`
        const params = new URLSearchParams({ secret, response: token });
        const verifyRes = await fetch(
          `https://challenges.cloudflare.com/turnstile/v0/siteverify`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params.toString(),
          }
        );
        const result = await verifyRes.json();
        if (result.success) {
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify({ ok: false }), { status: 403, headers: { 'Content-Type': 'application/json' } });
      }

      // Existing static asset handling
      if (request.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "https://iamahsan.org",
            "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, Authorization",
          },
        });
      }

      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method Not Allowed", { status: 405 });
      }

      if (env.ASSETS) {
        return await env.ASSETS.fetch(request);
      }
      return new Response("Not found", { status: 404 });
    } catch (e) {
      console.error(e);
      return new Response(
        JSON.stringify({ error: "Internal server error" }),
        {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }
      );
    }
  },
};
