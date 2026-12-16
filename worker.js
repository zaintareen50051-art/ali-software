const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS }
  });
}

function normalizePhone(val) {
  let d = String(val || "").replace(/[^0-9]/g, "");
  if (!d) return "";
  if (d.startsWith("0092")) d = "0" + d.slice(4);
  else if (d.startsWith("92") && d.length === 12) d = "0" + d.slice(2);
  else if (d.length === 10 && !d.startsWith("0")) d = "0" + d;
  return d;
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    // GET /api/sync?phone=03001234567 -> KV se customer data load karna
    if (url.pathname === "/api/sync" && request.method === "GET") {
      const phone = normalizePhone(url.searchParams.get("phone") || "");
      if (!phone) return jsonResp({ ok: false, error: "Phone number required" }, 400);
      if (!env.ALI_KV) return jsonResp({ ok: false, error: "ALI_KV binding missing" }, 500);

      const raw = await env.ALI_KV.get("CUST_DATA_" + phone);
      return jsonResp({
        ok: true,
        phone,
        data: raw ? JSON.parse(raw) : null
      });
    }

    // POST /api/sync -> KV mein customer data save/update karna
    if (url.pathname === "/api/sync" && request.method === "POST") {
      try {
        if (!env.ALI_KV) return jsonResp({ ok: false, error: "ALI_KV binding missing" }, 500);

        const body = await request.json();
        const phone = normalizePhone(body.phone || "");
        if (!phone) return jsonResp({ ok: false, error: "Phone number required" }, 400);

        const kvKey = "CUST_DATA_" + phone;
        const existingRaw = await env.ALI_KV.get(kvKey);
        const existing = existingRaw ? JSON.parse(existingRaw) : {};

        const record = {
          phone,
          username: body.username !== undefined ? body.username : (existing.username || ""),
          password: body.password !== undefined ? body.password : (existing.password || ""),
          activeKey: body.activeKey !== undefined ? body.activeKey : (existing.activeKey || ""),
          expiresAt: body.expiresAt !== undefined ? body.expiresAt : (existing.expiresAt || 0),
          shopConfig: body.shopConfig || existing.shopConfig || null,
          orders: Array.isArray(body.orders) ? body.orders : (existing.orders || []),
          updatedAt: new Date().toISOString()
        };

        await env.ALI_KV.put(kvKey, JSON.stringify(record));
        return jsonResp({ ok: true, phone, updatedAt: record.updatedAt });
      } catch (err) {
        return jsonResp({ ok: false, error: err.message || "Sync failed" }, 500);
      }
    }

    // Baqi sab requests ke liye static assets serve karein
    if (env.ASSETS && typeof env.ASSETS.fetch === "function") {
      return env.ASSETS.fetch(request);
    }

    return new Response("ALI SOFTWARE Worker Active", { status: 200 });
  }
};