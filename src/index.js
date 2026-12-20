export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (url.pathname === "/api/sync") {
      const auth = request.headers.get("X-Sync-Token") || "";
      if (!env.SYNC_TOKEN || auth !== env.SYNC_TOKEN) {
        return jsonResponse({ ok: false, error: "Unauthorized" }, 401);
      }

      const region = url.searchParams.get("region") === "mo" ? "mo" : "hk";
      const key = `m6_backup_${region}`;

      if (request.method === "GET") {
        const raw = env.M6_KV ? await env.M6_KV.get(key) : null;
        return jsonResponse({
          ok: true,
          region,
          data: raw ? JSON.parse(raw) : null,
        });
      }

      if (request.method === "POST") {
        if (!env.M6_KV) {
          return jsonResponse({ ok: false, error: "KV binding M6_KV missing" }, 500);
        }
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== "object") {
          return jsonResponse({ ok: false, error: "Invalid JSON" }, 400);
        }
        const payload = {
          updatedAt: new Date().toISOString(),
          region,
          historyRecords: Array.isArray(body.historyRecords) ? body.historyRecords : [],
          analysisRecords: Array.isArray(body.analysisRecords) ? body.analysisRecords : [],
          simSnapshots: Array.isArray(body.simSnapshots) ? body.simSnapshots : [],
        };
        await env.M6_KV.put(key, JSON.stringify(payload));
        return jsonResponse({ ok: true, region, updatedAt: payload.updatedAt });
      }

      return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  },
};

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,X-Sync-Token",
  };
}

function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(),
    },
  });
}