export const LIVE_PROTOCOL_VERSION = 1;

export const LIVE_CONTROL_IDS = [
  "screen",
  "q-link-1", "q-link-2", "q-link-3", "q-link-4", "q-link",
  "bank-a-e", "bank-b-f", "bank-c-g", "bank-d-h",
  "full-level", "16-levels", "copy", "erase", "note-repeat",
  ...Array.from({ length: 16 }, (_, index) => `pad-${index + 1}`),
  "main", "browse", "track-mix", "track-mute", "next-seq", "menu", "tap-tempo",
  "shift", "undo", "data-dial", "dial-minus", "dial-plus",
  "step-seq", "tc", "sampler", "sample-edit", "program-edit",
  "rec", "over-dub", "stop", "play", "play-start",
];

export const LIVE_ALIASES = {
  record: ["rec"],
  overdub: ["over-dub"],
  "play-from-start": ["play-start"],
  wheel: ["data-dial"],
  "jog-wheel": ["data-dial"],
  "bank-a": ["bank-a-e"],
  "bank-b": ["bank-b-f"],
  "bank-c": ["bank-c-g"],
  "bank-d": ["bank-d-h"],
  "bank-e": ["shift", "bank-a-e"],
  "bank-f": ["shift", "bank-b-f"],
  "bank-g": ["shift", "bank-c-g"],
  "bank-h": ["shift", "bank-d-h"],
  "half-level": ["shift", "full-level"],
  notes: ["shift", "16-levels"],
  delete: ["shift", "copy"],
  latch: ["shift", "note-repeat"],
  grid: ["shift", "main"],
  save: ["shift", "browse"],
  "pad-mix": ["shift", "track-mix"],
  "pad-mute": ["shift", "track-mute"],
  xyfx: ["shift", "next-seq"],
  prefs: ["shift", "menu"],
  global: ["shift", "tap-tempo"],
  redo: ["shift", "undo"],
  automation: ["shift", "step-seq"],
  "tc-on-off": ["shift", "tc"],
  looper: ["shift", "sampler"],
  "q-link-edit": ["shift", "sample-edit"],
  "midi-control": ["shift", "program-edit"],
};

const ACTIONS = ["press", "hold", "turn", "tap"];
const allowedControlIds = new Set(LIVE_CONTROL_IDS);
const toolControlIds = [...LIVE_CONTROL_IDS, ...Object.keys(LIVE_ALIASES)];

function normalizeControlId(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .replaceAll("_", "-")
    .replace(/^pad(\d+)$/, "pad-$1");
}

function requiredText(value, field) {
  const result = String(value ?? "").trim();
  if (!result) throw new Error(`LIVE cue: заполните ${field}.`);
  return result.slice(0, 280);
}

export function normalizeLiveCue(value) {
  if (!value || typeof value !== "object") {
    throw new Error("LIVE cue должен быть объектом.");
  }

  const source = value.controls ?? value.control;
  const requested = Array.isArray(source) ? source : source ? [source] : [];
  if (!requested.length) throw new Error("LIVE cue: укажите control или controls.");

  const controls = [...new Set(requested.flatMap((item) => {
    const id = normalizeControlId(item);
    return LIVE_ALIASES[id] ?? [id];
  }))];
  const unknown = controls.filter((id) => !allowedControlIds.has(id));
  if (unknown.length) {
    throw new Error(`LIVE cue: неизвестные control ID: ${unknown.join(", ")}.`);
  }

  const action = ACTIONS.includes(value.action) ? value.action : "press";
  return {
    id: `live-${Date.now()}`,
    title: requiredText(value.title, "title"),
    instruction: requiredText(value.instruction, "instruction"),
    controls,
    action,
    direction: value.direction === "counterclockwise" ? "counterclockwise" : value.direction === "clockwise" ? "clockwise" : undefined,
    duration: 0,
    note: value.note ? String(value.note).trim().slice(0, 280) : undefined,
  };
}

export function readLiveToolCall(event) {
  if (event?.type !== "response.output_item.done") return null;

  const item = event.item;
  if (item?.type !== "function_call" || item.name !== "show_controls") return null;
  if (!item.call_id || typeof item.arguments !== "string") {
    throw new Error("LIVE tool call: неполные данные вызова.");
  }

  let args;
  try {
    args = JSON.parse(item.arguments);
  } catch {
    throw new Error("LIVE tool call: arguments должен быть корректным JSON.");
  }

  return {
    callId: String(item.call_id),
    cue: normalizeLiveCue(args),
  };
}

export function buildRealtimeSession() {
  return {
    type: "realtime",
    model: "gpt-realtime-2.1",
    reasoning: { effort: "low" },
    output_modalities: ["audio"],
    audio: {
      input: {
        turn_detection: {
          type: "server_vad",
          prefix_padding_ms: 300,
          silence_duration_ms: 520,
        },
      },
      output: { voice: "marin" },
    },
    instructions: `# Роль и цель
Ты — живой преподаватель Akai MPC One+ на русском языке. Помогай пользователю выполнить музыкальную задачу прямо у устройства.

# Поведение
- Говори по-русски, спокойно и коротко.
- Давай ровно один шаг за раз.
- Перед каждой инструкцией о физической кнопке, пэде, ручке или экране обязательно вызови show_controls.
- После инструкции жди, пока пользователь скажет «готово», задаст вопрос или попросит повторить.
- Если версия MPC 2/3 влияет на экран, спроси, что пользователь видит; не выдумывай координаты экранных кнопок.
- Если нужный звук назначен на неизвестный пэд, попроси пользователя найти его на слух и только затем продолжай.
- Не объявляй внутренние рассуждения и не перечисляй следующие шаги заранее.

# Начало
Если задача ещё не названа, спроси: «Что хотите сделать на MPC?»`,
    tools: [
      {
        type: "function",
        name: "show_controls",
        description: "Подсветить на точной раскладке MPC One+ физические элементы для одного текущего действия. Вызывай до того, как произнести инструкцию.",
        parameters: {
          type: "object",
          additionalProperties: false,
          properties: {
            title: { type: "string", description: "Короткое название одного текущего шага на русском." },
            instruction: { type: "string", description: "Одно точное действие пользователя на русском." },
            controls: {
              type: "array",
              minItems: 1,
              maxItems: 8,
              uniqueItems: true,
              items: { type: "string", enum: toolControlIds },
            },
            action: { type: "string", enum: ACTIONS },
            direction: { type: ["string", "null"], enum: ["clockwise", "counterclockwise", null] },
            note: { type: ["string", "null"], description: "Только важное уточнение или различие MPC 2/3." },
          },
          required: ["title", "instruction", "controls", "action", "direction", "note"],
        },
      },
    ],
    tool_choice: "auto",
  };
}
