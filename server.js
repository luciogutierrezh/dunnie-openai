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
  primaryClinical: process.env.OPENAI_MODEL_PRIMARY_CLINICAL || "gpt-5.4",
  primaryUtility: process.env.OPENAI_MODEL_PRIMARY_UTILITY || "gpt-5.4-nano",
  fallbackA: process.env.OPENAI_MODEL_FALLBACK_A || "gpt-5.4-nano",
  fallbackB: process.env.OPENAI_MODEL_FALLBACK_B || "gpt-4.1-mini"
};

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
    `BDI-Y score: ${state.beckScore ?? "No aplicado"}`,
    `BDI-Y nivel: ${safeText(state.beckLevel) || "No aplicado"}`,
    `EBIPQ score: ${state.ebipqScore ?? "No aplicado"}`,
    `Tipo de destinatario solicitado: ${safeText(state.recipientType) || "No aplica"}`
  ].join("\n");
}

function extractText(response) {
  if (!response) return "";
  if (typeof response.output_text === "string" && response.output_text.trim()) return response.output_text.trim();
  const output = Array.isArray(response.output) ? response.output : [];
  const parts = [];
  for (const item of output) {
    if (!item || !Array.isArray(item.content)) continue;
    for (const c of item.content) {
      if ((c.type === "output_text" || c.type === "text") && c.text) parts.push(c.text);
    }
  }
  return parts.join("\n").trim();
}

function classifyTask({ mode = "free_chat", state = {}, userMessage = "" }) {
  const text = `${safeText(userMessage)} ${safeText(state.summary)} ${safeText(state.intent)}`.toLowerCase();
  const riskHints = ["suicid","matarme","quiero morir","hacerme daño","autoles","cortarme","no quiero vivir","kill myself","hurt myself","self harm"];
  const sensitive = riskHints.some(k => text.includes(k)) ||
    ["moderado","severo"].includes(safeText(state.beckLevel).toLowerCase()) ||
    (typeof state.ebipqScore === "number" && state.ebipqScore >= 8);

  if (mode === "draft_email") return "utility";
  if (mode === "impression") return sensitive ? "clinical" : "chat";
  if (mode === "free_chat") return sensitive ? "clinical" : "chat";
  return "chat";
}

function getModelChain(taskType) {
  if (taskType === "clinical") return [MODELS.primaryClinical, MODELS.primaryChat, MODELS.fallbackA, MODELS.fallbackB];
  if (taskType === "utility") return [MODELS.primaryUtility, MODELS.fallbackA, MODELS.primaryChat, MODELS.fallbackB];
  return [MODELS.primaryChat, MODELS.fallbackA, MODELS.primaryUtility, MODELS.fallbackB];
}

function isRetryable(error) {
  const status = error?.status || error?.response?.status;
  const code = error?.code || error?.error?.code || "";
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504 ||
    code === "rate_limit_exceeded" || code === "insufficient_quota";
}

function localFallback(mode, state = {}, recipient = null) {
  const supportive = [
    "Te leí y sigo aquí contigo. Si quieres, puedes contarme un poco más o avanzar paso a paso.",
    "Entiendo. Aunque ahora no pude generar una respuesta más elaborada, igual podemos seguir acompañando esto contigo.",
    "Gracias por seguir aquí. Si quieres, podemos continuar con calma y ordenar mejor lo que te está pasando.",
    "No quiero que un problema técnico corte este espacio. Podemos seguir conversando o tomar una opción concreta."
  ];

  const pick = supportive[Math.floor(Math.random() * supportive.length)];

  if (mode === "draft_email") {
    const toName = safeText(recipient?.nombre) || "[destinatario]";
    return `Estimad@ ${toName},

Me gustaría conversar porque no lo estoy pasando del todo bien y me ayudaría tener un espacio para hablar.

Muchas gracias.`;
  }

  if (mode === "impression") {
    if (
      ["moderado", "severo"].includes(safeText(state.beckLevel).toLowerCase()) ||
      (typeof state.ebipqScore === "number" && state.ebipqScore >= 8)
    ) {
      return "Lo que aparece aquí sugiere que sería importante no dejar esto solo. Sería recomendable pedir apoyo a un adulto de confianza o a un profesional del colegio.";
    }
    return "Lo que cuentas merece atención y cuidado. No hace falta esperar a sentirte mucho peor para hablar con alguien que pueda ayudarte.";
  }

  return pick;
}
  if (mode === "draft_email") {
    const toName = safeText(recipient?.nombre) || "[destinatario]";
    return `Estimad@ ${toName},\n\nMe gustaría conversar porque no lo estoy pasando del todo bien y me ayudaría tener un espacio para hablar.\n\nMuchas gracias.`;
  }
  if (mode === "impression") {
    if (["moderado","severo"].includes(safeText(state.beckLevel).toLowerCase()) || (typeof state.ebipqScore === "number" && state.ebipqScore >= 8)) {
      return "Lo que aparece aquí podría indicar un malestar importante. Sería recomendable que esto no quede solo entre tú y Dunnie y que puedas pedir apoyo a un adulto de confianza o a un profesional del colegio.";
    }
    return "Lo que cuentas merece atención y cuidado. No hace falta esperar a sentirte mucho peor para hablar con alguien que pueda ayudarte.";
  }
  return "Te leí. Hubo un problema momentáneo con la respuesta generativa, pero sigo aquí contigo. Si quieres, puedes seguir contándome o elegir una de las opciones para avanzar.";
}

async function callOpenAIWithFallback(payload) {
  const models = getModelChain(classifyTask(payload));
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
      return res.status(500).json({ error: "OPENAI_API_KEY no está configurada en el servidor." });
    }

    const { mode = "free_chat", userMessage = "", state = {}, history = [], recipient = null } = req.body || {};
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

    const result = await callOpenAIWithFallback({
      mode,
      state,
      recipient,
      userMessage,
      input: [
        ...compactHistory,
        { role: "user", content: userPrompt }
      ]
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
    res.status(500).json({ error: error?.message || "No fue posible generar una respuesta en este momento." });
  }
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

loadConfig()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Dunnie optimized running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error("BOOT ERROR:", error);
    process.exit(1);
  });
