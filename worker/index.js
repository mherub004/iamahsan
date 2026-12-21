// iamahsan.org — Cloudflare Worker with static assets.
// Serves the Gatsby `public/` build from the ASSETS binding.
// Admin API routes (/admin/*) are handled by the separate iamahsan-worker.
//
// Human verification: HTML navigations are gated behind a server-side
// Turnstile challenge. Unverified visitors get a challenge page; once they
// pass, a signed (HMAC) HttpOnly cookie is set and the real site is served.
// Known search-engine crawlers are let through to preserve SEO.

const SITEKEY = '0x4AAAAAAG5NNti0lsBK__WJ';
const VERIFY_ENDPOINT = '/api/verify-turnstile';
const COOKIE_NAME = 'cf_verified';
const COOKIE_TTL_SEC = 7 * 24 * 60 * 60; // 7 days
const COOKIE_VERSION = 'v1';
const EXPECTED_HOSTNAMES = new Set(['iamahsan.org', 'www.iamahsan.org']);

// Simple in-memory rate-limit for Turnstile verification (IP-based)
const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute
const MAX_ATTEMPTS = 5; // max verification attempts per IP per window
const rateMap = new Map(); // ip -> { count, first }

// Maximum entries to keep in the rate-limit map (prevent unbounded memory use)
const MAX_RATE_MAP_SIZE = 10_000;

/**
 * Remove all stale entries (older than the rate-limit window) from rateMap.
 * This is inherently bounded: the map is hard-capped at MAX_RATE_MAP_SIZE, so
 * the sweep runs at most ~10k iterations (O(cap)) and can never be an
 * unbounded DoS vector. Sweeping fully on each verification request guarantees
 * the size check below only ever counts active (non-stale) entries.
 */
function cleanUpRateMap(now) {
  for (const [k, e] of rateMap.entries()) {
    if (now - e.first > RATE_LIMIT_WINDOW_MS) {
      rateMap.delete(k);
    }
  }
}

