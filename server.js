import express from "express";
import cors from "cors";
import path from "path";
import fs from "fs/promises";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import OpenAI from "openai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const MODEL = process.env.OPENAI_MODEL || "gpt-4.1";

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const configPath = path.join(__dirname, "config", "dunnie.config.json");
const promptPath = path.join(__dirname, "config", "system-prompt.md");

let dunnieConfig = null;
let systemPrompt = "";

async function loadConfig() {
  const [configRaw, promptRaw] = await Promise.all([
    fs.readFile(configPath, "utf8"),
    fs.readFile(promptPath, "utf8"),
  ]);
  dunnieConfig = JSON.parse(configRaw);
  systemPrompt = promptRaw;
}

function safeText(value) {
  return value ? String(value).trim() : "";
}

function buildContextBlock(state = {}, mode = "free_chat") {
  return [
    `Modo: ${mode}`,
    `Nombre: ${safeText(state.nombre) || "No informado"}`,
    `Nivel: ${safeText(state.nivel) || "No informado"}`,
    `Resumen: ${safeText(state.summary) || "Sin resumen"}`
  ].join("\n");
}

function extractText(response) {
  if (response.output_text) return response.output_text;
  return "";
}

app.get("/health", (req, res) => {
  res.json({ ok: true });
});

app.get("/api/config", async (req, res) => {
  try {
    if (!dunnieConfig) await loadConfig();
    res.json({ config: dunnieConfig });
  } catch (e) {
    res.status(500).json({ error: "Config error" });
  }
});

app.post("/api/respond", async (req, res) => {
  try {
    if (!openai) {
      return res.status(500).json({
        error: "Falta OPENAI_API_KEY"
      });
    }

    const { userMessage = "", state = {}, history = [] } = req.body;

    const context = buildContextBlock(state);

    const response = await openai.responses.create({
      model: MODEL,
      input: [
        ...history.slice(-6),
        {
          role: "user",
          content: `Contexto:\n${context}\n\nMensaje:\n${userMessage}`
        }
      ]
    });

    const text = extractText(response);

    res.json({ text });

  } catch (error) {
    console.error("ERROR OPENAI:", error);

    res.status(500).json({
      error: error.message,
      status: error.status
    });
  }
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

loadConfig()
  .then(() => {
    app.listen(PORT, () => {
      console.log("RUNNING ON", PORT);
    });
  })
  .catch((err) => {
    console.error("BOOT ERROR", err);
    process.exit(1);
  });
