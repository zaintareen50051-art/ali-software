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

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

async function updateAdminIndex(kv, record) {
  const indexKey = "ADMIN_CUSTOMERS_INDEX";
  const raw = await kv.get(indexKey);
  const list = raw ? JSON.parse(raw) : [];

  const summary = {
    phone: record.phone,
    username: record.username || "",
    activeKey: record.activeKey || "",
    expiresAt: record.expiresAt || 0,
    shopName: (record.shopConfig && (record.shopConfig.shopName || record.shopConfig.name)) || "",
    ordersCount: Array.isArray(record.orders) ? record.orders.length : 0,
    updatedAt: record.updatedAt
  };

  const idx = list.findIndex((item) => item.phone === record.phone);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...summary };
  } else {
    list.unshift(summary);
  }

  await kv.put(indexKey, JSON.stringify(list));
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (!env.ALI_KV) {
      return jsonResp({ ok: false, error: "ALI_KV binding missing" }, 500);
    }

    // GET /api/sync?phone=03001234567 -> Customer ka latest data load karna
    if (url.pathname === "/api/sync" && request.method === "GET") {
      const phone = normalizePhone(url.searchParams.get("phone") || "");
      if (!phone) return jsonResp({ ok: false, error: "Phone number required" }, 400);

      const raw = await env.ALI_KV.get("CUST_DATA_" + phone);
      return jsonResp({
        ok: true,
        phone,
        data: raw ? JSON.parse(raw) : null
      });
    }

    // POST /api/sync -> Customer ka data save/update + admin list + daily backup
    if (url.pathname === "/api/sync" && request.method === "POST") {
      try {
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
          shopConfig: body.shopConfig !== undefined ? body.shopConfig : (existing.shopConfig || null),
          orders: Array.isArray(body.orders) ? body.orders : (existing.orders || []),
          updatedAt: new Date().toISOString()
        };

        await env.ALI_KV.put(kvKey, JSON.stringify(record));
        await env.ALI_KV.put("CUST_BACKUP_" + phone + "_" + todayKey(), JSON.stringify(record));
        await updateAdminIndex(env.ALI_KV, record);

        return jsonResp({ ok: true, phone, updatedAt: record.updatedAt });
      } catch (err) {
        return jsonResp({ ok: false, error: err.message || "Sync failed" }, 500);
      }
    }

    // GET /api/admin/customers -> Sab synced customers ki list
    if (url.pathname === "/api/admin/customers" && request.method === "GET") {
      const raw = await env.ALI_KV.get("ADMIN_CUSTOMERS_INDEX");
      return jsonResp({
        ok: true,
        customers: raw ? JSON.parse(raw) : []
      });
    }

    // GET /api/admin/data?phone=03001234567 -> Kisi customer ka poora data + aaj ka backup
    if (url.pathname === "/api/admin/data" && request.method === "GET") {
      const phone = normalizePhone(url.searchParams.get("phone") || "");
      if (!phone) return jsonResp({ ok: false, error: "Phone number required" }, 400);

      const currentRaw = await env.ALI_KV.get("CUST_DATA_" + phone);
      const backupRaw = await env.ALI_KV.get("CUST_BACKUP_" + phone + "_" + todayKey());

      return jsonResp({
        ok: true,
        phone,
        data: currentRaw ? JSON.parse(currentRaw) : null,
        todayBackup: backupRaw ? JSON.parse(backupRaw) : null
      });
    }

    // Baqi sab requests ke liye static assets serve karein
    if (env.ASSETS && typeof env.ASSETS.fetch === "function") {
      return env.ASSETS.fetch(request);
    }

    return new Response("ALI SOFTWARE Worker Active", { status: 200 });
  }
};