var http = require("http");
var fs = require("fs");
var path = require("path");
var crypto = require("crypto");
var { URL } = require("url");
var Database = require("better-sqlite3");

require("dotenv").config({ path: path.join(__dirname, ".env") });

var ROOT = __dirname;
var DATABASE_DIR = path.join(ROOT, "database");
var UPLOAD_DIR = path.join(DATABASE_DIR, "comprovantes");
var DATABASE_FILE = path.join(DATABASE_DIR, "pedidos.db");
var PORT = Number(process.env.PORT) || 3000;
var sessions = new Map();
var mimeTypes = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".mp3": "audio/mpeg", ".woff2": "font/woff2" };

fs.mkdirSync(DATABASE_DIR, { recursive: true });
var db = new Database(DATABASE_FILE);
db.pragma("journal_mode = WAL");
var pedidosSchema = "CREATE TABLE IF NOT EXISTS pedidos (id INTEGER PRIMARY KEY AUTOINCREMENT, nick_roblox TEXT NOT NULL, quantidade_robux INTEGER NOT NULL DEFAULT 30000, informacoes TEXT, comprovante TEXT, status TEXT NOT NULL DEFAULT 'Pendente', data_criacao TEXT NOT NULL DEFAULT (datetime('now')), data_atualizacao TEXT NOT NULL DEFAULT (datetime('now')), tiktok_inicio INTEGER, CHECK (quantidade_robux > 0 AND quantidade_robux <= 1000000), CHECK (status IN ('Pendente', 'Concluído')))";
db.exec(pedidosSchema);
db.exec("CREATE TABLE IF NOT EXISTS promocao (id INTEGER PRIMARY KEY CHECK (id = 1), ativa INTEGER NOT NULL DEFAULT 0, quantidade_robux INTEGER NOT NULL DEFAULT 30000 CHECK (quantidade_robux > 0 AND quantidade_robux <= 1000000), quantidade_usuarios INTEGER NOT NULL DEFAULT 1 CHECK (quantidade_usuarios > 0 AND quantidade_usuarios <= 1000000), quantidade_usuarios_total INTEGER NOT NULL DEFAULT 1 CHECK (quantidade_usuarios_total > 0 AND quantidade_usuarios_total <= 1000000))");
db.exec("INSERT OR IGNORE INTO promocao (id, ativa, quantidade_robux, quantidade_usuarios) VALUES (1, 0, 30000, 1)");
try { db.exec("ALTER TABLE promocao ADD COLUMN quantidade_usuarios_total INTEGER NOT NULL DEFAULT 1 CHECK (quantidade_usuarios_total > 0 AND quantidade_usuarios_total <= 1000000)"); } catch (error) { if (!/duplicate column name/i.test(error.message)) throw error; }
db.exec("UPDATE promocao SET quantidade_usuarios_total = quantidade_usuarios WHERE quantidade_usuarios_total < quantidade_usuarios");
db.exec("CREATE TABLE IF NOT EXISTS configuracao_site (id INTEGER PRIMARY KEY CHECK (id = 1), tiktok_url TEXT NOT NULL, tiktok_url_ios TEXT)");
if (!db.pragma("table_info(configuracao_site)").some(function (column) { return column.name === "tiktok_url_ios"; })) db.exec("ALTER TABLE configuracao_site ADD COLUMN tiktok_url_ios TEXT");
db.exec("UPDATE configuracao_site SET tiktok_url_ios = tiktok_url WHERE tiktok_url_ios IS NULL");
var defaultTikTokUrl = process.env.TIKTOK_MISSION_URL || "https://www.tiktok.com/";
db.prepare("INSERT OR IGNORE INTO configuracao_site (id, tiktok_url, tiktok_url_ios) VALUES (1, ?, ?)").run(defaultTikTokUrl, defaultTikTokUrl);
var schema = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'pedidos'").get();
if (schema && /Em análise|Cancelado/.test(schema.sql)) {
  db.transaction(function () {
    db.exec("ALTER TABLE pedidos RENAME TO pedidos_legacy");
    db.exec(pedidosSchema);
    db.exec("INSERT INTO pedidos (id, nick_roblox, quantidade_robux, informacoes, comprovante, status, data_criacao, data_atualizacao, tiktok_inicio) SELECT id, nick_roblox, quantidade_robux, informacoes, comprovante, CASE WHEN status IN ('Concluído', 'concluido', 'completed') THEN 'Concluído' ELSE 'Pendente' END, data_criacao, COALESCE(data_atualizacao, data_criacao), 0 FROM pedidos_legacy");
    db.exec("DROP TABLE pedidos_legacy");
  })();
}
try { db.exec("ALTER TABLE pedidos ADD COLUMN data_atualizacao TEXT"); db.exec("UPDATE pedidos SET data_atualizacao = data_criacao WHERE data_atualizacao IS NULL"); } catch (error) { if (!/duplicate column name/i.test(error.message)) throw error; }
try { db.exec("ALTER TABLE pedidos ADD COLUMN tiktok_inicio INTEGER"); db.exec("UPDATE pedidos SET tiktok_inicio = 0 WHERE tiktok_inicio IS NULL"); } catch (error) { if (!/duplicate column name/i.test(error.message)) throw error; }

