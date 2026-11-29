const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");

const dbPath = path.join(process.cwd(), "database", "pedidos.db");

if (!fs.existsSync(dbPath)) {
  console.log("database/pedidos.db não encontrado no ambiente de build. Migração SQLite ignorada.");
  process.exit(0);
}

if (!process.env.POSTGRES_URL && !process.env.POSTGRES_PRISMA_URL && !process.env.POSTGRES_URL_NON_POOLING) {
  console.log("Postgres não configurado. Migração SQLite ignorada.");
  process.exit(0);
}

const { sql } = require("@vercel/postgres");
const { put } = require("@vercel/blob");

const db = new Database(dbPath, { readonly: true });
const rows = db.prepare("SELECT id, nick_roblox, quantidade_robux, informacoes, comprovante, status, data_criacao, data_atualizacao, tiktok_inicio FROM pedidos ORDER BY id").all();
db.close();

(async function () {
  await sql.query("CREATE TABLE IF NOT EXISTS pedidos (id BIGSERIAL PRIMARY KEY, nick_roblox TEXT NOT NULL, quantidade_robux INTEGER NOT NULL DEFAULT 30000, informacoes TEXT, comprovante TEXT, status TEXT NOT NULL DEFAULT 'Pendente', data_criacao TIMESTAMPTZ NOT NULL DEFAULT NOW(), data_atualizacao TIMESTAMPTZ NOT NULL DEFAULT NOW(), tiktok_inicio BIGINT, CHECK (quantidade_robux > 0 AND quantidade_robux <= 1000000), CHECK (status IN ('Pendente', 'Concluído')))");
  for (const row of rows) {
    let comprovante = row.comprovante;
    if (comprovante && !/^https?:\/\//i.test(comprovante)) {
      const filePath = path.join("database", comprovante);
      if (fs.existsSync(filePath)) {
        const blob = await put("comprovantes/" + path.basename(filePath), fs.createReadStream(filePath), { access: "public", addRandomSuffix: false });
        comprovante = blob.url;
      } else {
        comprovante = null;
      }
    }
    await sql.query("INSERT INTO pedidos (id, nick_roblox, quantidade_robux, informacoes, comprovante, status, data_criacao, data_atualizacao, tiktok_inicio) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (id) DO NOTHING", [row.id, row.nick_roblox, row.quantidade_robux, row.informacoes, comprovante, row.status === "Concluído" ? "Concluído" : "Pendente", row.data_criacao, row.data_atualizacao || row.data_criacao, row.tiktok_inicio || 0]);
  }
  if (rows.length) await sql.query("SELECT setval(pg_get_serial_sequence('pedidos', 'id'), GREATEST((SELECT COALESCE(MAX(id), 1) FROM pedidos), 1))");
  console.log(rows.length + " pedido(s) migrado(s) sem sobrescrever IDs existentes.");
})().catch(function (error) { console.error(error); process.exitCode = 1; });
