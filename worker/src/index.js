// Secrets required (set via: npx wrangler secret put <NAME>):
//   ADMIN_PASSWORD  – your admin login password
//   JWT_SECRET      – random string used to sign session tokens
//   GH_TOKEN        – fine-grained PAT with Contents: read & write on mherub004/iamahsan

const OWNER  = "mherub004";
const REPO   = "iamahsan";
const BRANCH = "main";

// ── HMAC-SHA256 helpers ──────────────────────────────────────────────────────

async function importKey(secret) {
  return crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]
  );
}

function constantTimeEqual(a, b) {
  const x = new TextEncoder().encode(typeof a === "string" ? a : "");
  const y = new TextEncoder().encode(typeof b === "string" ? b : "");
  let mismatch = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    mismatch |= (x[i] || 0) ^ (y[i] || 0);
  }
  return mismatch === 0;
}

async function signToken(payload, secret) {
  const key = await importKey(secret);
  const sig  = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return btoa(payload) + "." + btoa(String.fromCharCode(...new Uint8Array(sig)));
}

async function verifyToken(token, secret) {
  const dot = token.indexOf(".");
  if (dot === -1) throw new Error("malformed token");
  const payload = atob(token.slice(0, dot));
  const sigB64  = token.slice(dot + 1);
  const key     = await importKey(secret);
  let signature;
  try { signature = Uint8Array.from(atob(sigB64), c => c.charCodeAt(0)); }
  catch { throw new Error("invalid signature"); }
  if (!(await crypto.subtle.verify("HMAC", key, signature, new TextEncoder().encode(payload)))) throw new Error("invalid signature");
  const parsed = JSON.parse(payload);
  if (Date.now() > parsed.exp) throw new Error("token expired");
  return parsed;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}

async function requireAuth(request, env) {
  if (typeof env.JWT_SECRET !== "string" || env.JWT_SECRET.length < 32) return "Authentication is not configured";
  const auth  = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return "Missing token";
  try { await verifyToken(token, env.JWT_SECRET); return null; }
  catch (e) { return e.message; }
}

// ── GitHub API helpers ───────────────────────────────────────────────────────

function ghToken(env) {
  return (env.GH_TOKEN || "").trim();
}

const GH_HEADERS = (env) => ({
  "Authorization": "Bearer " + ghToken(env),
  "Accept": "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "iamahsan-worker/1.0"
});

