import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import pg from "pg";
import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const { Client, Pool } = pg;
const cloudflareEnv = globalThis.__CLOUDFLARE_ENV__ || null;
const runtimeEnv = cloudflareEnv || process.env;
const isCloudflareWorker = Boolean(cloudflareEnv);
const moduleDirectory = isCloudflareWorker ? "" : dirname(fileURLToPath(import.meta.url));
const projectRoot = isCloudflareWorker ? "" : join(moduleDirectory, "..");
const publicDirectory = isCloudflareWorker ? "" : join(projectRoot, "public");
const viewsDirectory = isCloudflareWorker ? "" : join(moduleDirectory, "views");
const androidApkPath = isCloudflareWorker ? "" : join(projectRoot, "downloads", "planejamento-financeiro.apk");
const packageMetadata = isCloudflareWorker
  ? { version: runtimeEnv.APP_VERSION || "3.4.1" }
  : JSON.parse(readFileSync(join(projectRoot, "package.json"), "utf8"));

function loadView(relativePath) {
  return readFileSync(join(viewsDirectory, relativePath), "utf8").trim();
}

const indexDocument = isCloudflareWorker ? "" : Object.entries({
  topbar: "partials/topbar.html",
  auth: "auth/index.html",
  navigation: "screens/navigation.html",
  dashboard: "screens/dashboard.html",
  goals: "screens/goals.html",
  transactions: "screens/transactions.html",
  insights: "screens/insights.html",
  records: "screens/records.html",
  assistant: "partials/assistant.html",
  goalModal: "modals/goal.html",
  transactionModal: "modals/transaction.html",
  exportModal: "modals/export.html",
  profileModal: "modals/profile.html",
  systemDialog: "modals/system-dialog.html",
  scripts: "partials/scripts.html",
}).reduce(
  (document, [placeholder, relativePath]) => document.replace(`{{${placeholder}}}`, loadView(relativePath)),
  loadView("layout.html"),
);
const app = express();
if (runtimeEnv.NODE_ENV === "production") app.set("trust proxy", 1);
const port = Number(runtimeEnv.PORT || 5500);
const databaseUrl = cloudflareEnv?.HYPERDRIVE?.connectionString || runtimeEnv.DATABASE_URL;
const firebaseProjectId = runtimeEnv.FIREBASE_PROJECT_ID;
const firebaseClientConfig = {
  apiKey: runtimeEnv.FIREBASE_API_KEY,
  authDomain: runtimeEnv.FIREBASE_AUTH_DOMAIN,
  projectId: firebaseProjectId,
  appId: runtimeEnv.FIREBASE_APP_ID,
};
const firebaseClientConfigured = Object.values(firebaseClientConfig).every(Boolean);
const firebaseServerConfigured = Boolean(firebaseProjectId && runtimeEnv.FIREBASE_API_KEY);
const databaseContext = isCloudflareWorker ? new AsyncLocalStorage() : null;
const workerDatabase = isCloudflareWorker && databaseUrl
  ? {
      query(...args) {
        const client = databaseContext.getStore();
        if (!client) throw new Error("Cliente PostgreSQL indisponivel nesta requisicao");
        return client.query(...args);
      },
      async connect() {
        const client = databaseContext.getStore();
        if (!client) throw new Error("Cliente PostgreSQL indisponivel nesta requisicao");
        return {
          query: (...args) => client.query(...args),
          release() {},
        };
      },
    }
  : null;
let pool = workerDatabase;

function ensureRuntimeServices() {
  if (!isCloudflareWorker && !pool && databaseUrl) {
    pool = new Pool({
      connectionString: databaseUrl,
      ssl: isCloudflareWorker ? undefined : runtimeEnv.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
    });
  }
}

