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

const MODELS = {
  primaryChat: process.env.OPENAI_MODEL_PRIMARY_CHAT || "gpt-5.4-mini",
  primaryClinical: process.env.OPENAI_MODEL_PRIMARY_CLINICAL || "gpt-5.4-mini",
  primaryUtility: process.env.OPENAI_MODEL_PRIMARY_UTILITY || "gpt-5.4-nano",
  fallbackA: process.env.OPENAI_MODEL_FALLBACK_A || "gpt-5.4-nano",
  fallbackB: process.env.OPENAI_MODEL_FALLBACK_B || "gpt-4.1-mini"
};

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
    fs.readFile(promptPath, "utf8")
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
    `Tema declarado: ${safeText(state.intent) || "No informado"}`,
    `Resumen previo: ${safeText(state.summary) || "Sin resumen"}`,
    `BDI-Y score interno: ${state.beckScore ?? "No aplicado"}`,
    `BDI-Y nivel interno: ${safeText(state.beckLevel) || "No aplicado"}`,
    `EBIPQ score interno: ${state.ebipqScore ?? "No aplicado"}`,
    `Apoyo escolar sugerido: ${state.supportSuggested ? "sí" : "no"}`,
    `Riesgo detectado por reglas internas: ${state.riskDetected ? "sí" : "no"}`
  ].join("\n");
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
      if ((c.type === "output_text" || c.type === "text") && c.text) {
        parts.push(c.text);
      }
    }
  }

  return parts.join("\n").trim();
}

function classifyTask({ mode = "free_chat", state = {}, userMessage = "" }) {
  const text = `${safeText(userMessage)} ${safeText(state.summary)} ${safeText(
    state.intent
  )}`.toLowerCase();

  const riskHints = [
    "suicid",
    "matarme",
    "quiero morir",
    "morirme",
    "hacerme daño",
    "autoles",
    "cortarme",
    "no quiero vivir",
    "kill myself",
    "hurt myself",
    "self harm"
  ];

  const sensitive =
    riskHints.some((k) => text.includes(k)) ||
    state.riskDetected ||
    ["moderado", "severo"].includes(safeText(state.beckLevel).toLowerCase()) ||
    (typeof state.ebipqScore === "number" && state.ebipqScore >= 8);

  if (mode === "draft_email") return "utility";
  if (mode === "impression") return sensitive ? "clinical" : "chat";
  if (mode === "free_chat") return sensitive ? "clinical" : "chat";
  return "chat";
}

function getModelChain(taskType) {
  if (taskType === "clinical") {
    return [MODELS.primaryClinical, MODELS.primaryChat, MODELS.fallbackA, MODELS.fallbackB];
  }

  if (taskType === "utility") {
    return [MODELS.primaryUtility, MODELS.fallbackA, MODELS.primaryChat, MODELS.fallbackB];
  }

  return [MODELS.primaryChat, MODELS.fallbackA, MODELS.primaryUtility, MODELS.fallbackB];
}

function isRetryable(error) {
  const status = error?.status || error?.response?.status;
  const code = error?.code || error?.error?.code || "";
  return (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    code === "rate_limit_exceeded" ||
    code === "insufficient_quota"
  );
}

function localFallback(mode, state = {}, recipient = null) {
  const supportive = [
    "Te leí. ¿Puedes decirlo con otras palabras?",
    "Creo que me perdí un poco. Sigamos con calma.",
    "Gracias por escribirlo. Podemos ordenarlo paso a paso.",
    "Estoy aquí. Puedes decirlo más simple si quieres."
  ];

  if (mode === "draft_email") {
    return "Hola,\n\nMe gustaría conversar con alguien del colegio porque hay cosas que me han estado costando.\n\nGracias.";
  }

  if (mode === "impression") {
    return "Gracias por responder. Si esto te sigue preocupando, puedo ayudarte a escribir al apoyo escolar.";
  }

  return supportive[Math.floor(Math.random() * supportive.length)];
}

function buildUserPrompt({ mode, userMessage, state, recipient, draftMode }) {
  const contextBlock = buildContextBlock(state, mode);

  if (mode === "draft_email") {
    return `Contexto interno:\n${contextBlock}\n\nRedacta un correo breve para ${safeText(recipient?.email) || "psicologosdunalastair@gmail.com"}.\nModo: ${safeText(draftMode) || "student"}.\nNo menciones diagnósticos, escalas, puntajes, gravedad clínica ni teléfonos.\nMáximo 90 palabras.`;
  }

  if (mode === "impression") {
    return `Contexto interno:\n${contextBlock}\n\nRedacta una respuesta breve para el estudiante.\nNo menciones puntajes, escalas, diagnósticos, gravedad clínica ni teléfonos.\nSi parece que necesita apoyo, ofrece escribir a psicologosdunalastair@gmail.com.\nMáximo 55 palabras.`;
  }

  return `Contexto interno:\n${contextBlock}\n\nMensaje del estudiante:\n${safeText(userMessage)}\n\nResponde como Dunnie en máximo 60 palabras.\nNo menciones diagnósticos, escalas, teléfonos ni servicios externos.\nSi no entiendes, pide que lo diga de otra forma, pero no repitas siempre lo mismo.`;
}

async function callOpenAIWithFallback(payload) {
  const taskType = classifyTask(payload);
  const models = getModelChain(taskType);
  let lastError = null;

  for (const model of models) {
    try {
      const response = await openai.responses.create({
        model,
        instructions: systemPrompt,
        input: payload.input
      });

      return {
        text: extractText(response),
        model,
        responseId: response.id || null,
        usedLocalFallback: false
      };
    } catch (error) {
      lastError = error;
      console.error("OPENAI MODEL ERROR", {
        model,
        status: error?.status || null,
        code: error?.code || error?.error?.code || null,
        message: error?.message || null
      });

      if (!isRetryable(error)) break;
    }
  }

  return {
    text: localFallback(payload.mode, payload.state, payload.recipient),
    model: "local_fallback",
    responseId: null,
    usedLocalFallback: true,
    error: lastError?.message || null
  };
}

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    app: "Dunnie",
    hasApiKey: Boolean(process.env.OPENAI_API_KEY),
    models: MODELS
  });
});

app.get("/api/config", async (req, res) => {
  try {
    if (!dunnieConfig) await loadConfig();
    res.json({ config: dunnieConfig });
  } catch (error) {
    console.error("CONFIG ERROR:", error);
    res.status(500).json({ error: "No fue posible cargar la configuración." });
  }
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
      recipient = null,
      draftMode = ""
    } = req.body || {};

    const userPrompt = buildUserPrompt({ mode, userMessage, state, recipient, draftMode });

    const compactHistory = Array.isArray(history)
      ? history
          .slice(-6)
          .map((item) => ({
            role: item.role === "assistant" ? "assistant" : "user",
            content: safeText(item.content)
          }))
          .filter((item) => item.content)
      : [];

    const result = await callOpenAIWithFallback({
      mode,
      state,
      recipient,
      userMessage,
      draftMode,
      input: [...compactHistory, { role: "user", content: userPrompt }]
    });

    res.json({
      text: result.text,
      responseId: result.responseId,
      modelUsed: result.model,
      usedLocalFallback: result.usedLocalFallback,
      fallbackError: result.error || null
    });
  } catch (error) {
    console.error("RESPOND ERROR:", error);
    res.status(500).json({
      error: error?.message || "No fue posible generar una respuesta en este momento."
    });
  }
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

loadConfig()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Dunnie v2 running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error("BOOT ERROR:", error);
    process.exit(1);
  });