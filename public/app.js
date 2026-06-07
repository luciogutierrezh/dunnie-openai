const CONFIG_URL = "/api/config";
const RESPOND_URL = "/api/respond";

const SUPPORT_EMAIL = "psicologosdunalastair@gmail.com";
const SUPPORT_PEOPLE = "Mr Daniel López, Miss Ariam Parra y Miss Valentina Contreras";

const state = {
  config: null,
  open: false,
  stage: "idle",
  nombre: "",
  nivel: "",
  intent: "",
  summary: "",
  beckAnswers: [],
  ebipqAnswers: [],
  beckScore: null,
  beckLevel: "",
  ebipqScore: null,
  freeTurns: 0,
  supportSuggested: false,
  riskDetected: false,
  history: []
};

const RISK_WORDS = [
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
  "self harm",
  "better off dead"
];

const el = {
  widget: document.getElementById("widget"),
  launcherBtn: document.getElementById("launcherBtn"),
  closeBtn: document.getElementById("closeBtn"),
  messages: document.getElementById("messages"),
  chips: document.getElementById("chips"),
  input: document.getElementById("input"),
  send: document.getElementById("send"),
  progress: document.getElementById("progress"),
  screenHint: document.getElementById("screenHint")
};

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function nl2br(value) {
  return escapeHtml(value).replace(/\n/g, "<br>");
}

function setLogoSources() {
  document.querySelectorAll(".logo-dunnie").forEach((img) => {
    img.onerror = () => {};
  });
}

async function loadConfig() {
  const res = await fetch(CONFIG_URL);
  const data = await res.json();
  state.config = data.config;
}

function openWidget() {
  state.open = true;
  el.widget.classList.remove("hidden");
  if (el.screenHint) el.screenHint.style.display = "none";
  if (!el.messages.children.length) startFlow();
}

function closeWidget() {
  state.open = false;
  el.widget.classList.add("hidden");
}

function setProgress(text = "") {
  el.progress.textContent = text;
}

function setInputEnabled(enabled, placeholder = "Escríbeme lo que quieras...") {
  el.input.disabled = !enabled;
  el.send.disabled = !enabled;
  el.input.placeholder = enabled ? placeholder : "Elige una opción arriba";
  el.input.style.opacity = enabled ? "1" : "0.55";
  el.send.style.opacity = enabled ? "1" : "0.55";
  el.send.style.cursor = enabled ? "pointer" : "not-allowed";
}

function scrollBottom() {
  setTimeout(() => {
    el.messages.scrollTop = el.messages.scrollHeight;
  }, 30);
}

function avatarBot() {
  return `<div class="avatar"><img src="/dunnie-logo.jpg" alt="Dunnie" class="logo-dunnie"></div>`;
}

function avatarUser() {
  const initial = (state.nombre || "T").trim().charAt(0).toUpperCase();
  return `<div class="avatar">${escapeHtml(initial)}</div>`;
}

function pushHistory(role, content) {
  state.history.push({ role, content });
  state.history = state.history.slice(-10);
}

function addBubble(html, kind = "bot", extraClass = "") {
  const row = document.createElement("div");
  row.className = `row ${kind === "user" ? "user" : ""}`;
  const bubbleClass =
    kind === "user" ? "bubble user" : `bubble bot ${extraClass}`.trim();

  row.innerHTML = `${
    kind === "user" ? avatarUser() : avatarBot()
  }<div class="${bubbleClass}">${html}</div>`;

  el.messages.appendChild(row);
  setLogoSources();
  scrollBottom();
}

function addUser(text) {
  pushHistory("user", text);
  addBubble(nl2br(text), "user");
}

function typingOn() {
  typingOff();
  const row = document.createElement("div");
  row.id = "typingRow";
  row.className = "row";
  row.innerHTML = `${avatarBot()}<div class="typing"><span></span><span></span><span></span></div>`;
  el.messages.appendChild(row);
  setLogoSources();
  scrollBottom();
}

function typingOff() {
  const t = document.getElementById("typingRow");
  if (t) t.remove();
}

async function bot(text, extraClass = "") {
  typingOn();
  const delay = Math.min(850, 250 + text.length * 2.4);
  await new Promise((r) => setTimeout(r, delay));
  typingOff();
  pushHistory("assistant", text.replace(/<br>/g, "\n").replace(/<[^>]+>/g, ""));
  addBubble(text, "bot", extraClass);
}