app.disable("x-powered-by");
const databaseFreePaths = new Set(["/api/config/firebase", "/api/app-version"]);
app.use(async (request, response, next) => {
  if (isCloudflareWorker && databaseUrl && !databaseFreePaths.has(request.path)) {
    const client = new Client({ connectionString: databaseUrl });
    try {
      await client.connect();
      let released = false;
      const releaseClient = () => {
        if (released) return;
        released = true;
        client.end().catch((error) => console.error("Erro ao liberar conexao com o banco:", error));
      };
      response.once("finish", releaseClient);
      response.once("close", releaseClient);
      databaseContext.run(client, next);
    } catch (error) {
      console.error("Erro ao conectar ao banco nesta requisicao:", error);
      response.status(503).json({ error: "Banco de dados temporariamente indisponivel" });
    }
    return;
  }
  ensureRuntimeServices();
  next();
});
app.use((request, response, next) => {
  const requestId = request.get("X-Request-ID") || randomUUID();
  response.setHeader("X-Request-ID", requestId);
  const startedAt = Date.now();
  response.on("finish", () => {
    if (request.path.startsWith("/api/")) {
      console.log(JSON.stringify({ requestId, method: request.method, path: request.path, status: response.statusCode, durationMs: Date.now() - startedAt }));
    }
  });
  next();
});
app.use(helmet({
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
  contentSecurityPolicy: {
    directives: {
      "default-src": ["'self'"],
      "script-src": ["'self'"],
      "style-src": ["'self'", "'unsafe-inline'"],
      "img-src": ["'self'", "data:", "blob:"],
      "connect-src": ["'self'", "https://*.googleapis.com", "https://securetoken.googleapis.com", "https://identitytoolkit.googleapis.com"],
      "frame-src": ["'self'", "https://*.firebaseapp.com"],
      "font-src": ["'self'", "data:"],
      "object-src": ["'none'"],
      "base-uri": ["'self'"],
      "form-action": ["'self'"],
      "frame-ancestors": ["'none'"],
    },
  },
  frameguard: { action: "deny" },
  referrerPolicy: { policy: "no-referrer" },
}));
app.use(express.json({ limit: "100kb" }));
const capacitorOrigins = new Set(["https://localhost", "http://localhost", "capacitor://localhost"]);
app.use("/api", (request, response, next) => {
  const origin = request.get("Origin");
  if (origin && capacitorOrigins.has(origin)) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Vary", "Origin");
    response.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  }
  if (request.method === "OPTIONS") {
    response.status(204).end();
    return;
  }
  next();
});
if (!isCloudflareWorker) {
  app.use("/api", rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 600,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Muitas solicitacoes. Aguarde alguns minutos e tente novamente." },
  }));
}
if (!isCloudflareWorker) {
  app.use("/vendor/firebase", express.static(join(projectRoot, "node_modules", "firebase"), {
    fallthrough: false,
    setHeaders(response) {
      response.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    },
  }));
  app.use("/vendor/lucide", express.static(join(projectRoot, "node_modules", "lucide", "dist", "umd")));
  app.use("/vendor/jspdf", express.static(join(projectRoot, "node_modules", "jspdf", "dist")));
  app.use("/vendor/jspdf-autotable", express.static(join(projectRoot, "node_modules", "jspdf-autotable", "dist")));
  app.use("/vendor/exceljs", express.static(join(projectRoot, "node_modules", "exceljs", "dist")));
  app.use(express.static(publicDirectory, {
    extensions: ["html"],
    setHeaders(response) {
      response.setHeader("Cache-Control", "no-store");
    },
  }));
}

function requireDatabase(response) {
  if (pool) return true;
  response.status(503).json({ error: "DATABASE_URL nao configurado" });
  return false;
}

