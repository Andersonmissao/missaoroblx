const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");
const { del } = require("@vercel/blob");
const { sql } = require("@vercel/postgres");

const COOKIE = "admin_session";
var dashboardSchemaPromise = null;
var schemaPromises = Object.create(null);

function json(res, status, data, headers) {
  res.writeHead(status, Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, headers || {}));
  res.end(JSON.stringify(data));
}

function fail(res, status, message) { return json(res, status, { error: message }); }
function text(value, max) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }
function number(value, fallback) { var parsed = Number(value); return Number.isInteger(parsed) && parsed > 0 && parsed <= 1000000 ? parsed : fallback; }
function ensureOnce(key, initialize) {
  if (!schemaPromises[key]) {
    schemaPromises[key] = Promise.resolve().then(initialize).catch(function (error) {
      schemaPromises[key] = null;
      throw error;
    });
  }
  return schemaPromises[key];
}
function publicPedido(row) {
  return { id: row.id, nick_roblox: row.nick_roblox, quantidade_robux: row.quantidade_robux, informacoes: row.informacoes, status: row.status, missao_iniciada: Boolean(row.tiktok_inicio), data_criacao: row.data_criacao, data_atualizacao: row.data_atualizacao };
}
function adminPedido(row) {
  return { id: row.id, nick_roblox: row.nick_roblox, missao_iniciada: Boolean(row.tiktok_inicio), tipo_missao: row.tipo_missao, data_criacao: row.data_criacao, repeticoes: row.repeticoes };
}
function parseCookies(req) {
  var result = {};
  String(req.headers.cookie || "").split(";").forEach(function (part) {
    var pieces = part.trim().split("=");
    if (pieces.length > 1) result[pieces.shift()] = decodeURIComponent(pieces.join("="));
  });
  return result;
}
function sign(value) { return value + "." + crypto.createHmac("sha256", process.env.ADMIN_PASSWORD || "").update(value).digest("hex"); }
function isAdmin(req) {
  var token = parseCookies(req)[COOKIE] || "";
  var pieces = token.split(".");
  if (pieces.length !== 2 || !pieces[0] || !process.env.ADMIN_PASSWORD) return false;
  var expected = sign(pieces[0]).split(".")[1];
  return pieces[1].length === expected.length && crypto.timingSafeEqual(Buffer.from(pieces[1]), Buffer.from(expected)) && Number(pieces[0]) > Date.now();
}
function requireAdmin(req, res) { if (!isAdmin(req)) { fail(res, 401, "Acesso administrativo necessário."); return false; } return true; }
function readBody(req) {
  return new Promise(function (resolve, reject) {
    var chunks = []; var total = 0;
    req.on("data", function (chunk) { total += chunk.length; if (total > 1024 * 1024) { reject(new Error("body_too_large")); req.destroy(); return; } chunks.push(chunk); });
    req.on("end", function () { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch (error) { reject(error); } });
    req.on("error", reject);
  });
}
async function cleanupComprovante(ref) {
  if (!ref) return;
  if (/^https?:\/\//i.test(ref)) {
    try { await del(ref); } catch (error) {}
    return;
  }
  try { fs.unlinkSync(path.resolve(process.cwd(), ref)); } catch (error) {}
}
function ensureSchema() {
  return ensureOnce("pedidos", function () {
    return sql.query("CREATE TABLE IF NOT EXISTS pedidos (id BIGSERIAL PRIMARY KEY, nick_roblox TEXT NOT NULL, quantidade_robux INTEGER NOT NULL DEFAULT 30000, informacoes TEXT, comprovante TEXT, status TEXT NOT NULL DEFAULT 'Pendente', data_criacao TIMESTAMPTZ NOT NULL DEFAULT NOW(), data_atualizacao TIMESTAMPTZ NOT NULL DEFAULT NOW(), tiktok_inicio BIGINT, CHECK (quantidade_robux > 0 AND quantidade_robux <= 1000000), CHECK (status IN ('Pendente', 'Concluído')))");
  });
}
function ensurePromotionSchema() {
  return ensureOnce("promocao", function () {
    return sql.query("CREATE TABLE IF NOT EXISTS promocao (id INTEGER PRIMARY KEY CHECK (id = 1), ativa BOOLEAN NOT NULL DEFAULT FALSE, quantidade_robux INTEGER NOT NULL DEFAULT 30000 CHECK (quantidade_robux > 0 AND quantidade_robux <= 1000000), quantidade_usuarios INTEGER NOT NULL DEFAULT 1 CHECK (quantidade_usuarios > 0 AND quantidade_usuarios <= 1000000), quantidade_usuarios_total INTEGER NOT NULL DEFAULT 1 CHECK (quantidade_usuarios_total > 0 AND quantidade_usuarios_total <= 1000000))")
      .then(function () { return sql.query("ALTER TABLE promocao ADD COLUMN IF NOT EXISTS quantidade_usuarios_total INTEGER NOT NULL DEFAULT 1 CHECK (quantidade_usuarios_total > 0 AND quantidade_usuarios_total <= 1000000)"); })
      .then(function () { return sql.query("UPDATE promocao SET quantidade_usuarios_total = quantidade_usuarios WHERE quantidade_usuarios_total < quantidade_usuarios"); })
      .then(function () { return sql.query("INSERT INTO promocao (id, ativa, quantidade_robux, quantidade_usuarios) VALUES (1, FALSE, 30000, 1) ON CONFLICT (id) DO NOTHING"); });
  });
}
const DEFAULT_TIKTOK_URL = process.env.TIKTOK_MISSION_URL || "https://www.tiktok.com/";
function ensureSiteConfigSchema() {
  return ensureOnce("configuracao_site", function () {
    return sql.query("CREATE TABLE IF NOT EXISTS configuracao_site (id INTEGER PRIMARY KEY CHECK (id = 1), tiktok_url TEXT NOT NULL, tiktok_url_ios TEXT)")
      .then(function () { return sql.query("ALTER TABLE configuracao_site ADD COLUMN IF NOT EXISTS tiktok_url_ios TEXT"); })
      .then(function () { return sql.query("UPDATE configuracao_site SET tiktok_url_ios = tiktok_url WHERE tiktok_url_ios IS NULL"); })
      .then(function () { return sql.query("ALTER TABLE configuracao_site ALTER COLUMN tiktok_url_ios SET NOT NULL"); })
      .then(function () { return sql.query("INSERT INTO configuracao_site (id, tiktok_url, tiktok_url_ios) VALUES (1, $1, $2) ON CONFLICT (id) DO NOTHING", [DEFAULT_TIKTOK_URL, DEFAULT_TIKTOK_URL]); });
  });
}
function validHttpUrl(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 2048) return null;
  try {
    var parsed = new URL(value.trim());
    if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || !parsed.hostname || parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch (error) { return null; }
}
async function readTikTokUrl(res) {
  try {
    await ensureSiteConfigSchema();
    var result = await sql.query("SELECT tiktok_url FROM configuracao_site WHERE id = 1");
    return json(res, 200, { url: result.rows[0].tiktok_url }, { "Cache-Control": "public, max-age=15, s-maxage=30, stale-while-revalidate=30" });
  } catch (error) {
    console.error("Falha ao carregar link do TikTok", error);
    return fail(res, 500, "Não foi possível carregar o link do TikTok.");
  }
}
async function saveTikTokUrl(req, res) {
  if (!requireAdmin(req, res)) return;
  var body;
  try { body = await readBody(req); } catch (error) { return fail(res, 400, "Link inválido."); }
  var tiktokUrl = validHttpUrl(body && body.url);
  if (!tiktokUrl) return fail(res, 400, "Informe um link HTTP ou HTTPS válido.");
  try {
    await ensureSiteConfigSchema();
    await sql.query("UPDATE configuracao_site SET tiktok_url = $1 WHERE id = 1", [tiktokUrl]);
    return json(res, 200, { url: tiktokUrl });
  } catch (error) {
    console.error("Falha ao salvar link do TikTok", error);
    return fail(res, 500, "Não foi possível atualizar o link do TikTok.");
  }
}
async function saveIosTikTokUrl(req, res) {
  if (!requireAdmin(req, res)) return;
  var body;
  try { body = await readBody(req); } catch (error) { return fail(res, 400, "Link inválido."); }
  var tiktokUrl = validHttpUrl(body && body.url);
  if (!tiktokUrl) return fail(res, 400, "Informe um link HTTP ou HTTPS válido.");
  try {
    await ensureSiteConfigSchema();
    await sql.query("UPDATE configuracao_site SET tiktok_url_ios = $1 WHERE id = 1", [tiktokUrl]);
    return json(res, 200, { url: tiktokUrl });
  } catch (error) {
    console.error("Falha ao salvar link do TikTok para iOS", error);
    return fail(res, 500, "Não foi possível atualizar o link do TikTok para iOS.");
  }
}
function publicPromotion(row) {
  return { ativa: row.ativa, quantidade_robux: row.quantidade_robux, quantidade_usuarios: row.quantidade_usuarios, quantidade_usuarios_total: row.quantidade_usuarios_total };
}
async function readPromotion(res) {
  try {
    await ensurePromotionSchema();
    var result = await sql.query("SELECT ativa, quantidade_robux, quantidade_usuarios, quantidade_usuarios_total FROM promocao WHERE id = 1");
    return json(res, 200, { promocao: publicPromotion(result.rows[0]) }, { "Cache-Control": "public, max-age=15, s-maxage=30, stale-while-revalidate=30" });
  } catch (error) {
    console.error("Falha ao carregar promoção", error);
    return fail(res, 500, "Não foi possível carregar a promoção.");
  }
}
async function readSiteState(res) {
  try {
    await Promise.all([ensurePromotionSchema(), ensureSiteConfigSchema()]);
    var result = await sql.query("SELECT p.ativa, p.quantidade_robux, p.quantidade_usuarios, p.quantidade_usuarios_total, c.tiktok_url, c.tiktok_url_ios FROM promocao p CROSS JOIN configuracao_site c WHERE p.id = 1 AND c.id = 1");
    var state = result.rows[0];
    return json(res, 200, { url: state.tiktok_url, url_ios: state.tiktok_url_ios, promocao: publicPromotion(state) }, { "Cache-Control": "public, max-age=0, s-maxage=1" });
  } catch (error) {
    console.error("Falha ao carregar configurações públicas", error);
    return fail(res, 500, "Não foi possível carregar as configurações do site.");
  }
}
async function savePromotion(req, res) {
  if (!requireAdmin(req, res)) return;
  var promotion;
  try { promotion = await readBody(req); } catch (error) { return fail(res, 400, "Dados da promoção inválidos."); }
  if (!promotion || typeof promotion.ativa !== "boolean" || !Number.isInteger(promotion.quantidade_robux) || promotion.quantidade_robux < 1 || promotion.quantidade_robux > 1000000 || !Number.isInteger(promotion.quantidade_usuarios) || promotion.quantidade_usuarios < 1 || promotion.quantidade_usuarios > 1000000 || !Number.isInteger(promotion.quantidade_usuarios_total) || promotion.quantidade_usuarios_total < promotion.quantidade_usuarios || promotion.quantidade_usuarios_total > 1000000) {
    return fail(res, 400, "Informe quantidades válidas: o total de usuários deve ser igual ou maior que a quantidade atual.");
  }
  try {
    await ensurePromotionSchema();
    var result = await sql.query("INSERT INTO promocao (id, ativa, quantidade_robux, quantidade_usuarios, quantidade_usuarios_total) VALUES (1, $1, $2, $3, $4) ON CONFLICT (id) DO UPDATE SET ativa = EXCLUDED.ativa, quantidade_robux = EXCLUDED.quantidade_robux, quantidade_usuarios = EXCLUDED.quantidade_usuarios, quantidade_usuarios_total = EXCLUDED.quantidade_usuarios_total RETURNING ativa, quantidade_robux, quantidade_usuarios, quantidade_usuarios_total", [promotion.ativa, promotion.quantidade_robux, promotion.quantidade_usuarios, promotion.quantidade_usuarios_total]);
    return json(res, 200, { promocao: publicPromotion(result.rows[0]) });
  } catch (error) {
    console.error("Falha ao salvar promoção", error);
    return fail(res, 500, "Não foi possível salvar a promoção.");
  }
}
async function adminDashboard(req, res) {
  if (!requireAdmin(req, res)) return;
  var page = Number(new URL(req.url, "https://vercel.local").searchParams.get("page") || 0);
  if (!Number.isSafeInteger(page) || page < 0 || page > 10000) return fail(res, 400, "Página inválida.");
  if (!dashboardSchemaPromise) {
    dashboardSchemaPromise = Promise.all([ensureSchema(), ensurePromotionSchema(), ensureSiteConfigSchema()]).catch(function (error) {
      dashboardSchemaPromise = null;
      throw error;
    });
  }
  try {
    await dashboardSchemaPromise;
    var pageSize = 50;
    var results = await Promise.all([
      sql.query("SELECT recentes.id, recentes.nick_roblox, recentes.tiktok_inicio, recentes.data_criacao, recentes.repeticoes, CASE WHEN origens.primeiro_temu_id IS NULL THEN 'TikTok' WHEN origens.primeiro_tiktok_id IS NULL THEN 'Temu' WHEN origens.primeiro_temu_id < origens.primeiro_tiktok_id THEN 'Temu+TikTok' ELSE 'TikTok+Temu' END AS tipo_missao FROM (SELECT id, nick_roblox, tiktok_inicio, data_criacao, COUNT(*) OVER (PARTITION BY LOWER(nick_roblox)) AS repeticoes, ROW_NUMBER() OVER (PARTITION BY LOWER(nick_roblox) ORDER BY data_criacao DESC, id DESC) AS ordem_nick FROM pedidos) recentes JOIN (SELECT LOWER(nick_roblox) AS nick_key, MIN(CASE WHEN LOWER(COALESCE(informacoes, '')) LIKE '%temu%' OR LOWER(COALESCE(informacoes, '')) LIKE '%(ios)%' THEN id END) AS primeiro_temu_id, MIN(CASE WHEN LOWER(COALESCE(informacoes, '')) NOT LIKE '%temu%' AND LOWER(COALESCE(informacoes, '')) NOT LIKE '%(ios)%' THEN id END) AS primeiro_tiktok_id FROM pedidos GROUP BY LOWER(nick_roblox)) origens ON origens.nick_key = LOWER(recentes.nick_roblox) WHERE recentes.ordem_nick = 1 ORDER BY recentes.data_criacao DESC, recentes.id DESC LIMIT $1 OFFSET $2", [pageSize + 1, page * pageSize]),
      sql.query("SELECT COUNT(DISTINCT LOWER(nick_roblox)) AS total FROM pedidos"),
      sql.query("SELECT ativa, quantidade_robux, quantidade_usuarios, quantidade_usuarios_total FROM promocao WHERE id = 1"),
      sql.query("SELECT tiktok_url, tiktok_url_ios FROM configuracao_site WHERE id = 1")
    ]);
    return json(res, 200, {
      pedidos: results[0].rows.slice(0, pageSize).map(adminPedido),
      hasMore: results[0].rows.length > pageSize,
      totalPages: Math.max(1, Math.ceil(Number(results[1].rows[0].total) / pageSize)),
      totalNicks: Number(results[1].rows[0].total),
      promocao: publicPromotion(results[2].rows[0]),
      url: results[3].rows[0].tiktok_url,
      url_ios: results[3].rows[0].tiktok_url_ios
    });
  } catch (error) {
    console.error("Falha ao carregar painel administrativo", error);
    return fail(res, 500, "Não foi possível carregar o painel administrativo.");
  }
}
async function createPedido(req, res) {
  try {
    var fields = await readBody(req);
    var nick = text(fields && fields.nick_roblox, 20);
    if (!/^[A-Za-z0-9_]{3,20}$/.test(nick)) return fail(res, 400, "Nick Roblox inválido.");
    await ensureSchema();
    if (fields.verificar_repeticao_android === true) {
      var repeatCount = await sql.query("SELECT COUNT(*) AS total FROM pedidos WHERE LOWER(nick_roblox) = LOWER($1)", [nick]);
      return json(res, 200, { missao_2_sugerida: Number(repeatCount.rows[0].total) === 2 });
    }
    var pedidoId = Number(fields.pedido_id || 0);
    if (!pedidoId) {
      var quantity = number(fields.quantidade_robux, 30000);
      var info = text(fields.informacoes || "", 2000);
      var created = await sql.query("INSERT INTO pedidos (nick_roblox, quantidade_robux, informacoes, status, tiktok_inicio) VALUES ($1, $2, $3, 'Pendente', $4) RETURNING *", [nick, quantity, info || null, Date.now()]);
      return json(res, 201, { pedido: publicPedido(created.rows[0]) });
    }
    if (!Number.isInteger(pedidoId) || pedidoId <= 0) return fail(res, 400, "Pedido inválido.");
    var updated = await sql.query("UPDATE pedidos SET status = 'Concluído', data_atualizacao = NOW() WHERE id = $1 AND nick_roblox = $2 AND status = 'Pendente' AND tiktok_inicio <= $3 RETURNING *", [pedidoId, nick, Date.now() - 10000]);
    if (!updated.rowCount) {
      var existing = await sql.query("SELECT * FROM pedidos WHERE id = $1 AND nick_roblox = $2", [pedidoId, nick]);
      if (existing.rowCount && existing.rows[0].status === "Concluído") return json(res, 200, { pedido: publicPedido(existing.rows[0]) });
      return fail(res, 409, "Aguarde a confirmação da missão antes de continuar.");
    }
    return json(res, 200, { pedido: publicPedido(updated.rows[0]) });
  } catch (error) {
    if (error.message === "body_too_large") return fail(res, 413, "Os dados do pedido são muito grandes.");
    if (error instanceof SyntaxError) return fail(res, 400, "Dados do pedido inválidos.");
    console.error("Falha ao criar pedido", error); return fail(res, 500, "Não foi possível registrar o pedido.");
  }
}
async function robloxProfile(url, res) {
  var username = text(url.searchParams.get("username"), 20);
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return fail(res, 400, "Informe um username válido.");
  try {
    var response = await fetch("https://users.roblox.com/v1/usernames/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }) });
    if (response.status === 429) return fail(res, 429, "Limite de buscas do Roblox atingido.");
    if (!response.ok) return fail(res, 502, "Não foi possível consultar o Roblox.");
    var payload = await response.json(); var user = payload && payload.data && payload.data[0];
    if (!user) return fail(res, 404, "Usuário não encontrado.");
    var avatarUrl = "https://www.roblox.com/headshot-thumbnail/image?userId=" + encodeURIComponent(user.id) + "&width=150&height=150&format=png";
    try {
      var avatarResponse = await fetch("https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=" + encodeURIComponent(user.id) + "&size=150x150&format=Png&isCircular=false");
      if (avatarResponse.ok) {
        var avatarPayload = await avatarResponse.json(); var avatar = avatarPayload && avatarPayload.data && avatarPayload.data[0];
        if (avatar && avatar.imageUrl) avatarUrl = avatar.imageUrl;
      }
    } catch (error) { console.warn("Falha ao consultar miniatura do Roblox; usando URL alternativa.", error.message); }
    return json(res, 200, { id: user.id, name: user.name, displayName: user.displayName, avatarUrl: avatarUrl }, { "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=3600" });
  } catch (error) { return fail(res, 502, "Não foi possível conectar ao Roblox agora."); }
}
async function robloxAvatar(url, res) {
  var username = text(url.searchParams.get("username"), 20);
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return fail(res, 400, "Nome Roblox inválido.");
  try {
    var profileResponse = await fetch("https://users.roblox.com/v1/usernames/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usernames: [username], excludeBannedUsers: false })
    });
    if (!profileResponse.ok) return fail(res, 404, "Usuário não encontrado.");
    var profilePayload = await profileResponse.json();
    var user = profilePayload && profilePayload.data && profilePayload.data[0];
    if (!user) return fail(res, 404, "Usuário não encontrado.");
    var thumbResponse = await fetch("https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=" + encodeURIComponent(user.id) + "&size=150x150&format=Png&isCircular=false");
    if (thumbResponse.ok) {
      var thumbPayload = await thumbResponse.json();
      var thumb = thumbPayload && thumbPayload.data && thumbPayload.data[0];
      if (thumb && thumb.imageUrl) {
        res.writeHead(302, {
          "Location": thumb.imageUrl,
          "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800"
        });
        res.end();
        return;
      }
    }
    res.writeHead(302, {
      "Location": "https://www.roblox.com/headshot-thumbnail/image?userId=" + encodeURIComponent(user.id) + "&width=150&height=150&format=png",
      "Cache-Control": "public, max-age=3600, s-maxage=86400"
    });
    res.end();
  } catch (error) {
    return fail(res, 502, "Não foi possível carregar o avatar.");
  }
}
async function handler(req, res) {
  var url = new URL(req.url, "https://vercel.local"); var pathname = decodeURIComponent(url.pathname);
  if (req.method === "POST" && pathname === "/api/admin/login") {
    var credentials; try { credentials = await readBody(req); } catch (error) { return fail(res, 400, "Login inválido."); }
    if (!process.env.ADMIN_USER || !process.env.ADMIN_PASSWORD) return fail(res, 500, "ADMIN_USER e ADMIN_PASSWORD não estão configurados.");
    if (credentials.usuario !== process.env.ADMIN_USER || credentials.senha !== process.env.ADMIN_PASSWORD) return fail(res, 401, "Usuário ou senha inválidos.");
    var expires = String(Date.now() + 28800000);
    return json(res, 200, { ok: true }, { "Set-Cookie": COOKIE + "=" + encodeURIComponent(sign(expires)) + "; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=28800" });
  }
  if (req.method === "GET" && pathname === "/api/admin/session") return json(res, 200, { authenticated: isAdmin(req) });
  if (pathname === "/api/admin/logout") return json(res, 200, { ok: true }, { "Set-Cookie": COOKIE + "=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0" });
  if (req.method === "GET" && pathname === "/api/admin/dashboard") return adminDashboard(req, res);
  if (req.method === "GET" && pathname === "/api/roblox-profile") return robloxProfile(url, res);
  if (req.method === "GET" && pathname === "/api/roblox-avatar") return robloxAvatar(url, res);
  if (req.method === "GET" && pathname === "/api/site-state") return readSiteState(res);
  if (pathname === "/api/promocao" && req.method === "GET") return readPromotion(res);
  if (pathname === "/api/promocao" && req.method === "POST") return savePromotion(req, res);
  if (pathname === "/api/configuracao/tiktok" && req.method === "GET") return readTikTokUrl(res);
  if (pathname === "/api/configuracao/tiktok" && req.method === "POST") return saveTikTokUrl(req, res);
  if (pathname === "/api/configuracao/tiktok-ios" && req.method === "POST") return saveIosTikTokUrl(req, res);
  if (req.method === "POST" && pathname === "/api/pedidos") return createPedido(req, res);
  if (req.method === "DELETE" && pathname === "/api/pedidos") {
    if (!requireAdmin(req, res)) return;
    await ensureSchema();
    var existing = await sql.query("SELECT comprovante FROM pedidos WHERE comprovante IS NOT NULL");
    var deleted = await sql.query("DELETE FROM pedidos");
    await Promise.all(existing.rows.map(function (row) { return cleanupComprovante(row.comprovante); }));
    return json(res, 200, { deleted: deleted.rowCount });
  }
  if (pathname === "/api/pedidos" && req.method === "GET") {
    if (!requireAdmin(req, res)) return;
    await ensureSchema();
    var page = Number(url.searchParams.get("page") || 0);
    if (!Number.isSafeInteger(page) || page < 0 || page > 10000) return fail(res, 400, "Página inválida.");
    var pageSize = 50;
    var result = await sql.query("SELECT id, nick_roblox, quantidade_robux, informacoes, status, tiktok_inicio, data_criacao, data_atualizacao FROM pedidos ORDER BY data_criacao DESC, id DESC LIMIT $1 OFFSET $2", [pageSize + 1, page * pageSize]);
    return json(res, 200, { pedidos: result.rows.slice(0, pageSize).map(publicPedido), hasMore: result.rows.length > pageSize });
  }
  return fail(res, 404, "Não encontrado.");
}

module.exports = handler;