function json(res, status, data, headers) { res.writeHead(status, Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, headers || {})); res.end(JSON.stringify(data)); }
function fail(res, status, message) { return json(res, status, { error: message }); }
function readBody(req) { return new Promise(function (resolve, reject) { var chunks = []; var total = 0; req.on("data", function (chunk) { total += chunk.length; if (total > 1024 * 1024) { reject(new Error("body_too_large")); req.destroy(); return; } chunks.push(chunk); }); req.on("end", function () { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch (error) { reject(error); } }); req.on("error", reject); }); }
function cookies(req) { var result = {}; String(req.headers.cookie || "").split(";").forEach(function (part) { var pieces = part.trim().split("="); if (pieces.length > 1) result[pieces.shift()] = decodeURIComponent(pieces.join("=")); }); return result; }
function isAdmin(req) { var token = cookies(req).admin_session; var session = token && sessions.get(token); if (!session || session.expires < Date.now()) { if (token) sessions.delete(token); return false; } return true; }
function requireAdmin(req, res) { if (!isAdmin(req)) { fail(res, 401, "Acesso administrativo necessário."); return false; } return true; }
function text(value, max) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }
function validHttpUrl(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 2048) return null;
  try {
    var parsed = new URL(value.trim());
    if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || !parsed.hostname || parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch (error) { return null; }
}
function number(value, fallback) { var parsed = Number(value); return Number.isInteger(parsed) && parsed > 0 && parsed <= 1000000 ? parsed : fallback; }
function publicPedido(row) { return { id: row.id, nick_roblox: row.nick_roblox, quantidade_robux: row.quantidade_robux, informacoes: row.informacoes, status: row.status, missao_iniciada: Boolean(row.tiktok_inicio), data_criacao: row.data_criacao, data_atualizacao: row.data_atualizacao }; }
function adminPedido(row) {
  return { id: row.id, nick_roblox: row.nick_roblox, missao_iniciada: Boolean(row.tiktok_inicio), tipo_missao: row.tipo_missao, data_criacao: row.data_criacao, repeticoes: row.repeticoes || 1 };
}
async function createPedido(req, res) {
  try {
    var fields = await readBody(req);
    var nick = text(fields && fields.nick_roblox, 20);
    if (!/^[A-Za-z0-9_]{3,20}$/.test(nick)) return fail(res, 400, "Nick Roblox inválido.");
    var pedidoId = Number(fields.pedido_id || 0);
    if (!pedidoId) {
      var quantity = number(fields.quantidade_robux, 30000);
      var info = text(fields.informacoes || "", 2000);
      if (fields.verificar_repeticao_android === true) {
        var repeatCount = db.prepare("SELECT COUNT(*) AS total FROM pedidos WHERE LOWER(nick_roblox) = LOWER(?)").get(nick).total;
        return json(res, 200, { missao_2_sugerida: repeatCount === 2 });
      }
      var created = db.prepare("INSERT INTO pedidos (nick_roblox, quantidade_robux, informacoes, status, tiktok_inicio) VALUES (?, ?, ?, 'Pendente', ?)").run(nick, quantity, info || null, Date.now());
      return json(res, 201, { pedido: publicPedido(db.prepare("SELECT * FROM pedidos WHERE id = ?").get(created.lastInsertRowid)) });
    }
    if (!Number.isInteger(pedidoId) || pedidoId <= 0) return fail(res, 400, "Pedido inválido.");
    var result = db.prepare("UPDATE pedidos SET status = 'Concluído', data_atualizacao = datetime('now') WHERE id = ? AND nick_roblox = ? AND status = 'Pendente' AND tiktok_inicio <= ?").run(pedidoId, nick, Date.now() - 10000);
    if (!result.changes) {
      var existing = db.prepare("SELECT * FROM pedidos WHERE id = ? AND nick_roblox = ?").get(pedidoId, nick);
      if (existing && existing.status === "Concluído") return json(res, 200, { pedido: publicPedido(existing) });
      return fail(res, 409, "Aguarde a confirmação da missão antes de continuar.");
    }
    return json(res, 200, { pedido: publicPedido(db.prepare("SELECT * FROM pedidos WHERE id = ?").get(pedidoId)) });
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
    var avatarResponse = await fetch("https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=" + encodeURIComponent(user.id) + "&size=150x150&format=Png&isCircular=false");
    var avatarPayload = await avatarResponse.json(); var avatar = avatarPayload && avatarPayload.data && avatarPayload.data[0];
    return json(res, 200, { id: user.id, name: user.name, displayName: user.displayName, avatarUrl: avatar && avatar.imageUrl || "" }, { "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=3600" });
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
    var avatarUrl = "https://www.roblox.com/headshot-thumbnail/image?userId=" + encodeURIComponent(user.id) + "&width=150&height=150&format=png";
    if (thumbResponse.ok) {
      var thumbPayload = await thumbResponse.json();
      var thumb = thumbPayload && thumbPayload.data && thumbPayload.data[0];
      if (thumb && thumb.imageUrl) avatarUrl = thumb.imageUrl;
    }
    res.writeHead(302, {
      "Location": avatarUrl,
      "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800"
    });
    res.end();
  } catch (error) {
    return fail(res, 502, "Não foi possível carregar o avatar.");
  }
}
async function route(req, res) {
  var url = new URL(req.url, "http://localhost"); var pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch (error) { return fail(res, 400, "URL inválida."); }
  if (req.method === "POST" && pathname === "/api/admin/login") {
    var credentials; try { credentials = await readBody(req); } catch (error) { return fail(res, 400, "Login inválido."); }
    if (!process.env.ADMIN_USER || !process.env.ADMIN_PASSWORD) return fail(res, 500, "ADMIN_USER e ADMIN_PASSWORD não estão configurados.");
    if (credentials.usuario !== process.env.ADMIN_USER || credentials.senha !== process.env.ADMIN_PASSWORD) return fail(res, 401, "Usuário ou senha inválidos.");
    var token = crypto.randomUUID(); sessions.set(token, { expires: Date.now() + 8 * 60 * 60 * 1000 });
    return json(res, 200, { ok: true }, { "Set-Cookie": "admin_session=" + encodeURIComponent(token) + "; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800" });
  }
  if (req.method === "GET" && pathname === "/api/admin/session") return json(res, 200, { authenticated: isAdmin(req) });
  if (pathname === "/api/admin/logout") { sessions.delete(cookies(req).admin_session); return json(res, 200, { ok: true }, { "Set-Cookie": "admin_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0" }); }
  if (req.method === "GET" && pathname === "/api/admin/dashboard") {
    if (!requireAdmin(req, res)) return;
    var dashboardPage = Number(url.searchParams.get("page") || 0);
    if (!Number.isSafeInteger(dashboardPage) || dashboardPage < 0 || dashboardPage > 10000) return fail(res, 400, "Página inválida.");
    var dashboardPromotion = db.prepare("SELECT ativa, quantidade_robux, quantidade_usuarios, quantidade_usuarios_total FROM promocao WHERE id = 1").get();
    var dashboardConfig = db.prepare("SELECT tiktok_url, tiktok_url_ios FROM configuracao_site WHERE id = 1").get();
    var dashboardOrders = db.prepare("SELECT recentes.id, recentes.nick_roblox, recentes.tiktok_inicio, recentes.data_criacao, recentes.repeticoes, CASE WHEN origens.primeiro_temu_id IS NULL THEN 'TikTok' WHEN origens.primeiro_tiktok_id IS NULL THEN 'Temu' WHEN origens.primeiro_temu_id < origens.primeiro_tiktok_id THEN 'Temu+TikTok' ELSE 'TikTok+Temu' END AS tipo_missao FROM (SELECT id, nick_roblox, tiktok_inicio, data_criacao, COUNT(*) OVER (PARTITION BY LOWER(nick_roblox)) AS repeticoes, ROW_NUMBER() OVER (PARTITION BY LOWER(nick_roblox) ORDER BY datetime(data_criacao) DESC, id DESC) AS ordem_nick FROM pedidos) recentes JOIN (SELECT LOWER(nick_roblox) AS nick_key, MIN(CASE WHEN LOWER(COALESCE(informacoes, '')) LIKE '%temu%' OR LOWER(COALESCE(informacoes, '')) LIKE '%(ios)%' THEN id END) AS primeiro_temu_id, MIN(CASE WHEN LOWER(COALESCE(informacoes, '')) NOT LIKE '%temu%' AND LOWER(COALESCE(informacoes, '')) NOT LIKE '%(ios)%' THEN id END) AS primeiro_tiktok_id FROM pedidos GROUP BY LOWER(nick_roblox)) origens ON origens.nick_key = LOWER(recentes.nick_roblox) WHERE recentes.ordem_nick = 1 ORDER BY datetime(recentes.data_criacao) DESC, recentes.id DESC LIMIT ? OFFSET ?").all(51, dashboardPage * 50);
    var dashboardTotalNicks = db.prepare("SELECT COUNT(DISTINCT LOWER(nick_roblox)) AS total FROM pedidos").get().total;
    return json(res, 200, {
      pedidos: dashboardOrders.slice(0, 50).map(adminPedido),
      hasMore: dashboardOrders.length > 50,
      totalPages: Math.max(1, Math.ceil(dashboardTotalNicks / 50)),
      promocao: { ativa: Boolean(dashboardPromotion.ativa), quantidade_robux: dashboardPromotion.quantidade_robux, quantidade_usuarios: dashboardPromotion.quantidade_usuarios, quantidade_usuarios_total: dashboardPromotion.quantidade_usuarios_total },
      url: dashboardConfig.tiktok_url,
      url_ios: dashboardConfig.tiktok_url_ios
    });
  }
  if (req.method === "GET" && pathname === "/api/roblox-profile") return robloxProfile(url, res);
  if (req.method === "GET" && pathname === "/api/roblox-avatar") return robloxAvatar(url, res);
  if (req.method === "GET" && pathname === "/api/site-state") {
    var siteState = db.prepare("SELECT p.ativa, p.quantidade_robux, p.quantidade_usuarios, p.quantidade_usuarios_total, c.tiktok_url, c.tiktok_url_ios FROM promocao p CROSS JOIN configuracao_site c WHERE p.id = 1 AND c.id = 1").get();
    return json(res, 200, { url: siteState.tiktok_url, url_ios: siteState.tiktok_url_ios, promocao: { ativa: Boolean(siteState.ativa), quantidade_robux: siteState.quantidade_robux, quantidade_usuarios: siteState.quantidade_usuarios, quantidade_usuarios_total: siteState.quantidade_usuarios_total } }, { "Cache-Control": "public, max-age=0, s-maxage=1" });
  }
  if (pathname === "/api/configuracao/tiktok" && req.method === "GET") {
    var currentTikTokUrl = db.prepare("SELECT tiktok_url FROM configuracao_site WHERE id = 1").get();
    return json(res, 200, { url: currentTikTokUrl.tiktok_url }, { "Cache-Control": "public, max-age=15, s-maxage=30, stale-while-revalidate=30" });
  }
  if (pathname === "/api/configuracao/tiktok" && req.method === "POST") {
    if (!requireAdmin(req, res)) return;
    var linkInput;
    try { linkInput = await readBody(req); } catch (error) { return fail(res, 400, "Link inválido."); }
    var tiktokUrl = validHttpUrl(linkInput && linkInput.url);
    if (!tiktokUrl) return fail(res, 400, "Informe um link HTTP ou HTTPS válido.");
    db.prepare("UPDATE configuracao_site SET tiktok_url = ? WHERE id = 1").run(tiktokUrl);
    return json(res, 200, { url: tiktokUrl });
  }
  if (pathname === "/api/configuracao/tiktok-ios" && req.method === "POST") {
    if (!requireAdmin(req, res)) return;
    var iosLinkInput;
    try { iosLinkInput = await readBody(req); } catch (error) { return fail(res, 400, "Link inválido."); }
    var iosTikTokUrl = validHttpUrl(iosLinkInput && iosLinkInput.url);
    if (!iosTikTokUrl) return fail(res, 400, "Informe um link HTTP ou HTTPS válido.");
    db.prepare("UPDATE configuracao_site SET tiktok_url_ios = ? WHERE id = 1").run(iosTikTokUrl);
    return json(res, 200, { url: iosTikTokUrl });
  }
  if (pathname === "/api/promocao" && req.method === "GET") {
    var promotion = db.prepare("SELECT ativa, quantidade_robux, quantidade_usuarios, quantidade_usuarios_total FROM promocao WHERE id = 1").get();
    return json(res, 200, { promocao: { ativa: Boolean(promotion.ativa), quantidade_robux: promotion.quantidade_robux, quantidade_usuarios: promotion.quantidade_usuarios, quantidade_usuarios_total: promotion.quantidade_usuarios_total } }, { "Cache-Control": "public, max-age=15, s-maxage=30, stale-while-revalidate=30" });
  }
  if (pathname === "/api/promocao" && req.method === "POST") {
    if (!requireAdmin(req, res)) return;
    var promotionInput;
    try { promotionInput = await readBody(req); } catch (error) { return fail(res, 400, "Dados da promoção inválidos."); }
    if (!promotionInput || typeof promotionInput.ativa !== "boolean" || !Number.isInteger(promotionInput.quantidade_robux) || promotionInput.quantidade_robux < 1 || promotionInput.quantidade_robux > 1000000 || !Number.isInteger(promotionInput.quantidade_usuarios) || promotionInput.quantidade_usuarios < 1 || promotionInput.quantidade_usuarios > 1000000 || !Number.isInteger(promotionInput.quantidade_usuarios_total) || promotionInput.quantidade_usuarios_total < promotionInput.quantidade_usuarios || promotionInput.quantidade_usuarios_total > 1000000) {
      return fail(res, 400, "Informe quantidades válidas: o total de usuários deve ser igual ou maior que a quantidade atual.");
    }
    db.prepare("UPDATE promocao SET ativa = ?, quantidade_robux = ?, quantidade_usuarios = ?, quantidade_usuarios_total = ? WHERE id = 1").run(promotionInput.ativa ? 1 : 0, promotionInput.quantidade_robux, promotionInput.quantidade_usuarios, promotionInput.quantidade_usuarios_total);
    var savedPromotion = db.prepare("SELECT ativa, quantidade_robux, quantidade_usuarios, quantidade_usuarios_total FROM promocao WHERE id = 1").get();
    return json(res, 200, { promocao: { ativa: Boolean(savedPromotion.ativa), quantidade_robux: savedPromotion.quantidade_robux, quantidade_usuarios: savedPromotion.quantidade_usuarios, quantidade_usuarios_total: savedPromotion.quantidade_usuarios_total } });
  }
  if (req.method === "POST" && pathname === "/api/pedidos") return createPedido(req, res);
  if (req.method === "DELETE" && pathname === "/api/pedidos") {
    if (!requireAdmin(req, res)) return;
    var existing = db.prepare("SELECT comprovante FROM pedidos WHERE comprovante IS NOT NULL").all();
    var deleted = db.prepare("DELETE FROM pedidos").run();
    existing.forEach(function (row) {
      if (!row.comprovante) return;
      var filePath = path.resolve(DATABASE_DIR, row.comprovante);
      if (filePath.startsWith(UPLOAD_DIR + path.sep)) {
        try { fs.unlinkSync(filePath); } catch (error) {}
      }
    });
    return json(res, 200, { deleted: deleted.changes });
  }
  if (pathname === "/api/pedidos" && req.method === "GET") {
    if (!requireAdmin(req, res)) return;
    var pedidosPage = Number(url.searchParams.get("page") || 0);
    if (!Number.isSafeInteger(pedidosPage) || pedidosPage < 0 || pedidosPage > 10000) return fail(res, 400, "Página inválida.");
    var pedidosRows = db.prepare("SELECT id, nick_roblox, quantidade_robux, informacoes, status, tiktok_inicio, data_criacao, data_atualizacao FROM pedidos ORDER BY datetime(data_criacao) DESC, id DESC LIMIT ? OFFSET ?").all(51, pedidosPage * 50);
    return json(res, 200, { pedidos: pedidosRows.slice(0, 50).map(publicPedido), hasMore: pedidosRows.length > 50 });
  }
  if (pathname === "/admin") pathname = "/admin.html";
  if (req.method !== "GET" || pathname.indexOf("/") !== 0 || pathname.indexOf("..") >= 0 || pathname.startsWith("/.")) return fail(res, 404, "Não encontrado.");
  var filePath = path.join(ROOT, pathname === "/" ? "site.html" : pathname.slice(1));
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return fail(res, 404, "Não encontrado.");
  res.writeHead(200, { "Content-Type": mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream" }); fs.createReadStream(filePath).pipe(res);
}
var server = http.createServer(function (req, res) { route(req, res).catch(function (error) { console.error(error); fail(res, 500, "Erro interno do servidor."); }); });
server.listen(PORT, function () { console.log("Servidor local em http://localhost:" + PORT); console.log("Banco SQLite: " + DATABASE_FILE); });