async function migrate() {
  if (!pool) return;

  await pool.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto;`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      firebase_uid TEXT UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS firebase_uid TEXT;`);
  await pool.query(`ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;`);
  await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS users_firebase_uid_idx ON users(firebase_uid) WHERE firebase_uid IS NOT NULL;`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS transactions (
      id UUID PRIMARY KEY,
      type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
      description TEXT NOT NULL,
      amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
      date DATE NOT NULL,
      category TEXT NOT NULL,
      frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'monthly', 'occasional')),
      note TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS savings_goals (
      id UUID PRIMARY KEY,
      name TEXT NOT NULL,
      target_amount NUMERIC(12, 2) NOT NULL CHECK (target_amount > 0),
      note TEXT NOT NULL DEFAULT '',
      completed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS savings_deposits (
      id UUID PRIMARY KEY,
      goal_id UUID NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
      amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
      date DATE NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS custom_categories (
      id UUID PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
      name TEXT NOT NULL CHECK (CHAR_LENGTH(name) BETWEEN 2 AND 40),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`ALTER TABLE settings ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;`);
  await pool.query(`ALTER TABLE transactions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;`);
  await pool.query(`ALTER TABLE savings_goals ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;`);
  await pool.query(`ALTER TABLE savings_goals ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;`);

  await pool.query(`
    DO $$
    DECLARE constraint_name TEXT;
    BEGIN
      SELECT conname INTO constraint_name
      FROM pg_constraint
      WHERE conrelid = 'settings'::regclass AND contype = 'p';

      IF constraint_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE settings DROP CONSTRAINT %I', constraint_name);
      END IF;
    END $$;
  `);

  await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS settings_user_key_idx ON settings(user_id, key);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS transactions_user_id_idx ON transactions(user_id);`);
  await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS custom_categories_user_type_name_idx ON custom_categories(user_id, type, LOWER(name));`);
  await pool.query(`CREATE INDEX IF NOT EXISTS savings_goals_user_id_idx ON savings_goals(user_id);`);
}

function mapTransaction(row) {
  return {
    id: row.id,
    type: row.type,
    description: row.description,
    amount: Number(row.amount),
    date: row.date instanceof Date ? row.date.toISOString().slice(0, 10) : String(row.date).slice(0, 10),
    category: row.category,
    frequency: row.frequency,
    note: row.note || "",
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString(),
  };
}

function mapUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
  };
}

function mapSavingsGoal(row) {
  return {
    id: row.id,
    name: row.name,
    targetAmount: Number(row.target_amount),
    savedAmount: Number(row.saved_amount || 0),
    note: row.note || "",
    completedAt: row.completed_at || null,
    deposits: row.deposits || [],
  };
}

async function requireAuth(request, response) {
  if (!requireDatabase(response)) return null;
  if (!firebaseServerConfigured) {
    response.status(503).json({ error: "Firebase nao configurado" });
    return null;
  }

  const authorization = String(request.headers.authorization || "");
  const idToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!idToken) {
    response.status(401).json({ error: "Login necessario" });
    return null;
  }

  let verificationResponse;
  try {
    verificationResponse = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(runtimeEnv.FIREBASE_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(10000),
      },
    );
  } catch {
    response.status(503).json({ error: "Autenticacao temporariamente indisponivel" });
    return null;
  }

  if (verificationResponse.status >= 500) {
    response.status(503).json({ error: "Autenticacao temporariamente indisponivel" });
    return null;
  }
  if (!verificationResponse.ok) {
    response.status(401).json({ error: "Login necessario" });
    return null;
  }

  const verification = await verificationResponse.json().catch(() => null);
  const verifiedUser = verification?.users?.[0];
  if (!verifiedUser?.localId) {
    response.status(401).json({ error: "Login necessario" });
    return null;
  }
  const firebaseUser = {
    uid: verifiedUser.localId,
    email: verifiedUser.email,
    email_verified: Boolean(verifiedUser.emailVerified),
    name: verifiedUser.displayName || "",
  };

  request.firebaseIdToken = idToken;

  if (!firebaseUser.email || !firebaseUser.email_verified) {
    response.status(403).json({ error: "Confirme seu email antes de acessar seus dados" });
    return null;
  }

  const email = firebaseUser.email.trim().toLowerCase();
  const existingByFirebase = await pool.query(
    "SELECT id, name, email, firebase_uid FROM users WHERE firebase_uid = $1",
    [firebaseUser.uid],
  );
  if (existingByFirebase.rows[0]) return existingByFirebase.rows[0];

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existingByEmail = await client.query(
      "SELECT id, name, email FROM users WHERE LOWER(email) = $1 FOR UPDATE",
      [email],
    );

    let user;
    if (existingByEmail.rows[0]) {
      const linked = await client.query(
        `UPDATE users
         SET firebase_uid = $1, name = COALESCE(NULLIF($2, ''), name), email = $3
         WHERE id = $4
         RETURNING id, name, email, firebase_uid`,
        [firebaseUser.uid, firebaseUser.name || "", email, existingByEmail.rows[0].id],
      );
      user = linked.rows[0];
    } else {
      const created = await client.query(
        `INSERT INTO users (firebase_uid, name, email, password_hash)
         VALUES ($1, $2, $3, NULL)
         RETURNING id, name, email, firebase_uid`,
        [firebaseUser.uid, firebaseUser.name || email.split("@")[0], email],
      );
      user = created.rows[0];
    }

    await client.query("COMMIT");
    return user;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function findSavingsGoal(id, userId) {
  const result = await pool.query(
    `SELECT
      goal.id,
      goal.name,
      goal.target_amount,
      goal.note,
      goal.completed_at,
      COALESCE(SUM(deposit.amount), 0) AS saved_amount,
      COALESCE(
        JSON_AGG(
          JSON_BUILD_OBJECT(
            'id', deposit.id,
            'amount', deposit.amount,
            'date', deposit.date
          )
          ORDER BY deposit.date DESC, deposit.created_at DESC
        ) FILTER (WHERE deposit.id IS NOT NULL),
        '[]'
      ) AS deposits
    FROM savings_goals goal
    LEFT JOIN savings_deposits deposit ON deposit.goal_id = goal.id
    WHERE goal.id = $1 AND goal.user_id = $2
    GROUP BY goal.id`,
    [id, userId],
  );

  return result.rows[0] ? mapSavingsGoal(result.rows[0]) : null;
}

const assistantActionSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    intent: {
      type: "string",
      enum: [
        "create_transaction",
        "create_goal",
        "deposit_goal",
        "set_daily_goal",
        "summary_today",
        "summary_month",
        "navigate",
        "unknown",
      ],
    },
    transactionType: { type: "string", enum: ["income", "expense", ""] },
    amount: { type: "number", minimum: 0 },
    description: { type: "string", maxLength: 120 },
    category: { type: "string", maxLength: 40 },
    frequency: { type: "string", enum: ["daily", "monthly", "occasional", ""] },
    date: { type: "string", maxLength: 10 },
    note: { type: "string", maxLength: 180 },
    goalName: { type: "string", maxLength: 80 },
    targetAmount: { type: "number", minimum: 0 },
    tab: { type: "string", enum: ["inicio", "novo", "metas", "destino", "registros", ""] },
    reply: { type: "string", maxLength: 240 },
  },
  required: [
    "intent", "transactionType", "amount", "description", "category", "frequency",
    "date", "note", "goalName", "targetAmount", "tab", "reply",
  ],
};

function extractAssistantJson(result) {
  const raw = result?.response ?? result?.result?.response ?? result;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw;
  if (typeof raw !== "string") throw new Error("Resposta da IA em formato inesperado");
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned);
}

function normalizeAssistantAction(value) {
  const allowedIntents = new Set(assistantActionSchema.properties.intent.enum);
  const allowedTypes = new Set(["income", "expense"]);
  const allowedFrequencies = new Set(["daily", "monthly", "occasional"]);
  const allowedTabs = new Set(["inicio", "novo", "metas", "destino", "registros"]);
  const intent = allowedIntents.has(value?.intent) ? value.intent : "unknown";
  const amount = Number(value?.amount);
  const targetAmount = Number(value?.targetAmount);
  return {
    intent,
    transactionType: allowedTypes.has(value?.transactionType) ? value.transactionType : "",
    amount: Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0,
    description: String(value?.description || "").trim().slice(0, 120),
    category: String(value?.category || "").trim().slice(0, 40),
    frequency: allowedFrequencies.has(value?.frequency) ? value.frequency : "occasional",
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(value?.date || "")) ? String(value.date) : "",
    note: String(value?.note || "").trim().slice(0, 180),
    goalName: String(value?.goalName || "").trim().slice(0, 80),
    targetAmount: Number.isFinite(targetAmount) && targetAmount > 0 ? Math.round(targetAmount * 100) / 100 : 0,
    tab: allowedTabs.has(value?.tab) ? value.tab : "",
    reply: String(value?.reply || "").trim().slice(0, 240),
  };
}

app.get("/api/health", async (_request, response) => {
  if (!pool) {
    response.json({ ok: true, database: "not_configured", firebase: firebaseServerConfigured ? "configured" : "not_configured" });
    return;
  }

  try {
    await pool.query("SELECT 1");
    response.json({ ok: true, database: "connected", firebase: firebaseServerConfigured ? "configured" : "not_configured" });
  } catch (error) {
    console.error("Erro ao verificar conexao com o banco:", error);
    response.status(503).json({ error: "Banco de dados temporariamente indisponivel" });
  }
});

app.get("/api/config/firebase", (_request, response) => {
  if (!firebaseClientConfigured) {
    response.status(503).json({ error: "Firebase Web nao configurado" });
    return;
  }
  response.json(firebaseClientConfig);
});

app.get("/api/auth/me", async (request, response) => {
  try {
    const user = await requireAuth(request, response);
    if (!user) return;
    response.json({ user: mapUser(user) });
  } catch (error) {
    console.error("Erro ao carregar usuario autenticado:", error);
    if (!response.headersSent) {
      response.status(500).json({ error: "Nao foi possivel carregar sua conta" });
    }
  }
});

app.post("/api/assistant/interpret", async (request, response) => {
  try {
    const user = await requireAuth(request, response);
    if (!user) return;
    if (!runtimeEnv.AI?.run) {
      response.status(503).json({ error: "Assistente de IA temporariamente indisponivel" });
      return;
    }

    const message = String(request.body.message || "").trim();
    if (!message || message.length > 500) {
      response.status(400).json({ error: "Envie um comando entre 1 e 500 caracteres" });
      return;
    }

    const today = /^\d{4}-\d{2}-\d{2}$/.test(String(request.body.today || ""))
      ? String(request.body.today)
      : new Date().toISOString().slice(0, 10);
    const goals = Array.isArray(request.body.goals)
      ? request.body.goals
        .slice(0, 30)
        .map((goal) => String(goal?.name || "").trim().slice(0, 80))
        .filter(Boolean)
      : [];

    const systemPrompt = `Você interpreta comandos financeiros em português brasileiro para um aplicativo de finanças pessoais.