function setChips(items = []) {
  el.chips.innerHTML = "";
  setInputEnabled(items.length === 0);

  items.forEach((item) => {
    const b = document.createElement("button");
    b.className = "chip";
    b.textContent = item.label;
    b.dataset.value = item.value;
    b.dataset.label = item.label;
    el.chips.appendChild(b);
  });
}

function clearChips() {
  el.chips.innerHTML = "";
  setInputEnabled(true);
}

function containsRisk(text) {
  const t = String(text || "").toLowerCase();
  return RISK_WORDS.some((k) => t.includes(k));
}

function cleanName(raw) {
  const text = String(raw || "").trim();
  if (!text) return "";

  let cleaned = text
    .replace(/^ll[aá]mame\s+/i, "")
    .replace(/^me llamo\s+/i, "")
    .replace(/^soy\s+/i, "")
    .replace(/^mi nombre es\s+/i, "")
    .replace(/^me dicen\s+/i, "")
    .trim();

  cleaned = cleaned.split(/\s+/)[0] || "";
  cleaned = cleaned.replace(/[^\p{L}0-9áéíóúÁÉÍÓÚñÑ_-]/gu, "");
  return cleaned.slice(0, 15);
}

function getSupportRecipient() {
  return {
    nombre: "Equipo de apoyo Dunalastair Las Condes",
    rol: "Psicología y convivencia escolar",
    email: SUPPORT_EMAIL
  };
}

async function askModel(mode, payload = {}) {
  const res = await fetch(RESPOND_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mode,
      history: state.history,
      state: {
        nombre: state.nombre,
        nivel: state.nivel,
        intent: state.intent,
        summary: state.summary,
        beckScore: state.beckScore,
        beckLevel: state.beckLevel,
        ebipqScore: state.ebipqScore,
        supportSuggested: state.supportSuggested,
        riskDetected: state.riskDetected,
        recipientType: payload.recipientType || ""
      },
      userMessage: payload.userMessage || "",
      recipient: payload.recipient || null,
      draftMode: payload.mode || ""
    })
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Error del servidor");

  if (data.usedLocalFallback) {
    console.warn("Dunnie fallback local activado:", data.fallbackError || "sin detalle");
  } else if (data.modelUsed) {
    console.log("Modelo usado:", data.modelUsed);
  }

  return data.text;
}

async function schoolSupportFlow() {
  state.riskDetected = true;
  state.supportSuggested = true;
  state.stage = "post_assessment";
  clearChips();
  setProgress("");

  await bot(
    `Gracias por contarlo. No tienes que resolver esto solo/a.<br><br>Puedo ayudarte a escribir a <b>${SUPPORT_EMAIL}</b>. Lo pueden leer ${SUPPORT_PEOPLE}, profesionales de Dunalastair LC dispuestos a ayudarte.`,
    "notice"
  );

  setChips([
    { label: "Escribir como yo", value: "draft_student" },
    { label: "Que Dunnie me presente", value: "draft_dunnie" },
    { label: "Seguir conversando", value: "keep_chat" }
  ]);
}

async function startFlow() {
  state.stage = "ask_name";
  setInputEnabled(true, "Escribe solo un nombre o apodo");

  await bot(
    `<b>Hola, soy Dunnie.</b><br><br>Estoy aquí para escucharte y ayudarte a encontrar apoyo dentro de Dunalastair si lo necesitas.<br><br>¿Cómo quieres que te llame?<br><span class="mini-hint">Escribe solo un nombre o apodo.</span>`
  );
}