async function ghGet(path, env) {
  const r = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/${path}`, {
    headers: GH_HEADERS(env),
    cf: { cacheEverything: false }
  });
  return r;
}

async function getSha(filePath, env) {
  const r = await ghGet(`contents/${filePath}?ref=${BRANCH}`, env);
  if (r.status === 404) return null;
  if (!r.ok) {
    let msg = ""; try { msg = (await r.json()).message; } catch {}
    throw new Error(`GitHub ${r.status} reading ${filePath}${msg ? ": " + msg : ""}`);
  }
  return (await r.json()).sha;
}

async function putFile(filePath, b64Content, message, env) {
  const sha  = await getSha(filePath, env);
  const body = { message, content: b64Content, branch: BRANCH };
  if (sha) body.sha = sha;
  const r = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${filePath}`, {
    method: "PUT",
    headers: { ...GH_HEADERS(env), "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!r.ok) {
    let msg = ""; try { msg = (await r.json()).message; } catch {}
    throw new Error(`GitHub ${r.status}${msg ? ": " + msg : ""}`);
  }
  return r.json();
}

async function deleteFile(filePath, message, env) {
  const sha = await getSha(filePath, env);
  if (!sha) return; // already gone
  const r = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${filePath}`, {
    method: "DELETE",
    headers: { ...GH_HEADERS(env), "Content-Type": "application/json" },
    body: JSON.stringify({ message, sha, branch: BRANCH })
  });
  if (!r.ok) {
    let msg = ""; try { msg = (await r.json()).message; } catch {}
    throw new Error(`GitHub ${r.status}${msg ? ": " + msg : ""}`);
  }
}

function utf8ToB64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = ""; bytes.forEach(b => bin += String.fromCharCode(b));
  return btoa(bin);
}

async function bufferToB64(buffer) {
  const bytes = new Uint8Array(buffer);
  let bin = ""; bytes.forEach(b => bin += String.fromCharCode(b));
  return btoa(bin);
}

// ── Route handlers ───────────────────────────────────────────────────────────

async function handleAuth(request, env) {
  if (typeof env.ADMIN_PASSWORD !== "string" || env.ADMIN_PASSWORD.length < 12 ||
      typeof env.JWT_SECRET !== "string" || env.JWT_SECRET.length < 32) {
    return json({ error: "auth_not_configured" }, 503);
  }
  const raw = await request.text();
  if (raw.length > 2048) return json({ error: "Request too large" }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: "Invalid JSON" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      typeof body.password !== "string" || body.password.length > 1024 ||
      !constantTimeEqual(body.password, env.ADMIN_PASSWORD || "")) {
    return json({ error: "Invalid password" }, 401);
  }
  const payload = JSON.stringify({ sub: "admin", exp: Date.now() + 8 * 3600 * 1000 });
  const token = await signToken(payload, env.JWT_SECRET);
  return json({ token });
}

async function handleSaveContent(request, env) {
  const err = await requireAuth(request, env);
  if (err) return json({ error: err }, 401);
  let data;
  try { data = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const b64 = utf8ToB64(JSON.stringify(data, null, 2) + "\n");
  await putFile("content.json", b64, "Admin: update site content", env);
  return json({ ok: true });
}

async function handleUploadCv(request, env) {
  const err = await requireAuth(request, env);
  if (err) return json({ error: err }, 401);
  let formData;
  try { formData = await request.formData(); } catch { return json({ error: "Invalid form data" }, 400); }
  const file = formData.get("file");
  if (!file) return json({ error: "No file provided" }, 400);
  if (file.size > 10 * 1024 * 1024) return json({ error: "File too large (max 10 MB)" }, 400);
  const b64 = await bufferToB64(await file.arrayBuffer());
  await putFile("cv/Mherub_Ahsan_CV.pdf", b64, "Admin: replace CV", env);
  return json({ ok: true });
}

async function handleDeleteCv(request, env) {
  const err = await requireAuth(request, env);
  if (err) return json({ error: err }, 401);
  await deleteFile("cv/Mherub_Ahsan_CV.pdf", "Admin: delete CV", env);
  return json({ ok: true });
}

async function handleCvStatus(request, env) {
  const sha = await getSha("cv/Mherub_Ahsan_CV.pdf", env);
  return json({ exists: sha !== null });
}

// ── Main ─────────────────────────────────────────────────────────────────────

const CORS = {
  "Access-Control-Allow-Origin": "https://iamahsan.org",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function addCors(response) {
  const r = new Response(response.body, response);
  Object.entries(CORS).forEach(([k, v]) => r.headers.set(k, v));
  return r;
}

export default {
  async fetch(request, env) {
    try {
      const requestUrl = new URL(request.url);
      if (requestUrl.hostname !== "iamahsan.org" && requestUrl.hostname !== "localhost" && requestUrl.hostname !== "127.0.0.1") {
        return new Response("Not found", { status: 404 });
      }
      const { pathname } = requestUrl;
      const method = request.method;

      if (method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

      let response;
      if (pathname === "/admin/auth"              && method === "POST")   response = await handleAuth(request, env);
      else if (pathname === "/admin/save-content" && method === "POST")   response = await handleSaveContent(request, env);
      else if (pathname === "/admin/upload-cv"    && method === "POST")   response = await handleUploadCv(request, env);
      else if (pathname === "/admin/delete-cv"    && method === "DELETE") response = await handleDeleteCv(request, env);
      else if (pathname === "/admin/cv-status"    && method === "GET")    response = await handleCvStatus(request, env);
      else if (env.ASSETS) response = await env.ASSETS.fetch(request);
      else response = new Response("Not found", { status: 404 });

      return addCors(response);
    } catch (e) {
      return new Response(JSON.stringify({ error: e.message }), {
        status: 500,
        headers: { "Content-Type": "application/json", ...CORS }
      });
    }
  }
};