Hoje é ${today}. Converta o pedido em exatamente uma ação estruturada.

Ações permitidas:
- create_transaction: registrar ganho ou despesa. Preencha transactionType, amount, description, category, frequency e date.
- create_goal: criar meta. Preencha goalName e targetAmount.
- deposit_goal: guardar dinheiro em uma meta existente. Preencha goalName e amount.
- set_daily_goal: definir meta diária de ganho. Preencha amount.
- summary_today ou summary_month: consultar resumo. Não invente valores; o aplicativo calculará.
- navigate: abrir uma tela; use tab inicio, novo, metas, destino ou registros.
- unknown: pedido incompleto, ambíguo, destrutivo, aconselhamento financeiro ou ação não permitida.

Regras:
- Nunca autorize exclusão, transferência bancária, compra, investimento, empréstimo ou movimentação externa.
- Não dê recomendação de investimento e não invente dados.
- Valores estão em reais. "50" significa 50, não 0,50.
- Use occasional quando a frequência não for dita. Use ${today} quando a data não for dita.
- Categorias sugeridas para ganhos: Trabalho, Freelance, Venda, Extra, Outro ganho.
- Categorias sugeridas para despesas: Aluguel, Luz, Agua, Wifi, Comida, Mercado, Transporte, Saude, Lazer, Outro gasto.
- Metas disponíveis: ${goals.length ? goals.join(", ") : "nenhuma"}.
- Se faltar valor, tipo ou nome indispensável, retorne unknown e explique em reply o que falta.
- Todos os campos não utilizados devem ser string vazia ou zero.`;

    const aiResult = await runtimeEnv.AI.run(
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      {
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: message },
        ],
        temperature: 0,
        max_tokens: 420,
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "financial_command",
            strict: true,
            schema: assistantActionSchema,
          },
        },
      },
    );

    response.setHeader("Cache-Control", "no-store");
    response.json({ action: normalizeAssistantAction(extractAssistantJson(aiResult)) });
  } catch (error) {
    console.error("Erro ao interpretar comando do assistente:", error);
    if (!response.headersSent) {
      response.status(503).json({ error: "Nao foi possivel interpretar o comando agora" });
    }
  }
});

app.delete("/api/account", async (request, response) => {
  try {
    const user = await requireAuth(request, response);
    if (!user) return;
    const emailConfirmation = String(request.body.emailConfirmation || "").trim().toLowerCase();
    if (!emailConfirmation || emailConfirmation !== String(user.email).trim().toLowerCase()) {
      response.status(400).json({ error: "Confirme o e-mail cadastrado para excluir a conta" });
      return;
    }
    await pool.query("DELETE FROM users WHERE id = $1", [user.id]);
    const deleteResponse = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${encodeURIComponent(runtimeEnv.FIREBASE_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: request.firebaseIdToken }),
      },
    );
    if (!deleteResponse.ok) throw new Error("Nao foi possivel excluir a credencial Firebase");
    response.status(204).end();
  } catch (error) {
    console.error("Erro ao excluir conta:", error);
    if (!response.headersSent) response.status(500).json({ error: "Não foi possível excluir a conta" });
  }
});

app.get("/api/transactions", async (request, response) => {
  const user = await requireAuth(request, response);
  if (!user) return;
  const result = await pool.query("SELECT * FROM transactions WHERE user_id = $1 ORDER BY date DESC, created_at DESC", [user.id]);
  response.json(result.rows.map(mapTransaction));
});

app.post("/api/transactions", async (request, response) => {
  const user = await requireAuth(request, response);
  if (!user) return;
  const { id, type, description, amount, date, category, frequency, note = "", createdAt } = request.body;

  if (!id || !type || !description || !amount || !date || !category || !frequency) {
    response.status(400).json({ error: "Campos obrigatorios faltando" });
    return;
  }

  const normalizedCreatedAt = Number.isFinite(Date.parse(createdAt)) ? new Date(createdAt).toISOString() : new Date().toISOString();
  const result = await pool.query(
    `INSERT INTO transactions (id, user_id, type, description, amount, date, category, frequency, note, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (id) DO NOTHING
     RETURNING *`,
    [id, user.id, type, description, amount, date, category, frequency, note, normalizedCreatedAt],
  );

  if (result.rows[0]) {
    response.status(201).json(mapTransaction(result.rows[0]));
    return;
  }
  const existing = await pool.query("SELECT * FROM transactions WHERE id = $1 AND user_id = $2", [id, user.id]);
  if (!existing.rows[0]) {
    response.status(409).json({ error: "Identificador de registro em uso" });
    return;
  }
  response.json(mapTransaction(existing.rows[0]));
});

app.get("/api/categories", async (request, response) => {
  const user = await requireAuth(request, response);
  if (!user) return;
  const result = await pool.query(
    "SELECT id, type, name FROM custom_categories WHERE user_id = $1 ORDER BY type, LOWER(name)",
    [user.id],
  );
  response.json(result.rows);
});

app.post("/api/categories", async (request, response) => {
  const user = await requireAuth(request, response);
  if (!user) return;
  const id = String(request.body.id || "");
  const type = String(request.body.type || "");
  const name = String(request.body.name || "").trim();

  if (!id || !["income", "expense"].includes(type) || name.length < 2 || name.length > 40) {
    response.status(400).json({ error: "Informe uma categoria entre 2 e 40 caracteres" });
    return;
  }

  try {
    const result = await pool.query(
      `INSERT INTO custom_categories (id, user_id, type, name)
       VALUES ($1, $2, $3, $4)
       RETURNING id, type, name`,
      [id, user.id, type, name],
    );
    response.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === "23505") {
      response.status(409).json({ error: "Esta categoria ja existe" });
      return;
    }
    throw error;
  }
});

app.put("/api/categories/:id", async (request, response) => {
  const user = await requireAuth(request, response);
  if (!user) return;
  const name = String(request.body.name || "").trim();
  if (name.length < 2 || name.length > 40) {
    response.status(400).json({ error: "Informe uma categoria entre 2 e 40 caracteres" });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(
      "SELECT id, type, name FROM custom_categories WHERE id = $1 AND user_id = $2 FOR UPDATE",
      [request.params.id, user.id],
    );
    if (!existing.rows[0]) {
      await client.query("ROLLBACK");
      response.status(404).json({ error: "Categoria nao encontrada" });
      return;
    }

    const category = existing.rows[0];
    const updated = await client.query(
      "UPDATE custom_categories SET name = $1 WHERE id = $2 RETURNING id, type, name",
      [name, category.id],
    );
    await client.query(
      "UPDATE transactions SET category = $1 WHERE user_id = $2 AND type = $3 AND category = $4",
      [name, user.id, category.type, category.name],
    );
    await client.query("COMMIT");
    response.json(updated.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23505") {
      response.status(409).json({ error: "Esta categoria ja existe" });
      return;
    }
    throw error;
  } finally {
    client.release();
  }
});

app.delete("/api/categories/:id", async (request, response) => {
  const user = await requireAuth(request, response);
  if (!user) return;
  const categoryResult = await pool.query(
    "SELECT id, type, name FROM custom_categories WHERE id = $1 AND user_id = $2",
    [request.params.id, user.id],
  );
  const category = categoryResult.rows[0];
  if (!category) {
    response.status(404).json({ error: "Categoria nao encontrada" });
    return;
  }

  const usage = await pool.query(
    "SELECT COUNT(*)::int AS total FROM transactions WHERE user_id = $1 AND type = $2 AND category = $3",
    [user.id, category.type, category.name],
  );
  if (usage.rows[0].total > 0) {
    response.status(409).json({ error: `Esta categoria esta sendo usada em ${usage.rows[0].total} registro(s)` });
    return;
  }

  await pool.query("DELETE FROM custom_categories WHERE id = $1 AND user_id = $2", [category.id, user.id]);
  response.status(204).end();
});

app.delete("/api/transactions/:id", async (request, response) => {
  const user = await requireAuth(request, response);
  if (!user) return;
  await pool.query("DELETE FROM transactions WHERE id = $1 AND user_id = $2", [request.params.id, user.id]);
  response.status(204).end();
});

app.delete("/api/months/:month", async (request, response) => {
  const user = await requireAuth(request, response);
  if (!user) return;
  const month = String(request.params.month || "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    response.status(400).json({ error: "Mes invalido" });
    return;
  }

  const startDate = `${month}-01`;
  const [year, monthNumber] = month.split("-").map(Number);
  const endDate = new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 10);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const deletedTransactions = await client.query(
      "DELETE FROM transactions WHERE user_id = $1 AND date >= $2 AND date < $3 RETURNING id",
      [user.id, startDate, endDate],
    );
    const deletedDeposits = await client.query(
      `DELETE FROM savings_deposits deposit
       USING savings_goals goal
       WHERE deposit.goal_id = goal.id
         AND goal.user_id = $1
         AND deposit.date >= $2
         AND deposit.date < $3
       RETURNING deposit.id`,
      [user.id, startDate, endDate],
    );
    const reopenedGoals = await client.query(
      `UPDATE savings_goals goal
       SET completed_at = NULL
       WHERE goal.user_id = $1
         AND goal.completed_at IS NOT NULL
         AND (SELECT COALESCE(SUM(amount), 0) FROM savings_deposits WHERE goal_id = goal.id) < goal.target_amount
       RETURNING goal.id`,
      [user.id],
    );
    await client.query(
      `INSERT INTO settings (user_id, key, value, updated_at)
       VALUES ($1, $2, 'true', NOW())
       ON CONFLICT (user_id, key)
       DO UPDATE SET value = 'true', updated_at = NOW()`,
      [user.id, `balanceReset:${month}`],
    );
    await client.query("COMMIT");
    response.json({
      month,
      deletedTransactions: deletedTransactions.rowCount,
      deletedDeposits: deletedDeposits.rowCount,
      reopenedGoals: reopenedGoals.rowCount,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

app.get("/api/savings-goals", async (request, response) => {
  const user = await requireAuth(request, response);
  if (!user) return;
  const result = await pool.query(`
    SELECT
      goal.id,
      goal.name,
      goal.target_amount,
      goal.note,
      goal.completed_at,
      COALESCE(SUM(deposit.amount), 0) AS saved_amount,
      COALESCE(
        JSON_AGG(
          JSON_BUILD_OBJECT(
            'id', deposit.id,
            'amount', deposit.amount,
            'date', deposit.date
          )
          ORDER BY deposit.date DESC, deposit.created_at DESC
        ) FILTER (WHERE deposit.id IS NOT NULL),
        '[]'
      ) AS deposits
    FROM savings_goals goal
    LEFT JOIN savings_deposits deposit ON deposit.goal_id = goal.id
    WHERE goal.user_id = $1
    GROUP BY goal.id
    ORDER BY goal.created_at DESC
  `, [user.id]);
  response.json(result.rows.map(mapSavingsGoal));
});

app.post("/api/savings-goals", async (request, response) => {
  const user = await requireAuth(request, response);
  if (!user) return;
  const { id, name, targetAmount, note = "" } = request.body;

  if (!id || !name || !targetAmount) {
    response.status(400).json({ error: "Campos obrigatorios faltando" });
    return;
  }

  const result = await pool.query(
    `INSERT INTO savings_goals (id, user_id, name, target_amount, note)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (id) DO NOTHING
     RETURNING id, name, target_amount, note, completed_at, 0 AS saved_amount, '[]'::json AS deposits`,
    [id, user.id, name, targetAmount, note],
  );

  if (result.rows[0]) {
    response.status(201).json(mapSavingsGoal(result.rows[0]));
    return;
  }
  const existing = await findSavingsGoal(id, user.id);
  if (!existing) {
    response.status(409).json({ error: "Identificador de meta em uso" });
    return;
  }
  response.json(existing);
});

app.put("/api/savings-goals/:id", async (request, response) => {
  const user = await requireAuth(request, response);
  if (!user) return;
  const { name, targetAmount, note = "" } = request.body;

  if (!name || !targetAmount) {
    response.status(400).json({ error: "Campos obrigatorios faltando" });
    return;
  }

  const result = await pool.query(
    `UPDATE savings_goals
     SET name = $1, target_amount = $2, note = $3
     WHERE id = $4 AND user_id = $5
     RETURNING id`,
    [name, targetAmount, note, request.params.id, user.id],
  );

  if (!result.rowCount) {
    response.status(404).json({ error: "Meta nao encontrada" });
    return;
  }

  response.json(await findSavingsGoal(request.params.id, user.id));
});

app.post("/api/savings-goals/:id/deposits", async (request, response) => {
  const user = await requireAuth(request, response);
  if (!user) return;
  const { id, amount, date } = request.body;

  if (!id || !amount || !date) {
    response.status(400).json({ error: "Campos obrigatorios faltando" });
    return;
  }

  const goal = await pool.query("SELECT id FROM savings_goals WHERE id = $1 AND user_id = $2", [request.params.id, user.id]);
  if (!goal.rowCount) {
    response.status(404).json({ error: "Meta nao encontrada" });
    return;
  }

  await pool.query(
    `INSERT INTO savings_deposits (id, goal_id, amount, date)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (id) DO NOTHING`,
    [id, request.params.id, amount, date],
  );

  const result = await pool.query(
    `SELECT
      goal.id,
      goal.name,
      goal.target_amount,
      goal.note,
      goal.completed_at,
      COALESCE(SUM(deposit.amount), 0) AS saved_amount,
      COALESCE(
        JSON_AGG(
          JSON_BUILD_OBJECT(
            'id', deposit.id,
            'amount', deposit.amount,
            'date', deposit.date
          )
          ORDER BY deposit.date DESC, deposit.created_at DESC
        ) FILTER (WHERE deposit.id IS NOT NULL),
        '[]'
      ) AS deposits
    FROM savings_goals goal
    LEFT JOIN savings_deposits deposit ON deposit.goal_id = goal.id
    WHERE goal.id = $1 AND goal.user_id = $2
    GROUP BY goal.id`,
    [request.params.id, user.id],
  );

  response.status(201).json(mapSavingsGoal(result.rows[0]));
});

app.delete("/api/savings-goals/:id", async (request, response) => {
  const user = await requireAuth(request, response);
  if (!user) return;
  await pool.query("DELETE FROM savings_goals WHERE id = $1 AND user_id = $2", [request.params.id, user.id]);
  response.status(204).end();
});

app.post("/api/savings-goals/:id/complete", async (request, response) => {
  const user = await requireAuth(request, response);
  if (!user) return;
  const result = await pool.query(
    `UPDATE savings_goals goal
     SET completed_at = NOW()
     WHERE goal.id = $1
       AND goal.user_id = $2
       AND goal.completed_at IS NULL
       AND (SELECT COALESCE(SUM(amount), 0) FROM savings_deposits WHERE goal_id = goal.id) >= goal.target_amount
     RETURNING goal.id`,
    [request.params.id, user.id],
  );

  if (!result.rowCount) {
    response.status(400).json({ error: "A meta ainda nao atingiu o valor total ou ja foi concluida" });
    return;
  }

  response.json(await findSavingsGoal(request.params.id, user.id));
});

app.get("/api/settings", async (request, response) => {
  const user = await requireAuth(request, response);
  if (!user) return;
  const result = await pool.query("SELECT key, value FROM settings WHERE user_id = $1", [user.id]);
  response.json(Object.fromEntries(result.rows.map((row) => [row.key, row.value])));
});

app.put("/api/settings/:key", async (request, response) => {
  const user = await requireAuth(request, response);
  if (!user) return;
  const value = String(request.body.value ?? "");
  const result = await pool.query(
    `INSERT INTO settings (user_id, key, value, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (user_id, key)
     DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
     RETURNING key, value`,
    [user.id, request.params.key, value],
  );
  response.json(result.rows[0]);
});

if (!isCloudflareWorker) {
  app.get("/download/android", (_request, response, next) => {
    response.type("application/vnd.android.package-archive");
    response.download(androidApkPath, "Planejamento-Financeiro.apk", (error) => {
      if (error && !response.headersSent) next(error);
    });
  });
}

app.get("/api/app-version", (_request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.json({
    version: packageMetadata.version,
    platform: "android",
    downloadUrl: "/download/android",
  });
});

if (!isCloudflareWorker) {
  app.use((_request, response) => {
    response.type("html").send(indexDocument);
  });
}

if (!isCloudflareWorker) {
  ensureRuntimeServices();
  migrate()
    .then(() => {
      app.listen(port, "0.0.0.0", () => {
        console.log(`Planejamento Financeiro em http://127.0.0.1:${port}`);
      });
    })
    .catch((error) => {
      console.error("Erro ao iniciar banco de dados:", error);
      process.exit(1);
    });
}

export { app, migrate };
