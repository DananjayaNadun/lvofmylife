const fs = require("fs");
const path = require("path");

const LOCAL_WISHES_PATH = path.join(process.cwd(), "data", "wishes.json");
const ALLOWED_COLORS = new Set(["gold", "rose", "violet", "cyan"]);

function getGitHubConfig() {
  return {
    token: process.env.GITHUB_TOKEN || "",
    repo: process.env.GITHUB_REPO || "DananjayaNadun/lvofmylife",
    branch: process.env.GITHUB_BRANCH || "main",
    filePath: process.env.GITHUB_WISHES_PATH || "data/wishes.json"
  };
}

function readLocalWishes() {
  try {
    const raw = fs.readFileSync(LOCAL_WISHES_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalWishes(wishes) {
  fs.mkdirSync(path.dirname(LOCAL_WISHES_PATH), { recursive: true });
  fs.writeFileSync(LOCAL_WISHES_PATH, JSON.stringify(wishes, null, 2) + "\n", "utf8");
}

function githubHeaders(token) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "lvofmylife-lantern-wishes",
    "X-GitHub-Api-Version": "2022-11-28"
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function readGitHubWishes(cfg) {
  const url = `https://api.github.com/repos/${cfg.repo}/contents/${cfg.filePath}?ref=${encodeURIComponent(cfg.branch)}`;
  const res = await fetch(url, { headers: githubHeaders(cfg.token), cache: "no-store" });
  if (res.status === 404) {
    return { wishes: [], sha: null };
  }
  if (!res.ok) {
    const msg = await res.text();
    throw new Error(`GitHub read failed (${res.status}): ${msg}`);
  }
  const data = await res.json();
  const decoded = Buffer.from(data.content || "", "base64").toString("utf8");
  const parsed = JSON.parse(decoded);
  return {
    wishes: Array.isArray(parsed) ? parsed : [],
    sha: data.sha || null
  };
}

async function commitGitHubWish(cfg, newWish) {
  const url = `https://api.github.com/repos/${cfg.repo}/contents/${cfg.filePath}`;

  for (let attempt = 0; attempt < 3; attempt++) {
    const { wishes, sha } = await readGitHubWishes(cfg);
    const updated = wishes.some((w) => w.id === newWish.id) ? wishes : [newWish, ...wishes];
    const encoded = Buffer.from(JSON.stringify(updated, null, 2) + "\n", "utf8").toString("base64");

    const body = {
      message: "Store released lantern wish [skip ci]",
      content: encoded,
      branch: cfg.branch
    };
    if (sha) body.sha = sha;

    const putRes = await fetch(url, {
      method: "PUT",
      headers: {
        ...githubHeaders(cfg.token),
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });

    if (putRes.ok) {
      return updated;
    }
    if (putRes.status === 409 && attempt < 2) {
      continue;
    }
    const errText = await putRes.text();
    throw new Error(`GitHub write failed (${putRes.status}): ${errText}`);
  }
  throw new Error("GitHub write failed after conflict retries");
}

async function parseJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body || "{}");
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const cfg = getGitHubConfig();

  if (req.method === "GET") {
    try {
      if (cfg.token) {
        const { wishes } = await readGitHubWishes(cfg);
        return res.status(200).json({ wishes, storage: "github" });
      }
      return res.status(200).json({ wishes: readLocalWishes(), storage: "local" });
    } catch (err) {
      return res.status(200).json({
        wishes: readLocalWishes(),
        storage: "fallback",
        warning: err.message
      });
    }
  }

  if (req.method === "POST") {
    let payload;
    try {
      payload = await parseJsonBody(req);
    } catch {
      return res.status(400).json({ error: "Invalid JSON body" });
    }

    const text = typeof payload.text === "string" ? payload.text.trim().slice(0, 90) : "";
    if (!text) {
      return res.status(400).json({ error: "Wish text is required" });
    }

    const author =
      typeof payload.author === "string" && payload.author.trim()
        ? payload.author.trim().slice(0, 40)
        : "Visitor";
    const color = ALLOWED_COLORS.has(payload.color) ? payload.color : "gold";
    const countryHeader = req.headers["x-vercel-ip-country"];
    const country = typeof countryHeader === "string" && countryHeader ? countryHeader : undefined;

    const newWish = {
      id: `wish-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      text,
      author,
      color,
      ...(country ? { country } : {}),
      createdAt: new Date().toISOString()
    };

    try {
      if (cfg.token) {
        const wishes = await commitGitHubWish(cfg, newWish);
        return res.status(201).json({ wish: newWish, wishes, storage: "github" });
      }
      if (!process.env.VERCEL) {
        const wishes = [newWish, ...readLocalWishes()];
        writeLocalWishes(wishes);
        return res.status(201).json({ wish: newWish, wishes, storage: "local" });
      }
      return res.status(503).json({
        error: "Server storage is not configured. Add GITHUB_TOKEN in Vercel Environment Variables."
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ error: "Method not allowed" });
};
