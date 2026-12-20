// iamahsan.org — Cloudflare Worker with static assets.
// Serves the Gatsby `public/` build from the ASSETS binding.
// Admin API routes (/admin/*) are handled by the separate iamahsan-worker.

// Simple in‑memory rate‑limit for Turnstile verification (IP‑based)
const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute
const MAX_ATTEMPTS = 5; // max verification attempts per IP per window
const rateMap = new Map(); // ip -> { count, first }

// Maximum entries to keep in the rate‑limit map (prevent unbounded memory use)
const MAX_RATE_MAP_SIZE = 10_000;
// Limit cleanup work per request to avoid long loops
const CLEANUP_BATCH = 100;

/**
 * Remove stale entries (older than the rate‑limit window) from rateMap.
 * Stops after CLEANUP_BATCH deletions to keep the operation O(1) per request.
 */
function cleanUpRateMap(now) {
  let removed = 0;
  for (const [k, e] of rateMap.entries()) {
    if (now - e.first > RATE_LIMIT_WINDOW_MS) {
      rateMap.delete(k);
      removed++;
      if (removed >= CLEANUP_BATCH) break;
    }
  }
}

export default {
  async fetch(request, env) {
    try {
      // Bot Management: block low‑score traffic (score 0‑100, lower = more bot‑like)
      const botScore = request.cf?.botScore ?? 99;
      if (botScore < 30) {
        return new Response('Bot detected', { status: 403 });
      }

      // Turnstile verification endpoint with IP rate limiting, cleanup, and token validation
      const url = new URL(request.url);
      if (request.method === 'POST' && url.pathname === '/api/verify-turnstile') {
        // Clean up stale entries (bounded) before checking
        const now = Date.now();
        cleanUpRateMap(now);
        // Ensure map does not exceed maximum size
        if (rateMap.size >= MAX_RATE_MAP_SIZE) {
          return new Response(JSON.stringify({ ok: false, error: 'Rate limit map full' }), {
            status: 429,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        // Get client IP from trusted header only
        const ip = request.headers.get('CF-Connecting-IP') || request.cf?.clientTcpIp;
        if (!ip) {
          return new Response(JSON.stringify({ ok: false, error: 'Unable to determine client IP' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        // Rate limiting per IP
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

        // Validate token format
        const { token } = await request.json();
        if (typeof token !== 'string' || token.length > 256 || !/^[A-Za-z0-9_-]+$/.test(token)) {
          return new Response(JSON.stringify({ ok: false, error: 'Invalid token' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        // Forward to Cloudflare Turnstile verification (URL‑encoded safely)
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
          // Set a verification cookie so returning visitors skip the challenge.
          const cookie = `cf_verified=1; Path=/; Max-Age=604800; Secure; SameSite=Lax`;
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Set-Cookie': cookie,
            },
          });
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
