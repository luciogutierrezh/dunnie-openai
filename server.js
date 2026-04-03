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
const MODEL = process.env.OPENAI_MODEL || "gpt-5.4";
const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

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
    fs.readFile(promptPath, "utf8")
  ]);
  dunnieConfig = JSON.parse(configRaw);
  systemPrompt = promptRaw;
}

await loadConfig();

function safeText(value) {
  if (!value) return "";
  return String(value).trim();
}

function buildContextBlock(state = {}, mode = "free_chat") {
  const lines = [
    `Modo: ${mode}`,
    `Nombre: ${safeText(state.nombre) || "No informado"}`,
    `Nivel: ${safeText(state.nivel) || "No informado"}`,
    `Tema declarado: ${safeText(state.intent) || "No informado"}`,
    `Resumen previo: ${safeText(state.summary) || "Sin resumen"}`,
    `BDI-Y score: ${state.beckScore ?? "No aplicado"}`,
    `BDI-Y nivel: ${safeText(state.beckLevel) || "No aplicado"}`,
    `EBIPQ score: ${state.ebipqScore ?? "No aplicado"}`,
    `Tipo de destinatario solicitado: ${safeText(state.recipientType) || "No aplica"}`
  ];
  return lines.join("\n");
}

function extractText(response) {
  if (!response) return "";
  if (typeof response.output_text === "string" && response.output_text.trim()) {
    return response.output_text.trim();
  }
  const output = Array.isArray(response.output) ? response.output : [];
  const parts = [];
  for (const item of output) {
    if (!item || !Array.isArray(item.content)) continue;
    for (const c of item.content) {
      if (c.type === "output_text" && c.text) parts.push(c.text);
    }
  }
  return parts.join("\n").trim();
}

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    app: "Dunnie",
    model: MODEL,
    hasApiKey: Boolean(process.env.OPENAI_API_KEY)
  });
});

app.get("/api/config", (req, res) => {
  res.json({
    config: dunnieConfig,
    logoFallback: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/4RacRXhpZgAASUkqAAgAAAADABIBAwABAAAAAQAAADEBAgAHAAAAMgAAAGmHBAABAAAAOgAAAMgAAABQaWNhc2EAAAYAAJAHAAQAAAAwMjIwAaADAAEAAAABAAAAAqAEAAEAAAAABAAAA6AEAAEAA..." // shortened in transport not used by app
  });
});

app.post("/api/respond", async (req, res) => {
  try {
    if (!openai) {
      return res.status(500).json({
        error: "OPENAI_API_KEY no está configurada en el servidor."
      });
    }

    const {
      mode = "free_chat",
      userMessage = "",
      state = {},
      history = [],
      recipient = null
    } = req.body || {};

    const contextBlock = buildContextBlock(state, mode);

    let userPrompt = "";
    if (mode === "free_chat") {
      userPrompt = `Contexto estructurado:\n${contextBlock}\n\nMensaje del estudiante:\n${safeText(userMessage)}\n\nResponde como Dunnie.`;
    } else if (mode === "impression") {
      userPrompt = `Contexto estructurado:\n${contextBlock}\n\nCon esos antecedentes, redacta una impresión breve, prudente, clara y sin diagnóstico formal.`;
    } else if (mode === "draft_email") {
      userPrompt = `Contexto estructurado:\n${contextBlock}\n\nDestinatario:\nNombre: ${safeText(recipient?.nombre)}\nRol: ${safeText(recipient?.rol)}\nCorreo: ${safeText(recipient?.email)}\n\nRedacta solo el cuerpo del correo.`;
    } else {
      userPrompt = `Contexto estructurado:\n${contextBlock}\n\nMensaje: ${safeText(userMessage)}`;
    }

    const compactHistory = Array.isArray(history)
      ? history.slice(-8).map(item => ({
          role: item.role === "assistant" ? "assistant" : "user",
          content: safeText(item.content)
        })).filter(item => item.content)
      : [];

    const response = await openai.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-4.1",
      instructions: systemPrompt,
      input: [
        ...compactHistory,
        { role: "user", content: userPrompt }
      ]
    });

    const text = extractText(response);

    return res.json({
      text,
      responseId: response.id || null
    });

  } catch (error) {
    console.error("OPENAI ERROR FULL:", error);

    return res.status(500).json({
      error: error?.message || "Error generando respuesta",
      details: error?.error || null,
      status: error?.status || null
    });
  }
});

    const {
      mode = "free_chat",
      userMessage = "",
      state = {},
      history = [],
      recipient = null
    } = req.body || {};

    const contextBlock = buildContextBlock(state, mode);

    let userPrompt = "";
    if (mode === "free_chat") {
      userPrompt = `Contexto estructurado:\n${contextBlock}\n\nMensaje del estudiante:\n${safeText(userMessage)}\n\nResponde como Dunnie.`;
    } else if (mode === "impression") {
      userPrompt = `Contexto estructurado:\n${contextBlock}\n\nCon esos antecedentes, redacta una impresión breve, prudente, clara y sin diagnóstico formal.`;
    } else if (mode === "draft_email") {
      userPrompt = `Contexto estructurado:\n${contextBlock}\n\nDestinatario:\nNombre: ${safeText(recipient?.nombre)}\nRol: ${safeText(recipient?.rol)}\nCorreo: ${safeText(recipient?.email)}\n\nRedacta solo el cuerpo del correo. Debe sonar humano y breve.`;
    } else {
      userPrompt = `Contexto estructurado:\n${contextBlock}\n\nMensaje: ${safeText(userMessage)}`;
    }

    const compactHistory = Array.isArray(history)
      ? history.slice(-8).map(item => ({
          role: item.role === "assistant" ? "assistant" : "user",
          content: safeText(item.content)
        })).filter(item => item.content)
      : [];

    const response = await openai.responses.create({
      model: MODEL,
      reasoning: { effort: "low" },
      instructions: systemPrompt,
      input: [
        ...compactHistory,
        { role: "user", content: userPrompt }
      ]
    });

    const text = extractText(response);
    res.json({ text, responseId: response.id || null });
  } catch (error) {
    console.error("Error /api/respond", error);
    res.status(500).json({
      error: "No fue posible generar una respuesta en este momento."
    });
  }
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Dunnie running on port ${PORT}`);
});