async function handleText(text) {
  if (!text.trim()) return;
  if (el.input.disabled) return;

  addUser(text);

  if (!state.riskDetected && containsRisk(text)) {
    await schoolSupportFlow();
    return;
  }

  if (state.stage === "ask_name") {
    const name = cleanName(text);

    if (!name || text.trim().split(/\s+/).length > 3) {
      await bot(`Para hacerlo simple, escribe solo un nombre o apodo. Por ejemplo: <b>Peter</b> o <b>Santi</b>.`);
      return;
    }

    state.nombre = name;
    state.stage = "ask_level";

    await bot(`Gracias, <b>${escapeHtml(state.nombre)}</b>. ¿En qué nivel estás?`);
    setChips([
      ...state.config.levels.map((n) => ({ label: n.label, value: n.value })),
      { label: "Prefiero no decirlo", value: "no_level" }
    ]);
    return;
  }

  if (state.stage === "free_chat") {
    state.freeTurns += 1;

    try {
      const reply = await askModel("free_chat", { userMessage: text });
      state.summary = [state.summary, text].filter(Boolean).slice(-2).join(" | ").slice(-400);
      await bot(nl2br(reply));
    } catch {
      await bot(`Me perdí un poco. ¿Puedes decirlo con otras palabras?`, "notice");
    }

    if (state.freeTurns >= 2 && !state.beckAnswers.length) {
      state.stage = "offer_questions";
      await bot(`Puedo hacerte unas preguntas cortas para orientarte mejor. No es una prueba ni un diagnóstico. ¿Quieres?`);
      setChips([
        { label: "Sí", value: "start_beck" },
        { label: "Prefiero seguir hablando", value: "continue_talk" }
      ]);
    }
    return;
  }

  if (state.stage === "talk_home") {
    try {
      const reply = await askModel("free_chat", {
        userMessage: `Ayúdame a decirle esto a un adulto de confianza: ${text}`
      });
      await bot(nl2br(reply));
    } catch {
      await bot(`Podrías empezar así: “Necesito contarte algo que me está costando. ¿Puedes escucharme un momento?”`);
    }
    state.stage = "free_chat";
    return;
  }

  try {
    const reply = await askModel("free_chat", { userMessage: text });
    await bot(nl2br(reply));
  } catch {
    await bot(`Creo que no entendí bien. ¿Puedes escribirlo de otra forma?`, "notice");
  }
}

async function handleChoice(value, label) {
  addUser(label);

  if (!state.riskDetected && containsRisk(label)) {
    await schoolSupportFlow();
    return;
  }

  if (state.stage === "ask_level") {
    state.nivel = value === "no_level" ? "" : value;
    state.stage = "free_chat";
    clearChips();

    await bot(`Gracias. ¿Cómo has estado últimamente?`);
    setChips([
      { label: "No muy bien", value: "bad" },
      { label: "Me siento solo/a", value: "lonely" },
      { label: "Alguien me molesta", value: "bullying" },
      { label: "Triste o sin energía", value: "sad" },
      { label: "Solo quiero hablar", value: "talk" }
    ]);
    return;
  }

  if (state.stage === "free_chat") {
    state.intent = value;
    state.freeTurns += 1;
    clearChips();

    const promptMap = {
      bad: "No lo estoy pasando bien.",
      lonely: "Me siento solo o sola.",
      bullying: "Hay alguien que me molesta o me trata mal.",
      sad: "Me siento triste o con poca energía.",
      talk: "Solo quiero hablar."
    };

    try {
      const reply = await askModel("free_chat", { userMessage: promptMap[value] || label });
      state.summary = [state.summary, promptMap[value] || label].filter(Boolean).slice(-2).join(" | ").slice(-400);
      await bot(nl2br(reply));
    } catch {
      await bot(`Gracias por decirlo. Te escucho.`);
    }

    if (state.freeTurns >= 1 && !state.beckAnswers.length) {
      state.stage = "offer_questions";
      await bot(`Puedo hacerte unas preguntas cortas para orientarte mejor. ¿Quieres?`);
      setChips([
        { label: "Sí", value: "start_beck" },
        { label: "Prefiero seguir hablando", value: "continue_talk" }
      ]);
    }
    return;
  }

  if (state.stage === "offer_questions") {
    clearChips();
    if (value === "start_beck") startBeck();
    else {
      state.stage = "free_chat";
      await bot(`Está bien. Cuéntame con calma.`);
    }
    return;
  }

  if (state.stage === "post_beck") {
    clearChips();
    if (value === "start_ebipq") startEbipq();
    else if (value === "draft_student") buildDraft("student");
    else if (value === "draft_dunnie") buildDraft("dunnie");
    else {
      state.stage = "free_chat";
      await bot(`Está bien. Seguimos conversando.`);
    }
    return;
  }

  if (state.stage === "post_assessment") {
    clearChips();
    if (value === "draft_student") return buildDraft("student");
    if (value === "draft_dunnie") return buildDraft("dunnie");
    if (value === "tell_home") {
      state.stage = "talk_home";
      await bot(`Claro. Escribe lo que quisieras decirle, y te ayudo a dejarlo simple.`);
      return;
    }
    state.stage = "free_chat";
    await bot(`Está bien. Seguimos conversando.`);
    return;
  }
}