// ---------------------------------------------------------------------------
// Signed cookie helpers (HMAC-SHA256). The value is
//   v1:<expiryUnixSeconds>.<hexSignature>
// Signed with the Turnstile secret, so clients cannot forge a valid cookie.
// ---------------------------------------------------------------------------
async function hmacKey(secret) {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

function toHex(bytes) {
  return [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function signValue(value, secret) {
  const key = await hmacKey(secret);
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(value)
  );
  return `${value}.${toHex(sig)}`;
}

async function verifySignedValue(signed, secret) {
  const dot = signed.lastIndexOf('.');
  if (dot <= 0) return false;
  const value = signed.slice(0, dot);
  const sigHex = signed.slice(dot + 1);
  if (!/^[0-9a-f]{64}$/.test(sigHex)) return false;
  const key = await hmacKey(secret);
  const expected = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(value)
  );
  const a = toHex(expected);
  let diff = a.length ^ sigHex.length;
  for (let i = 0; i < a.length && i < sigHex.length; i++) {
    diff |= a.charCodeAt(i) ^ sigHex.charCodeAt(i);
  }
  return diff === 0;
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      let decoded;
      try {
        decoded = decodeURIComponent(v);
      } catch (_) {
        continue; // malformed value — skip it, never let it crash the worker
      }
      out[k] = decoded;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Challenge page (self-contained; served by the Worker, no static assets)
// ---------------------------------------------------------------------------
function challengePage(returnTo) {
  const safeReturnTo = encodeURIComponent(returnTo || '/');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Just a moment… | iamahsan.org</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { height: 100%; }
  body {
    display: flex; align-items: center; justify-content: center;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    background: #0f1115; color: #e8e8ec;
  }
  .card {
    width: min(420px, 92vw); padding: 2.4rem 2rem; text-align: center;
    background: #16181d; border: 1px solid #2a2c34; border-radius: 14px;
    box-shadow: 0 24px 64px rgba(0,0,0,.5);
  }
  .mark {
    display: inline-flex; align-items: center; justify-content: center;
    width: 46px; height: 46px; border-radius: 50%;
    background: #1c1f26; color: #fede91; font-size: 1.5rem;
  }
  h1 { margin: 1rem 0 .25rem; font-size: 1.15rem; font-weight: 600; }
  p.sub { color: #9aa; font-size: .9rem; margin-bottom: 1.2rem; }
  .spinner {
    width: 34px; height: 34px; margin: 0 auto 1.2rem; border-radius: 50%;
    border: 3px solid #333; border-top-color: #fede91;
    animation: spin .8s linear infinite;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
  .widget { display: flex; justify-content: center; margin-bottom: 1.2rem; }
  .note { color: #9aa; font-size: .8rem; line-height: 1.5; }
  .foot { margin-top: 1rem; font-size: .75rem; letter-spacing: .4px;
          text-transform: uppercase; color: #8a8a95; }
</style>
    <link rel="icon" href="/favicon.ico" type="image/x-icon" />
</head>
<body>
  <div class="card" id="card">
    <div class="mark">✦</div>
    <h1>Checking your browser</h1>
    <p class="sub" id="status">Verifying you are human…</p>
    <div class="spinner" id="spin"></div>
            <button id="retry-btn" style="display:none;margin-top:0.5rem;">Retry</button>
    <div class="widget"><div id="turnstile-widget"></div></div>
    <p class="note">This site is protected by Cloudflare Turnstile. Please complete the challenge to continue.</p>
    <p class="foot">☁ Cloudflare</p>
  </div>
  <!--
    Note on SRI: Turnstile's api.js is served from Cloudflare's own CDN and
    302-redirects to a version-rotated URL (e.g. /g/<hash>/api.js). Per
    Cloudflare docs, proxying/caching this file breaks Turnstile when updates
    are released, so Subresource Integrity is intentionally NOT pinned here;
    the script is served by the same vendor that provides the security feature.
  -->
  <script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad" async defer onerror="onTurnstileScriptError()"></script>
  <script>
    window.__RETURN_TO = "${safeReturnTo}";
          // Turnstile load handlers
          function onTurnstileLoad() {
            if (window.turnstileReady) window.turnstileReady();
          }
          function onTurnstileScriptError() {
            const statusEl = document.getElementById('status');
            if (statusEl) statusEl.textContent = 'Verification script failed to load. Please retry.';
            const retryBtn = document.getElementById('retry-btn');
            if (retryBtn) retryBtn.style.display = 'inline-block';
          }
    const widget = document.getElementById('turnstile-widget');
    function fail() {
      document.getElementById('status').textContent = 'Verification failed. Please try again.';
      setTimeout(function(){ location.reload(); }, 1500);
    }
    window.turnstileReady = function () {
      window.turnstile.render(widget, {
        sitekey: "${SITEKEY}",
        theme: 'dark',
        callback: function (token) {
          document.getElementById('status').textContent = 'Verified — loading…';
          document.getElementById('spin').style.display = 'none';
          fetch("${VERIFY_ENDPOINT}", {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: token })
          }).then(function (r) { return r.json(); })
            .then(function (data) {
              if (data && data.ok) {
                // Only redirect to a safe relative path (starts with "/" but not "//").
                var target = '/';
                try {
                  var decoded = decodeURIComponent(window.__RETURN_TO || '');
                  if (decoded.indexOf('/') === 0 && decoded.indexOf('//') !== 0) {
                    target = decoded;
                  }
                } catch (_) { /* fall through to "/" */ }
                window.location.href = target;
              } else { fail(); }
            })
            .catch(fail);
        },
        'expired-callback': fail,
        'error-callback': fail
      });
    };
    if (window.turnstile) { window.turnstileReady(); }
    else {
      var prev = window.onload; window.onload = function(){ if (prev) prev(); window.turnstileReady(); };
    }
  </script>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Bot detection — use Cloudflare's server-side signals, never a client-supplied
// User-Agent header (which is trivially spoofable).
// ---------------------------------------------------------------------------
// A request that is not a static asset and not an API call is a page
// navigation and must pass the verification gate. This decision is based on
// the URL path alone (not the client-controlled Accept header).
function isPageRequest(url) {
  if (url.pathname.startsWith('/api/')) return false;
  if (/\.(js|css|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|otf|eot|map|json|xml|txt|webmanifest)$/i.test(url.pathname)) {
    return false;
  }
  return true;
}

// Cloudflare's verified-bot signal is computed server-side and cannot be
// spoofed by setting a User-Agent header. Search engines and other known good
// bots are let through for SEO; everything else is gated.
function isVerifiedBot(request) {
  const bm = request.cf?.botManagement;
  if (!bm) return false;
  return bm.verifiedBot === true || bm.goodBot === true || bm.isVerifiedBot === true;
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);

      // Bot Management: block low-score traffic (score 0-100, lower = more bot-like)
      const botScore = request.cf?.botScore ?? 99;
      // Allow verification endpoint even for low bot scores so visitors can complete Turnstile.
      if (botScore < 30 && !(request.method === 'POST' && url.pathname === VERIFY_ENDPOINT)) {
        return new Response('Bot detected', { status: 403 });
      }

      // Turnstile verification endpoint
      if (request.method === 'POST' && url.pathname === VERIFY_ENDPOINT) {
        const now = Date.now();
        cleanUpRateMap(now);
        if (rateMap.size >= MAX_RATE_MAP_SIZE) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Rate limit map full' }),
            { status: 429, headers: { 'Content-Type': 'application/json' } }
          );
        }

        const ip =
          request.headers.get('CF-Connecting-IP') || request.cf?.clientTcpIp;
        if (!ip) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Unable to determine client IP' }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }

        // Rate limiting per IP
        const entry = rateMap.get(ip);
        if (entry) {
          if (now - entry.first > RATE_LIMIT_WINDOW_MS) {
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
          return new Response(
            JSON.stringify({ ok: false, error: 'Rate limit exceeded' }),
            { status: 429, headers: { 'Content-Type': 'application/json' } }
          );
        }

        // Validate token format
        const { token } = await request.json();
        if (
          typeof token !== 'string' ||
          token.length === 0 ||
          token.length > 2048
        ) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Invalid token' }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }

        // Forward to Cloudflare Turnstile verification (URL-encoded safely)
        const secret = env.TURNSTILE_SECRET; // must be set via `wrangler secret`
        const params = new URLSearchParams({ secret, response: token });
          // Abortable fetch with timeout (10 seconds)
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 10000);
          // const verifyRes = await fetch(
            // `https://challenges.cloudflare.com/turnstile/v0/siteverify`,
            {
              // method: 'POST',
              // headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              // body: params.toString(),
              // signal: controller.signal,
            }
          );
          clearTimeout(timeoutId);
          if (!verifyRes.ok) {
            console.error('Siteverify HTTP error', verifyRes.status);
            return new Response(JSON.stringify({ ok: false, error: 'Verification request error' }), {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          const result = await verifyRes.json();
        const verifyRes = await fetch(
          `https://challenges.cloudflare.com/turnstile/v0/siteverify`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params.toString(),
          }
        );
        const result = await verifyRes.json();
          console.log('Turnstile siteverify response', result);

        if (result.success && secret) {
          if (!EXPECTED_HOSTNAMES.has(result.hostname)) {
            console.error('Unexpected hostname in Turnstile verification', result.hostname);
            return new Response(JSON.stringify({ ok: false, error: 'Hostname mismatch' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
          }
          // Issue a signed, HttpOnly cookie so returning visitors skip the challenge.
          const exp = Math.floor(Date.now() / 1000) + COOKIE_TTL_SEC;
          const signed = await signValue(
            `${COOKIE_VERSION}:${exp}`,
            secret
          );
          const cookie = `${COOKIE_NAME}=${signed}; Path=/; Max-Age=${COOKIE_TTL_SEC}; Secure; HttpOnly; SameSite=Strict`;
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Set-Cookie': cookie,
            },
          });
        }
        return new Response(JSON.stringify({ ok: false }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // CORS preflight
      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': 'https://iamahsan.org',
            'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS, POST',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          },
        });
      }

      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method Not Allowed', { status: 405 });
      }

      // Server-side verification gate for page navigations.
      // The decision uses the URL path only (never the client-controlled
      // Accept header), and known good bots are identified via Cloudflare's
      // server-side bot signal, not a spoofable User-Agent.
      if (isPageRequest(url) && !isVerifiedBot(request)) {
        const cookies = parseCookies(request.headers.get('Cookie'));
        const cookieVal = cookies[COOKIE_NAME];
        let valid = false;
        if (cookieVal && env.TURNSTILE_SECRET) {
          const parts = cookieVal.split('.');
          if (parts.length === 2) {
            const value = parts[0];
            const exp = parseInt(value.split(':')[1], 10);
            if (
              value.startsWith(`${COOKIE_VERSION}:`) &&
              Number.isFinite(exp) &&
              exp > Math.floor(Date.now() / 1000) &&
              (await verifySignedValue(cookieVal, env.TURNSTILE_SECRET))
            ) {
              valid = true;
            }
          }
        }
        if (!valid) {
          return new Response(challengePage(url.pathname + url.search), {
            status: 403,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
            },
          });
        }
      }

      // Existing static asset handling
      if (env.ASSETS) {
        return await env.ASSETS.fetch(request);
      }
      return new Response('Not found', { status: 404 });
    } catch (e) {
      console.error(e);
      return new Response(
        JSON.stringify({ error: 'Internal server error' }),
        {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }
  },
};