function startBeck() {
  state.stage = "beck";
  state.beckAnswers = [];
  state.beckScore = null;
  setProgress(`Pregunta 1 de ${state.config.bdiY.length}`);

  bot(`Te haré preguntas breves. Elige la opción que más se acerque a cómo has estado.`).then(() => {
    askBeckItem(0);
  });
}

function askBeckItem(idx) {
  const item = state.config.bdiY[idx];
  setProgress(`Pregunta ${idx + 1} de ${state.config.bdiY.length}`);
  bot(item.q).then(() => {
    setChips(item.opts.map((opt, i) => ({ label: opt, value: String(i) })));
  });
}

function startEbipq() {
  state.stage = "ebipq";
  state.ebipqAnswers = [];
  state.ebipqScore = null;
  setProgress(`Pregunta 1 de ${state.config.ebipq.length}`);

  bot(`Ahora unas preguntas sobre cómo ha sido la relación con otros en el colegio.`).then(() => {
    askEbipqItem(0);
  });
}

function askEbipqItem(idx) {
  const item = state.config.ebipq[idx];
  setProgress(`Pregunta ${idx + 1} de ${state.config.ebipq.length}`);
  bot(item.q).then(() => {
    setChips(item.opts.map((opt, i) => ({ label: opt, value: String(i) })));
  });
}

async function finishBeck() {
  setProgress("");
  state.beckScore = state.beckAnswers.reduce((a, b) => a + b, 0);

  if (state.beckScore <= 9) state.beckLevel = "normal";
  else if (state.beckScore <= 16) state.beckLevel = "leve";
  else if (state.beckScore <= 23) state.beckLevel = "moderado";
  else state.beckLevel = "severo";

  state.stage = "post_beck";

  if (["moderado", "severo"].includes(state.beckLevel)) {
    state.supportSuggested = true;
    await bot(
      `Gracias por responder. Me parece buena idea que no te quedes solo/a con esto.<br><br>Puedo ayudarte a escribir a <b>${SUPPORT_EMAIL}</b>. Lo pueden leer ${SUPPORT_PEOPLE}.`,
      "notice"
    );
    setChips([
      { label: "Escribir como yo", value: "draft_student" },
      { label: "Que Dunnie me presente", value: "draft_dunnie" },
      { label: "Seguir con preguntas del colegio", value: "start_ebipq" }
    ]);
  } else if (state.beckLevel === "leve") {
    await bot(`Gracias por responder. Podemos seguir conversando o revisar si esto tiene que ver con algo que pasa en el colegio.`);
    setChips([
      { label: "Seguir con preguntas del colegio", value: "start_ebipq" },
      { label: "Seguir conversando", value: "keep_chat" }
    ]);
  } else {
    await bot(`Gracias por responder. Podemos seguir conversando si quieres.`);
    setChips([
      { label: "Seguir conversando", value: "keep_chat" },
      { label: "Preguntas sobre el colegio", value: "start_ebipq" }
    ]);
  }
}

async function finishEbipq() {
  setProgress("");
  state.ebipqScore = state.ebipqAnswers.reduce((a, b) => a + b, 0);
  state.stage = "post_assessment";

  if (state.ebipqScore >= 8 || ["moderado", "severo"].includes(state.beckLevel)) {
    state.supportSuggested = true;
    await bot(
      `Gracias por responder. Creo que sería bueno que alguien del colegio pueda acompañarte.<br><br>Puedo ayudarte a escribir a <b>${SUPPORT_EMAIL}</b>. Lo leen ${SUPPORT_PEOPLE}.`,
      "notice"
    );
    setChips([
      { label: "Escribir como yo", value: "draft_student" },
      { label: "Que Dunnie me presente", value: "draft_dunnie" },
      { label: "Hablar con un adulto en casa", value: "tell_home" },
      { label: "Seguir conversando", value: "keep_chat" }
    ]);
  } else {
    await bot(`Gracias por responder. Si algo de esto te sigue preocupando, podemos seguir hablándolo.`);
    setChips([
      { label: "Seguir conversando", value: "keep_chat" },
      { label: "Escribir al apoyo escolar", value: "draft_student" }
    ]);
  }
}

async function buildDraft(mode) {
  const recipient = getSupportRecipient();
  let body = "";

  try {
    body = await askModel("draft_email", { recipientType: "school_support", recipient, mode });
  } catch {
    const nameLine = state.nombre ? `Mi nombre es ${state.nombre}` : "Soy estudiante del colegio";
    body =
      mode === "dunnie"
        ? `Hola,\n\nDunnie me ayudó a escribir porque me gustaría conversar con alguien del colegio. Hay cosas que me han estado costando y creo que me ayudaría recibir apoyo.\n\nGracias.`
        : `Hola,\n\n${nameLine}. Me gustaría conversar con alguien del colegio porque hay cosas que me han estado costando.\n\nGracias.`;
  }

  const subject = "Quisiera conversar";
  const mailto = `mailto:${encodeURIComponent(recipient.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  const html = `
    <div class="card-mail">
      <b>Para:</b> ${escapeHtml(recipient.email)}<br>
      <span class="mini-hint">Lo pueden leer ${escapeHtml(SUPPORT_PEOPLE)}.</span>
      <br><br>
      <b>Asunto:</b> ${escapeHtml(subject)}<br><br>
      ${nl2br(body)}
      <div class="actions">
        <a href="${mailto}">Abrir en tu correo</a>
        <a href="#" data-copy="1">Copiar texto</a>
      </div>
    </div>
  `;

  addBubble(html, "bot");
  pushHistory("assistant", body);

  const card = el.messages.lastElementChild;
  const copyButton = card.querySelector('[data-copy="1"]');
  if (copyButton) {
    copyButton.addEventListener("click", async (e) => {
      e.preventDefault();
      await navigator.clipboard.writeText(`Asunto: ${subject}\n\n${body}`);
    });
  }

  await bot(`Puedes enviarlo si te hace sentido. También puedes cambiar lo que quieras antes de mandarlo.`);
  state.stage = "free_chat";
}

function submitText() {
  if (el.input.disabled) return;
  const text = el.input.value.trim();
  if (!text) return;
  el.input.value = "";
  el.input.style.height = "auto";
  handleText(text);
}

el.launcherBtn.addEventListener("click", () => (state.open ? closeWidget() : openWidget()));
el.closeBtn.addEventListener("click", closeWidget);
el.send.addEventListener("click", submitText);

el.input.addEventListener("input", () => {
  el.input.style.height = "auto";
  el.input.style.height = Math.min(el.input.scrollHeight, 110) + "px";
});

el.input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    submitText();
  }
});

el.chips.addEventListener("click", async (e) => {
  const button = e.target.closest(".chip");
  if (!button) return;

  const value = button.dataset.value;
  const label = button.dataset.label || button.textContent;

  if (state.stage === "beck") {
    const selected = [...el.chips.querySelectorAll(".chip")].findIndex((x) => x === button);
    if (selected > -1) {
      addUser(label);
      clearChips();

      if (state.beckAnswers.length === 8 && selected >= 2 && !state.riskDetected) {
        await schoolSupportFlow();
        return;
      }

      state.beckAnswers.push(selected);
      if (state.beckAnswers.length < state.config.bdiY.length) askBeckItem(state.beckAnswers.length);
      else finishBeck();
    }
    return;
  }

  if (state.stage === "ebipq") {
    const selected = [...el.chips.querySelectorAll(".chip")].findIndex((x) => x === button);
    if (selected > -1) {
      addUser(label);
      clearChips();
      state.ebipqAnswers.push(selected);
      if (state.ebipqAnswers.length < state.config.ebipq.length) askEbipqItem(state.ebipqAnswers.length);
      else finishEbipq();
    }
    return;
  }

  await handleChoice(value, label);
});

async function boot() {
  setLogoSources();
  await loadConfig();
  setInputEnabled(true);
  if (window.self !== window.top) openWidget();
}

boot().catch((err) => {
  console.error(err);
  addBubble("No fue posible iniciar Dunnie correctamente.", "bot", "crisis");
});