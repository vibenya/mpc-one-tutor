"use client";

import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import acousticLooperSource from "../examples/acoustic-instrument-looper.yaml?raw";
import lofiLessonSource from "../examples/lofi-hip-hop.yaml?raw";
import { normalizeLiveCue, readLiveToolCall } from "../lib/liveProtocol.mjs";

type Action = "press" | "hold" | "turn" | "tap";
type ViewMode = "diagram" | "overlay" | "photo";
type EditorFormat = "yaml" | "json";
type AppScreen = "library" | "lesson" | "live";
type Difficulty = "Начальный" | "Средний";
type LiveStatus = "idle" | "connecting" | "listening" | "speaking" | "error";

type ScreenPoint = {
  x: number;
  y: number;
  label?: string;
};

type TutorialStep = {
  id: string;
  title: string;
  instruction: string;
  controls: string[];
  action: Action;
  direction?: "clockwise" | "counterclockwise";
  screen?: ScreenPoint;
  duration: number;
  note?: string;
};

type Tutorial = {
  schemaVersion: 1;
  id: string;
  title: string;
  summary: string;
  estimatedMinutes?: number;
  category?: string;
  difficulty?: Difficulty;
  steps: TutorialStep[];
};

type RealtimeToolResult = {
  callId: string;
  cue: TutorialStep;
};

type ControlShape = "screen" | "pad" | "key" | "wide-key" | "knob" | "dial";

type DeviceControl = {
  id: string;
  label: string;
  secondary?: string;
  shortLabel?: string;
  shape: ControlShape;
  x: number;
  y: number;
  w: number;
  h: number;
};

const controls: DeviceControl[] = [
  { id: "screen", label: "TOUCHSCREEN", shape: "screen", x: 3.7, y: 7.2, w: 61.8, h: 38.8 },
  { id: "q-link-1", label: "Q-LINK 1", shape: "knob", x: 70.1, y: 5.8, w: 7.6, h: 7.6 },
  { id: "q-link-2", label: "Q-LINK 2", shape: "knob", x: 70.1, y: 17.1, w: 7.6, h: 7.6 },
  { id: "q-link-3", label: "Q-LINK 3", shape: "knob", x: 70.1, y: 28.6, w: 7.6, h: 7.6 },
  { id: "q-link-4", label: "Q-LINK 4", shape: "knob", x: 70.1, y: 39.8, w: 7.6, h: 7.6 },
  { id: "q-link", label: "Q-LINK", shape: "key", x: 86.1, y: 21.0, w: 4.8, h: 2.5 },
  { id: "bank-a-e", label: "A", secondary: "E", shape: "key", x: 82.4, y: 35.9, w: 4.8, h: 2.4 },
  { id: "bank-b-f", label: "B", secondary: "F", shape: "key", x: 90.4, y: 35.9, w: 4.8, h: 2.4 },
  { id: "bank-c-g", label: "C", secondary: "G", shape: "key", x: 82.4, y: 42.8, w: 4.8, h: 2.4 },
  { id: "bank-d-h", label: "D", secondary: "H", shape: "key", x: 90.4, y: 42.8, w: 4.8, h: 2.4 },

  { id: "full-level", label: "FULL LEVEL", secondary: "HALF LEVEL", shape: "key", x: 5.1, y: 50.4, w: 4.8, h: 2.4 },
  { id: "16-levels", label: "16 LEVELS", secondary: "NOTES", shape: "key", x: 4.9, y: 58.4, w: 5.0, h: 2.5 },
  { id: "copy", label: "COPY", secondary: "DELETE", shape: "key", x: 4.8, y: 66.6, w: 5.1, h: 2.5 },
  { id: "erase", label: "ERASE", shape: "wide-key", x: 4.1, y: 77.8, w: 5.4, h: 4.8 },
  { id: "note-repeat", label: "NOTE REPEAT", secondary: "LATCH", shape: "wide-key", x: 3.8, y: 88.8, w: 5.5, h: 4.5 },

  { id: "pad-13", label: "PAD 13", shape: "pad", x: 13.4, y: 50.2, w: 9.5, h: 9.4 },
  { id: "pad-14", label: "PAD 14", shape: "pad", x: 24.0, y: 50.2, w: 9.5, h: 9.4 },
  { id: "pad-15", label: "PAD 15", shape: "pad", x: 34.7, y: 50.2, w: 9.5, h: 9.4 },
  { id: "pad-16", label: "PAD 16", shape: "pad", x: 45.6, y: 50.2, w: 9.5, h: 9.4 },
  { id: "pad-9", label: "PAD 9", shape: "pad", x: 13.2, y: 61.2, w: 9.5, h: 9.4 },
  { id: "pad-10", label: "PAD 10", shape: "pad", x: 23.9, y: 61.2, w: 9.5, h: 9.4 },
  { id: "pad-11", label: "PAD 11", shape: "pad", x: 34.6, y: 61.2, w: 9.5, h: 9.4 },
  { id: "pad-12", label: "PAD 12", shape: "pad", x: 45.5, y: 61.2, w: 9.5, h: 9.4 },
  { id: "pad-5", label: "PAD 5", shape: "pad", x: 13.0, y: 72.2, w: 9.5, h: 9.4 },
  { id: "pad-6", label: "PAD 6", shape: "pad", x: 23.8, y: 72.2, w: 9.5, h: 9.4 },
  { id: "pad-7", label: "PAD 7", shape: "pad", x: 34.5, y: 72.2, w: 9.5, h: 9.4 },
  { id: "pad-8", label: "PAD 8", shape: "pad", x: 45.4, y: 72.2, w: 9.5, h: 9.4 },
  { id: "pad-1", label: "PAD 1", shape: "pad", x: 12.9, y: 83.4, w: 9.5, h: 9.4 },
  { id: "pad-2", label: "PAD 2", shape: "pad", x: 23.7, y: 83.4, w: 9.5, h: 9.4 },
  { id: "pad-3", label: "PAD 3", shape: "pad", x: 34.4, y: 83.4, w: 9.5, h: 9.4 },
  { id: "pad-4", label: "PAD 4", shape: "pad", x: 45.3, y: 83.4, w: 9.5, h: 9.4 },

  { id: "main", label: "MAIN", secondary: "GRID", shape: "key", x: 58.3, y: 50.5, w: 5.0, h: 2.5 },
  { id: "browse", label: "BROWSE", secondary: "SAVE", shape: "key", x: 66.4, y: 50.5, w: 5.0, h: 2.5 },
  { id: "track-mix", label: "TRACK MIX", secondary: "PAD MIX", shape: "key", x: 74.5, y: 50.5, w: 5.0, h: 2.5 },
  { id: "track-mute", label: "TRACK MUTE", secondary: "PAD MUTE", shape: "key", x: 82.6, y: 50.5, w: 5.0, h: 2.5 },
  { id: "next-seq", label: "NEXT SEQ", secondary: "XYFX", shape: "key", x: 90.6, y: 50.5, w: 5.0, h: 2.5 },
  { id: "menu", label: "MENU", secondary: "PREFS", shape: "key", x: 58.2, y: 58.8, w: 5.1, h: 2.5 },
  { id: "tap-tempo", label: "TAP TEMPO", secondary: "GLOBAL", shape: "key", x: 90.5, y: 58.9, w: 5.0, h: 2.5 },
  { id: "shift", label: "SHIFT", shape: "wide-key", x: 58.0, y: 66.7, w: 5.8, h: 4.1 },
  { id: "undo", label: "UNDO", secondary: "REDO", shape: "key", x: 90.5, y: 67.2, w: 5.1, h: 2.6 },
  { id: "data-dial", label: "DATA DIAL", shortLabel: "DATA", shape: "dial", x: 70.8, y: 56.2, w: 12.9, h: 13.0 },
  { id: "dial-minus", label: "−", shape: "key", x: 71.0, y: 72.2, w: 4.1, h: 2.6 },
  { id: "dial-plus", label: "+", shape: "key", x: 79.5, y: 72.2, w: 4.1, h: 2.6 },

  { id: "step-seq", label: "STEP SEQ", secondary: "AUTOMATION", shape: "wide-key", x: 57.8, y: 78.9, w: 6.0, h: 4.3 },
  { id: "tc", label: "TC", secondary: "ON/OFF", shape: "wide-key", x: 66.3, y: 78.9, w: 5.5, h: 4.3 },
  { id: "sampler", label: "SAMPLER", secondary: "LOOPER", shape: "wide-key", x: 74.6, y: 78.9, w: 5.5, h: 4.3 },
  { id: "sample-edit", label: "SAMPLE EDIT", secondary: "Q-LINK EDIT", shape: "wide-key", x: 82.6, y: 78.9, w: 5.6, h: 4.3 },
  { id: "program-edit", label: "PROGRAM EDIT", secondary: "MIDI CTRL", shape: "wide-key", x: 90.6, y: 78.9, w: 5.6, h: 4.3 },
  { id: "rec", label: "REC", shape: "wide-key", x: 58.4, y: 89.1, w: 5.2, h: 4.3 },
  { id: "over-dub", label: "OVER DUB", shape: "wide-key", x: 66.7, y: 89.1, w: 5.2, h: 4.3 },
  { id: "stop", label: "STOP", shape: "wide-key", x: 75.1, y: 89.1, w: 5.2, h: 4.3 },
  { id: "play", label: "PLAY", shape: "wide-key", x: 83.3, y: 89.1, w: 5.2, h: 4.3 },
  { id: "play-start", label: "PLAY START", shape: "wide-key", x: 91.5, y: 89.1, w: 5.2, h: 4.3 },
];

const controlById = new Map(controls.map((control) => [control.id, control]));

const aliases: Record<string, string[]> = {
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

const actionLabels: Record<Action, string> = {
  press: "Нажмите",
  hold: "Удерживайте",
  turn: "Поверните",
  tap: "Коснитесь",
};

const builtInTutorials: Tutorial[] = [
  {
    schemaVersion: 1,
    id: "hardware-tour",
    title: "Экскурсия по панели",
    summary: "Найдите экран, основные режимы, энкодеры и транспорт.",
    estimatedMinutes: 3,
    category: "Знакомство",
    difficulty: "Начальный",
    steps: [
      step("tour-screen", "Сенсорный экран", "Большинство параметров MPC открывается здесь.", ["screen"], "tap", { screen: { x: 0.5, y: 0.5, label: "7″ touchscreen" } }),
      step("tour-main", "Главный экран", "Нажмите MAIN — это домашняя точка рабочего процесса.", ["main"]),
      step("tour-menu", "Все режимы", "MENU открывает полный список режимов MPC.", ["menu"]),
      step("tour-browse", "Браузер", "BROWSE открывает библиотеку звуков и файлов.", ["browse"]),
      step("tour-qlinks", "Q-Link", "Поверните верхний Q-Link. Его назначение следует за экраном.", ["q-link-1"], "turn", { direction: "clockwise" }),
      step("tour-dial", "Data Dial", "Поверните большой энкодер для выбора и изменения значений.", ["data-dial"], "turn", { direction: "clockwise" }),
      step("tour-pads", "Пэды", "Нажмите PAD 1. Сила удара влияет на громкость.", ["pad-1"]),
      step("tour-transport", "Транспорт", "PLAY запускает текущую позицию, STOP останавливает.", ["play"]),
      step("tour-stop", "Остановка", "Нажмите STOP — теперь вы знаете главный путь домой.", ["stop"]),
    ],
  },
  {
    schemaVersion: 1,
    id: "first-beat",
    title: "Первый ритм",
    summary: "Запишите несколько ударов в уже загруженную drum-программу.",
    estimatedMinutes: 4,
    category: "Ритм",
    difficulty: "Начальный",
    steps: [
      step("beat-main", "Вернитесь в Main", "Откройте главный экран проекта.", ["main"]),
      step("beat-record", "Включите запись", "Нажмите REC. Кнопка записи должна загореться.", ["rec"]),
      step("beat-start", "Запустите с начала", "Нажмите PLAY START и дождитесь отсчёта.", ["play-start"]),
      step("beat-kick-1", "Первый удар", "Ударьте PAD 1 на первую долю.", ["pad-1"], "press", { duration: 1200 }),
      step("beat-snare-1", "Ответ", "Ударьте PAD 2 на следующую сильную долю.", ["pad-2"], "press", { duration: 1200 }),
      step("beat-kick-2", "Повтор", "Снова ударьте PAD 1.", ["pad-1"], "press", { duration: 1200 }),
      step("beat-snare-2", "Закройте такт", "Снова ударьте PAD 2.", ["pad-2"], "press", { duration: 1200 }),
      step("beat-stop", "Остановите запись", "Нажмите STOP и прослушайте цикл кнопкой PLAY START.", ["stop"]),
    ],
  },
  {
    schemaVersion: 1,
    id: "browse-sound",
    title: "Найти звук",
    summary: "Откройте Browser, выберите файл и вернитесь в Main.",
    estimatedMinutes: 3,
    category: "Знакомство",
    difficulty: "Начальный",
    steps: [
      step("browse-open", "Откройте Browser", "Нажмите BROWSE.", ["browse"]),
      step("browse-places", "Выберите источник", "Коснитесь колонки Places слева на экране.", ["screen"], "tap", { screen: { x: 0.14, y: 0.34, label: "Places" } }),
      step("browse-turn", "Листайте", "Поверните Data Dial для перемещения по списку.", ["data-dial"], "turn", { direction: "clockwise" }),
      step("browse-load", "Загрузите", "Коснитесь Load в правом нижнем углу экрана.", ["screen"], "tap", { screen: { x: 0.86, y: 0.86, label: "Load" }, note: "Положение экранной кнопки может немного отличаться в MPC 3." }),
      step("browse-main", "Вернитесь", "Нажмите MAIN.", ["main"]),
    ],
  },
  {
    schemaVersion: 1,
    id: "shift-functions",
    title: "Сочетания с Shift",
    summary: "Освойте подписи в тёмных плашках: Save, Grid, Redo и банки E–H.",
    estimatedMinutes: 3,
    category: "Знакомство",
    difficulty: "Начальный",
    steps: [
      step("shift-save", "Сохранить", "Удерживайте SHIFT и нажмите BROWSE — это команда SAVE.", ["shift", "browse"], "hold"),
      step("shift-grid", "Открыть Grid", "Удерживайте SHIFT и нажмите MAIN.", ["shift", "main"], "hold"),
      step("shift-redo", "Повторить отменённое", "Удерживайте SHIFT и нажмите UNDO — это REDO.", ["shift", "undo"], "hold"),
      step("shift-bank-e", "Выбрать Bank E", "Удерживайте SHIFT и нажмите кнопку A/E.", ["shift", "bank-a-e"], "hold"),
    ],
  },
  {
    schemaVersion: 1,
    id: "step-sequencer-hats",
    title: "Хэты в Step Sequencer",
    summary: "Соберите ровную партию хай-хэта и добавьте живой акцент.",
    estimatedMinutes: 6,
    category: "Ритм",
    difficulty: "Начальный",
    steps: [
      step("seq-main", "Откройте проект", "Нажмите MAIN и выберите drum track с загруженным набором.", ["main"]),
      step("seq-open", "Откройте Step Sequencer", "Нажмите STEP SEQ.", ["step-seq"]),
      step("seq-pad", "Выберите хай-хэт", "Нажмите пэд с закрытым хай-хэтом. В типовом наборе попробуйте PAD 9.", ["pad-9"], "press", { note: "Если в вашем наборе хай-хэт назначен иначе, используйте соответствующий пэд." }),
      step("seq-grid", "Выберите сетку", "Нажмите TC и установите на экране 1/16.", ["tc"]),
      step("seq-notes", "Поставьте шаги", "На экране Step Sequencer включите ноты через один шаг, чтобы получить восьмые.", ["screen"], "tap", { note: "Расположение сетки различается в MPC 2 и MPC 3." }),
      step("seq-play", "Прослушайте", "Нажмите PLAY START и послушайте рисунок в цикле.", ["play-start"]),
      step("seq-velocity", "Добавьте динамику", "Выберите каждый второй шаг и немного уменьшите Velocity большим Data Dial.", ["data-dial"], "turn", { direction: "counterclockwise" }),
      step("seq-stop", "Зафиксируйте результат", "Нажмите STOP, затем сохраните проект сочетанием SHIFT + BROWSE.", ["stop"]),
      step("seq-save", "Сохраните", "Удерживайте SHIFT и нажмите BROWSE.", ["shift", "browse"], "hold"),
    ],
  },
  {
    schemaVersion: 1,
    id: "sixteen-levels-dynamics",
    title: "16 Levels: динамика",
    summary: "Разложите один звук по уровням громкости и сыграйте естественную партию.",
    estimatedMinutes: 5,
    category: "Исполнение",
    difficulty: "Начальный",
    steps: [
      step("levels-main", "Откройте Main", "Нажмите MAIN и выберите drum track.", ["main"]),
      step("levels-source", "Выберите звук", "Нажмите пэд нужного звука — например PAD 1 с бочкой.", ["pad-1"]),
      step("levels-open", "Включите 16 Levels", "Нажмите 16 LEVELS.", ["16-levels"]),
      step("levels-mode", "Выберите Velocity", "На экране выберите тип Velocity и подтвердите исходный пэд.", ["screen"], "tap", { note: "Названия и расположение параметров могут отличаться между MPC 2 и MPC 3." }),
      step("levels-soft", "Тихий удар", "Нажмите PAD 1: нижние пэды дают более тихие уровни.", ["pad-1"]),
      step("levels-mid", "Средний удар", "Нажмите PAD 8 и сравните громкость.", ["pad-8"]),
      step("levels-loud", "Сильный удар", "Нажмите PAD 16 — это верхняя часть диапазона.", ["pad-16"]),
      step("levels-record", "Запишите динамику", "Нажмите OVER DUB, затем PLAY START и сыграйте партию разными пэдами.", ["over-dub", "play-start"], "press"),
      step("levels-stop", "Остановите", "Нажмите STOP.", ["stop"]),
    ],
  },
  {
    schemaVersion: 1,
    id: "sample-chop-basics",
    title: "Нарезать сэмпл",
    summary: "Загрузите фрагмент, сделайте chops и превратите их в новую программу.",
    estimatedMinutes: 8,
    category: "Сэмплинг",
    difficulty: "Средний",
    steps: [
      step("chop-browse", "Найдите сэмпл", "Нажмите BROWSE и выберите короткий аудиофайл, на который у вас есть права.", ["browse"]),
      step("chop-load", "Загрузите", "На экране нажмите Load, чтобы добавить файл в Sample Pool.", ["screen"], "tap", { note: "Положение Load зависит от версии MPC." }),
      step("chop-edit", "Откройте редактор", "Нажмите SAMPLE EDIT и выберите загруженный файл.", ["sample-edit"]),
      step("chop-mode", "Перейдите в Chop", "На экране выберите режим Chop и метод Threshold.", ["screen"], "tap"),
      step("chop-threshold", "Найдите атаки", "Поверните Data Dial, пока маркеры не попадут на заметные атаки.", ["data-dial"], "turn", { direction: "clockwise" }),
      step("chop-audition", "Проверьте slices", "Прослушайте первые четыре фрагмента на PAD 1–4.", ["pad-1", "pad-2", "pad-3", "pad-4"]),
      step("chop-convert", "Откройте Convert", "Удерживайте SHIFT и выберите Convert на экране.", ["shift", "screen"], "hold", { note: "Экранная команда может находиться в другом месте в MPC 3." }),
      step("chop-program", "Создайте программу", "Выберите New Drum Program Using Slices и подтвердите Do It.", ["screen"], "tap"),
      step("chop-main", "Сыграйте нарезку", "Нажмите MAIN, выберите созданный трек и сыграйте PAD 1–4 в новом порядке.", ["main"]),
      step("chop-save", "Сохраните проект", "Удерживайте SHIFT и нажмите BROWSE, чтобы сохранить проект вместе с сэмплами.", ["shift", "browse"], "hold"),
    ],
  },
  {
    schemaVersion: 1,
    id: "mute-performance",
    title: "Живой аранжмент через Mute",
    summary: "Соберите вступление и дроп, включая дорожки прямо во время воспроизведения.",
    estimatedMinutes: 6,
    category: "Исполнение",
    difficulty: "Средний",
    steps: [
      step("mute-main", "Подготовьте секвенцию", "Нажмите MAIN и выберите секвенцию, где есть хотя бы два заполненных трека.", ["main"]),
      step("mute-open", "Откройте Track Mute", "Нажмите TRACK MUTE.", ["track-mute"]),
      step("mute-start", "Запустите с начала", "Нажмите PLAY START.", ["play-start"]),
      step("mute-drums", "Уберите один трек", "Нажмите пэд трека, который хотите приглушить. Начните с PAD 1.", ["pad-1"], "press", { note: "Соответствие пэдов трекам показано на экране Track Mute." }),
      step("mute-second", "Оставьте пространство", "Нажмите PAD 2, чтобы убрать ещё один трек и получить вступление.", ["pad-2"]),
      step("mute-drop", "Верните ритм", "На границе такта снова нажмите PAD 1.", ["pad-1"]),
      step("mute-full", "Соберите дроп", "Верните второй трек кнопкой PAD 2.", ["pad-2"]),
      step("mute-stop", "Остановите выступление", "Нажмите STOP.", ["stop"]),
      step("mute-save", "Сохраните", "Удерживайте SHIFT и нажмите BROWSE.", ["shift", "browse"], "hold", { note: "Чтобы записывать изменения mute как события, настройте запись Track Mute в соответствии с вашей версией MPC." }),
    ],
  },
];

function step(
  id: string,
  title: string,
  instruction: string,
  controls: string[],
  action: Action = "press",
  options: Partial<TutorialStep> = {},
): TutorialStep {
  return {
    id,
    title,
    instruction,
    controls,
    action,
    duration: 2400,
    ...options,
  };
}

const customExample = {
  schemaVersion: 1,
  id: "agent-example",
  title: "Сценарий от агента",
  summary: "Короткая последовательность физических действий.",
  steps: [
    {
      title: "Открыть Browser",
      instruction: "Нажмите BROWSE.",
      control: "browse",
      action: "press",
      duration: 2200,
    },
    {
      title: "Выбрать файл",
      instruction: "Поверните большой энкодер вправо.",
      control: "data-dial",
      action: "turn",
      direction: "clockwise",
      duration: 2600,
    },
    {
      title: "Сохранить",
      instruction: "Псевдоним save автоматически подсветит SHIFT + BROWSE.",
      control: "save",
      action: "hold",
      duration: 3000,
    },
  ],
};

const agentPrompt = `Создай tutorial для MPC One Tutor в YAML.
Формат: schemaVersion: 1, id, title, summary, steps[].
Каждый step: title, instruction, control (строка) или controls (массив), action (press|hold|turn|tap), duration в мс.
Для касания экрана: control: screen и screen: { x: 0..1, y: 0..1, label: текст }.
Основные control ID: main, menu, browse, track-mix, track-mute, next-seq, tap-tempo, undo, shift, step-seq, tc, sampler, sample-edit, program-edit, rec, over-dub, stop, play, play-start, data-dial, dial-minus, dial-plus, q-link, q-link-1..4, bank-a..h, pad-1..16, full-level, 16-levels, copy, erase, note-repeat, screen.
Псевдонимы автоматически раскрывают сочетания: save, grid, redo, delete, notes, latch, pad-mix, pad-mute, prefs, global, automation, looper, q-link-edit, midi-control, half-level, bank-e..h.
Верни только YAML без markdown-ограждения.`;

const defaultLiveStep: TutorialStep = {
  id: "live-ready",
  title: "Что хотите сделать?",
  instruction: "Начните разговор и назовите задачу. Тренер будет давать по одному действию и подсвечивать нужные элементы.",
  controls: [],
  action: "press",
  duration: 0,
};

const liveStatusCopy: Record<LiveStatus, { label: string; hint: string }> = {
  idle: { label: "Не подключён", hint: "Микрофон включится только после вашего нажатия." },
  connecting: { label: "Подключаюсь", hint: "Запрашиваю микрофон и защищённую LIVE-сессию." },
  listening: { label: "Слушаю", hint: "Скажите, что хотите сделать, или ответьте «готово»." },
  speaking: { label: "Отвечаю", hint: "Следующее действие появится на панели одновременно с голосом." },
  error: { label: "Не удалось подключиться", hint: "Проверьте настройку LIVE и попробуйте снова." },
};

function expandControl(value: string): string[] {
  const normalized = value.trim().toLowerCase().replaceAll("_", "-").replace(/^pad(\d+)$/, "pad-$1");
  return aliases[normalized] ?? [normalized];
}

function normalizeTutorial(value: unknown): Tutorial {
  if (!value || typeof value !== "object") {
    throw new Error("Сценарий должен быть объектом JSON или YAML.");
  }

  const raw = value as Record<string, unknown>;
  if (!Array.isArray(raw.steps) || raw.steps.length === 0) {
    throw new Error("Добавьте хотя бы один элемент в steps.");
  }

  const steps = raw.steps.map((item, index): TutorialStep => {
    if (!item || typeof item !== "object") {
      throw new Error(`Шаг ${index + 1} должен быть объектом.`);
    }
    const rawStep = item as Record<string, unknown>;
    const source = rawStep.controls ?? rawStep.targets ?? rawStep.control ?? rawStep.target;
    const sourceControls = Array.isArray(source) ? source : source ? [source] : rawStep.screen ? ["screen"] : [];
    const expanded = sourceControls.flatMap((control) => expandControl(String(control)));
    const uniqueControls = [...new Set(expanded)];
    const unknown = uniqueControls.filter((control) => !controlById.has(control));
    if (unknown.length) {
      throw new Error(`Шаг ${index + 1}: неизвестные control ID: ${unknown.join(", ")}.`);
    }
    if (!uniqueControls.length) {
      throw new Error(`Шаг ${index + 1}: укажите control или controls.`);
    }

    const rawAction = String(rawStep.action ?? (rawStep.screen ? "tap" : "press")) as Action;
    if (!(["press", "hold", "turn", "tap"] as string[]).includes(rawAction)) {
      throw new Error(`Шаг ${index + 1}: action должен быть press, hold, turn или tap.`);
    }

    let screen: ScreenPoint | undefined;
    if (rawStep.screen && typeof rawStep.screen === "object") {
      const rawScreen = rawStep.screen as Record<string, unknown>;
      const x = Number(rawScreen.x);
      const y = Number(rawScreen.y);
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) {
        throw new Error(`Шаг ${index + 1}: screen.x и screen.y должны быть от 0 до 1.`);
      }
      screen = { x, y, label: rawScreen.label ? String(rawScreen.label) : undefined };
    }

    return {
      id: String(rawStep.id ?? `step-${index + 1}`),
      title: String(rawStep.title ?? `Шаг ${index + 1}`),
      instruction: String(rawStep.instruction ?? rawStep.text ?? "Выполните действие на MPC."),
      controls: uniqueControls,
      action: rawAction,
      direction:
        rawStep.direction === "counterclockwise" ? "counterclockwise" : rawStep.direction === "clockwise" ? "clockwise" : undefined,
      screen,
      duration: Math.max(600, Number(rawStep.duration ?? 2400)),
      note: rawStep.note ? String(rawStep.note) : undefined,
    };
  });

  return {
    schemaVersion: 1,
    id: String(raw.id ?? "custom-tutorial"),
    title: String(raw.title ?? "Мой сценарий"),
    summary: String(raw.summary ?? "Сценарий, загруженный из JSON/YAML."),
    estimatedMinutes: raw.estimatedMinutes ? Number(raw.estimatedMinutes) : undefined,
    steps,
  };
}

const importedTutorials: Tutorial[] = [
  {
    ...normalizeTutorial(parseYaml(lofiLessonSource)),
    title: "Lo-fi hip-hop",
    summary: "Медленный грув, chops, бас, фильтр и пыльная текстура — от пустого проекта.",
    estimatedMinutes: 25,
    category: "Жанр",
    difficulty: "Средний",
  },
  {
    ...normalizeTutorial(parseYaml(acousticLooperSource)),
    title: "Акустический Looper",
    summary: "Безопасно подключите инструмент, запишите петлю, overdub и перенесите результат на пэд.",
    estimatedMinutes: 12,
    category: "Запись",
    difficulty: "Средний",
  },
];

const tutorialCatalog = [...builtInTutorials, ...importedTutorials];
const lessonCategories = ["Все", ...new Set(tutorialCatalog.map((tutorial) => tutorial.category ?? "Другое"))];

function parseTutorial(source: string, format: EditorFormat): Tutorial {
  const parsed = format === "json" ? JSON.parse(source) : parseYaml(source);
  return normalizeTutorial(parsed);
}

function tutorialToEditable(tutorial: Tutorial) {
  return {
    schemaVersion: tutorial.schemaVersion,
    id: tutorial.id,
    title: tutorial.title,
    summary: tutorial.summary,
    steps: tutorial.steps.map(({ id, title, instruction, controls: stepControls, action, direction, screen, duration, note }) => ({
      id,
      title,
      instruction,
      controls: stepControls,
      action,
      ...(direction ? { direction } : {}),
      ...(screen ? { screen } : {}),
      duration,
      ...(note ? { note } : {}),
    })),
  };
}

declare global {
  interface Window {
    MPCTutor?: {
      load: (tutorial: unknown) => Tutorial;
      next: () => void;
      previous: () => void;
      play: () => void;
      pause: () => void;
      controls: () => string[];
      liveCue: (cue: unknown) => TutorialStep;
      openLive: () => void;
      version: string;
    };
  }
}

export function MpcTutor() {
  const [appScreen, setAppScreen] = useState<AppScreen>("library");
  const [tutorial, setTutorial] = useState<Tutorial>(tutorialCatalog[0]);
  const [category, setCategory] = useState("Все");
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("diagram");
  const [editorOpen, setEditorOpen] = useState(false);
  const [format, setFormat] = useState<EditorFormat>("yaml");
  const [editorSource, setEditorSource] = useState(() => stringifyYaml(customExample));
  const [editorError, setEditorError] = useState("");
  const [toast, setToast] = useState("");
  const [pressedTargets, setPressedTargets] = useState<string[]>([]);
  const [fitMode, setFitMode] = useState<"fit" | "large">("fit");
  const [liveCue, setLiveCue] = useState<TutorialStep | null>(null);
  const [liveStatus, setLiveStatus] = useState<LiveStatus>("idle");
  const [liveError, setLiveError] = useState("");
  const [liveTranscript, setLiveTranscript] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const livePeer = useRef<RTCPeerConnection | null>(null);
  const liveChannel = useRef<RTCDataChannel | null>(null);
  const liveStream = useRef<MediaStream | null>(null);
  const liveAudio = useRef<HTMLAudioElement | null>(null);
  const liveAbort = useRef<AbortController | null>(null);

  const currentStep = tutorial.steps[stepIndex];
  const displayStep = appScreen === "live" ? liveCue ?? defaultLiveStep : currentStep;
  const activeControls = useMemo(() => new Set(displayStep.controls), [displayStep.controls]);
  const progress = ((stepIndex + 1) / tutorial.steps.length) * 100;
  const visibleTutorials = useMemo(
    () => category === "Все" ? tutorialCatalog : tutorialCatalog.filter((item) => item.category === category),
    [category],
  );

  const flashToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2200);
  }, []);

  const showLiveCue = useCallback((value: unknown) => {
    const normalized = normalizeLiveCue(value) as TutorialStep;
    setLiveCue(normalized);
    setPressedTargets([]);
    setAppScreen("live");
    return normalized;
  }, []);

  const releaseLiveResources = useCallback(() => {
    liveAbort.current?.abort();
    liveAbort.current = null;
    liveChannel.current?.close();
    liveChannel.current = null;
    livePeer.current?.close();
    livePeer.current = null;
    liveStream.current?.getTracks().forEach((track) => track.stop());
    liveStream.current = null;
    if (liveAudio.current) {
      liveAudio.current.pause();
      liveAudio.current.srcObject = null;
    }
    liveAudio.current = null;
  }, []);

  const stopLive = useCallback(() => {
    releaseLiveResources();
    setLiveStatus("idle");
    setLiveError("");
    setLiveTranscript("");
  }, [releaseLiveResources]);

  const sendLiveEvent = useCallback((event: Record<string, unknown>) => {
    if (liveChannel.current?.readyState === "open") {
      liveChannel.current.send(JSON.stringify(event));
    }
  }, []);

  const handleRealtimeEvent = useCallback((event: Record<string, unknown>) => {
    if (event.type === "input_audio_buffer.speech_started") setLiveStatus("listening");
    if (event.type === "response.created" || event.type === "output_audio_buffer.started" || event.type === "response.output_audio.delta") {
      setLiveStatus("speaking");
    }
    if (event.type === "output_audio_buffer.stopped" || event.type === "response.output_audio.done" || event.type === "response.done") {
      setLiveStatus("listening");
    }
    if (event.type === "response.output_audio_transcript.delta" && typeof event.delta === "string") {
      setLiveTranscript((value) => `${value}${event.delta}`.slice(-420));
    }
    if (event.type === "response.created") setLiveTranscript("");
    if (event.type === "error") {
      setLiveError("Realtime-сессия сообщила об ошибке. Попробуйте переподключиться.");
      setLiveStatus("error");
    }

    const result = readLiveToolCall(event) as RealtimeToolResult | null;
    if (!result) return;
    showLiveCue(result.cue);
    sendLiveEvent({
      type: "conversation.item.create",
      item: {
        type: "function_call_output",
        call_id: result.callId,
        output: JSON.stringify({ displayed: true, controls: result.cue.controls }),
      },
    });
    sendLiveEvent({ type: "response.create" });
  }, [sendLiveEvent, showLiveCue]);

  const startLive = useCallback(async () => {
    releaseLiveResources();
    setLiveStatus("connecting");
    setLiveError("");
    setLiveTranscript("");
    const abortController = new AbortController();
    liveAbort.current = abortController;

    try {
      const secretResponse = await fetch("/api/realtime/session", {
        method: "POST",
        signal: abortController.signal,
      });
      const secret = await secretResponse.json() as { value?: string; error?: string };
      if (!secretResponse.ok || !secret.value) {
        throw new Error(secret.error ?? "Не удалось создать LIVE-сессию.");
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Микрофон доступен только в современном браузере через HTTPS.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (abortController.signal.aborted) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      liveStream.current = stream;

      const peer = new RTCPeerConnection();
      livePeer.current = peer;
      stream.getTracks().forEach((track) => peer.addTrack(track, stream));

      const audio = new Audio();
      audio.autoplay = true;
      liveAudio.current = audio;
      peer.ontrack = (rtcEvent) => {
        audio.srcObject = rtcEvent.streams[0];
        void audio.play().catch(() => undefined);
      };
      peer.onconnectionstatechange = () => {
        if (peer.connectionState === "failed" || peer.connectionState === "disconnected") {
          setLiveStatus("error");
          setLiveError("Голосовое соединение прервалось. Нажмите «Повторить подключение».");
        }
      };

      const channel = peer.createDataChannel("oai-events");
      liveChannel.current = channel;
      channel.onopen = () => setLiveStatus("listening");
      channel.onmessage = (message) => {
        try {
          handleRealtimeEvent(JSON.parse(message.data) as Record<string, unknown>);
        } catch (error) {
          setLiveError(error instanceof Error ? error.message : "Не удалось обработать подсказку тренера.");
          setLiveStatus("error");
        }
      };

      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      const answerResponse = await fetch("https://api.openai.com/v1/realtime/calls", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secret.value}`,
          "Content-Type": "application/sdp",
        },
        body: offer.sdp,
        signal: abortController.signal,
      });
      if (!answerResponse.ok) throw new Error("OpenAI Realtime не принял WebRTC-соединение.");
      await peer.setRemoteDescription({ type: "answer", sdp: await answerResponse.text() });
    } catch (error) {
      if (abortController.signal.aborted) return;
      releaseLiveResources();
      setLiveError(error instanceof Error ? error.message : "Не удалось начать разговор.");
      setLiveStatus("error");
    }
  }, [handleRealtimeEvent, releaseLiveResources]);

  const next = useCallback(() => {
    setStepIndex((index) => {
      if (index >= tutorial.steps.length - 1) {
        setIsPlaying(false);
        return index;
      }
      return index + 1;
    });
    setPressedTargets([]);
  }, [tutorial.steps.length]);

  const previous = useCallback(() => {
    setStepIndex((index) => Math.max(0, index - 1));
    setPressedTargets([]);
  }, []);

  const loadTutorial = useCallback((value: unknown) => {
    const normalized = normalizeTutorial(value);
    setTutorial(normalized);
    setStepIndex(0);
    setPressedTargets([]);
    setIsPlaying(false);
    setAppScreen("lesson");
    return normalized;
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setTimeout(next, currentStep.duration);
    return () => clearTimeout(timer);
  }, [currentStep.duration, isPlaying, next, stepIndex]);

  useEffect(() => {
    window.MPCTutor = {
      load: loadTutorial,
      next,
      previous,
      play: () => setIsPlaying(true),
      pause: () => setIsPlaying(false),
      controls: () => controls.map((control) => control.id),
      liveCue: showLiveCue,
      openLive: () => {
        setIsPlaying(false);
        setPressedTargets([]);
        setAppScreen("live");
      },
      version: "1.1.0",
    };

    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "mpc-tutor:load") return;
      try {
        loadTutorial(event.data.tutorial ?? event.data.sequence);
      } catch (error) {
        flashToast(error instanceof Error ? error.message : "Не удалось загрузить сценарий.");
      }
    };
    window.addEventListener("message", onMessage);

    const encoded = new URLSearchParams(window.location.search).get("sequence");
    if (encoded) {
      queueMicrotask(() => {
        try {
          loadTutorial(JSON.parse(encoded));
        } catch {
          flashToast("Параметр sequence содержит некорректный JSON.");
        }
      });
    }

    return () => {
      window.removeEventListener("message", onMessage);
      delete window.MPCTutor;
    };
  }, [flashToast, loadTutorial, next, previous, showLiveCue]);

  useEffect(() => () => releaseLiveResources(), [releaseLiveResources]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.matches("textarea, input, select")) return;
      if (appScreen !== "lesson") return;
      if (event.key === "ArrowRight") next();
      if (event.key === "ArrowLeft") previous();
      if (event.key === " ") {
        event.preventDefault();
        setIsPlaying((value) => !value);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [appScreen, next, previous]);

  const choosePreset = (preset: Tutorial) => {
    setTutorial(preset);
    setStepIndex(0);
    setPressedTargets([]);
    setIsPlaying(false);
    setAppScreen("lesson");
  };

  const showLibrary = () => {
    stopLive();
    setIsPlaying(false);
    setPressedTargets([]);
    setAppScreen("library");
  };

  const openLiveMode = () => {
    setIsPlaying(false);
    setPressedTargets([]);
    setLiveError("");
    setAppScreen("live");
  };

  const handleControlPress = (controlId: string) => {
    if (!activeControls.has(controlId)) {
      if (displayStep.controls.length) {
        flashToast(`Сейчас найдите: ${displayStep.controls.map((id) => controlById.get(id)?.label ?? id).join(" + ")}`);
      }
      return;
    }
    const updated = [...new Set([...pressedTargets, controlId])];
    setPressedTargets(updated);
    if (displayStep.controls.every((id) => updated.includes(id))) {
      if (appScreen === "live") {
        flashToast("Верно — скажите «готово» тренеру");
        return;
      }
      flashToast(stepIndex === tutorial.steps.length - 1 ? "Урок пройден" : "Верно — следующий шаг");
      setTimeout(next, 420);
    }
  };

  const openEditorForCurrent = () => {
    const editable = tutorialToEditable(tutorial);
    setEditorSource(format === "yaml" ? stringifyYaml(editable) : JSON.stringify(editable, null, 2));
    setEditorError("");
    setEditorOpen(true);
  };

  const changeFormat = (newFormat: EditorFormat) => {
    try {
      const parsed = format === "json" ? JSON.parse(editorSource) : parseYaml(editorSource);
      setEditorSource(newFormat === "json" ? JSON.stringify(parsed, null, 2) : stringifyYaml(parsed));
      setEditorError("");
    } catch {
      setEditorError("Сначала исправьте синтаксис, затем смените формат.");
    }
    setFormat(newFormat);
  };

  const applyEditor = () => {
    try {
      const nextTutorial = parseTutorial(editorSource, format);
      loadTutorial(nextTutorial);
      localStorage.setItem("mpc-one-tutor:last-custom", JSON.stringify(nextTutorial));
      setEditorError("");
      setEditorOpen(false);
      flashToast(`Загружено шагов: ${nextTutorial.steps.length}`);
    } catch (error) {
      setEditorError(error instanceof Error ? error.message : "Не удалось прочитать сценарий.");
    }
  };

  const loadExample = () => {
    setEditorSource(format === "yaml" ? stringifyYaml(customExample) : JSON.stringify(customExample, null, 2));
    setEditorError("");
  };

  const copyAgentPrompt = async () => {
    await navigator.clipboard.writeText(agentPrompt);
    flashToast("Промпт для агента скопирован");
  };

  const screenPoint = displayStep.screen;

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="app-nav-start">
          {appScreen !== "library" && (
            <button className="back-button" type="button" onClick={showLibrary} aria-label="Все уроки">
              <span aria-hidden="true">←</span> Все уроки
            </button>
          )}
          <a className="brand" href="#" onClick={(event) => { event.preventDefault(); showLibrary(); }} aria-label="MPC One Tutor">
          <span className="brand-mark" aria-hidden="true">M</span>
            <strong>MPC One Tutor</strong>
          </a>
        </div>
        <div className="top-actions">
          <button
            className={`live-button ${appScreen === "live" ? "selected" : ""}`}
            type="button"
            onClick={openLiveMode}
            aria-label="Открыть LIVE-тренера"
            aria-current={appScreen === "live" ? "page" : undefined}
          >
            <span aria-hidden="true" /> LIVE
          </button>
          {appScreen !== "live" && <button className="primary-button compact" type="button" onClick={openEditorForCurrent}>JSON / YAML</button>}
        </div>
      </header>

      {appScreen === "library" ? (
        <section className="lesson-library" data-testid="lesson-library" aria-labelledby="library-title">
          <div className="library-heading">
            <div>
              <p className="kicker">{tutorialCatalog.length} уроков</p>
              <h1 id="library-title">Выберите урок</h1>
            </div>
            <p>Продолжайте с основ или выберите конкретный приём.</p>
          </div>

          <div className="category-tabs" aria-label="Категории уроков">
            {lessonCategories.map((item) => (
              <button
                className={category === item ? "selected" : ""}
                key={item}
                type="button"
                onClick={() => setCategory(item)}
                aria-pressed={category === item}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="lesson-grid">
            {visibleTutorials.map((preset, index) => (
              <button
                className="lesson-card"
                data-testid={`lesson-card-${preset.id}`}
                key={preset.id}
                type="button"
                onClick={() => choosePreset(preset)}
                aria-label={preset.title}
              >
                <span className="lesson-card-topline">
                  <span>{preset.category}</span>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                </span>
                <strong>{preset.title}</strong>
                <span className="lesson-summary">{preset.summary}</span>
                <span className="lesson-meta">
                  <span>{preset.difficulty ?? "Начальный"}</span>
                  <span>{preset.estimatedMinutes ?? 5} мин</span>
                  <span>{preset.steps.length} шагов</span>
                </span>
                <span className="lesson-open" aria-hidden="true">Начать <b>→</b></span>
              </button>
            ))}
          </div>
        </section>
      ) : (
      <div className="workspace">
        <section className="stage-column" aria-label="Интерактивная панель MPC One+">
          <div className="stage-toolbar">
            <div className="segmented" aria-label="Вид панели">
              {([
                ["diagram", "Схема"],
                ["overlay", "Наложение"],
                ["photo", "Фото"],
              ] as [ViewMode, string][]).map(([mode, label]) => (
                <button
                  className={viewMode === mode ? "selected" : ""}
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  aria-pressed={viewMode === mode}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              className="zoom-button"
              type="button"
              onClick={() => setFitMode((mode) => (mode === "fit" ? "large" : "fit"))}
              aria-pressed={fitMode === "large"}
            >
              {fitMode === "fit" ? "Увеличить" : "По ширине"}
            </button>
          </div>

          <div className={`device-viewport ${fitMode === "large" ? "is-large" : ""}`}>
            <div className={`mpc-device view-${viewMode}`} data-testid="mpc-device">
              <div className="device-reference" aria-hidden="true" />
              <div className="device-branding" aria-hidden="true">
                <span>MPC ONE+</span>
                <span className="akai-wordmark">AKAI<small>PROFESSIONAL</small></span>
              </div>
              <div className="bank-caption" aria-hidden="true">BANK</div>
              <div className="qlink-leds" aria-hidden="true"><i /><i /><i /><i /></div>
              <div className="transport-bed" aria-hidden="true" />
              {controls.map((control) => {
                const isActive = activeControls.has(control.id);
                const isPressed = pressedTargets.includes(control.id);
                const style = {
                  "--x": `${control.x}%`,
                  "--y": `${control.y}%`,
                  "--w": `${control.w}%`,
                  "--h": `${control.h}%`,
                } as CSSProperties;
                return (
                  <button
                    className={`device-control shape-${control.shape} ${isActive ? "is-active" : ""} ${isPressed ? "is-pressed" : ""}`}
                    data-control-id={control.id}
                    data-testid={`control-${control.id}`}
                    key={control.id}
                    style={style}
                    type="button"
                    aria-label={`${control.label}${control.secondary ? ` / ${control.secondary}` : ""}`}
                    aria-current={isActive ? "step" : undefined}
                    onClick={() => handleControlPress(control.id)}
                  >
                    {control.shape === "screen" ? (
                      <span className="screen-ui" aria-hidden="true">
                        <span className="screen-topline"><b>MAIN</b><b>120.00</b><b>SEQ 01</b><b>1:1:0</b></span>
                        <span className="screen-grid"><i /><i /><i /><i /><i /><i /><i /><i /></span>
                        <span className="screen-footer"><b>Track</b><b>Program</b><b>Sequence</b><b>Settings</b></span>
                      </span>
                    ) : control.shape === "knob" || control.shape === "dial" ? (
                      <span className="knob-face" aria-hidden="true"><i /></span>
                    ) : (
                      <span className="key-face" aria-hidden="true" />
                    )}
                    <span className="control-label">{control.label}</span>
                    {control.secondary && <span className="control-secondary">{control.secondary}</span>}
                    {isActive && displayStep.action === "turn" && (
                      <span className={`turn-indicator ${displayStep.direction === "counterclockwise" ? "counter" : ""}`} aria-hidden="true">↻</span>
                    )}
                  </button>
                );
              })}
              {screenPoint && (
                <div
                  className="screen-pointer"
                  style={{
                    "--sx": `${3.7 + screenPoint.x * 61.8}%`,
                    "--sy": `${7.2 + screenPoint.y * 38.8}%`,
                  } as CSSProperties}
                  aria-label={`Точка на экране: ${screenPoint.label ?? "касание"}`}
                >
                  <i />
                  {screenPoint.label && <span>{screenPoint.label}</span>}
                </div>
              )}
            </div>
          </div>

        </section>

        {appScreen === "live" ? (
          <aside className="lesson-panel live-panel" aria-label="LIVE-тренер">
            <div className="lesson-heading live-heading">
              <div>
                <p className="kicker">Realtime voice</p>
                <h2>Живой тренер</h2>
              </div>
              <span className={`live-status-dot status-${liveStatus}`} aria-hidden="true" />
            </div>

            <div className={`live-status status-${liveStatus}`} role="status" aria-live="polite">
              <div className="live-wave" aria-hidden="true"><i /><i /><i /><i /><i /></div>
              <div>
                <strong>{liveStatusCopy[liveStatus].label}</strong>
                <span>{liveStatusCopy[liveStatus].hint}</span>
              </div>
            </div>

            <article className="instruction-card live-instruction" key={displayStep.id}>
              <p className="action-label">{displayStep.controls.length ? actionLabels[displayStep.action] : "Спросите голосом"}</p>
              <h3>{displayStep.title}</h3>
              <p>{displayStep.instruction}</p>
              {displayStep.controls.length > 0 && (
                <div className="target-chips">
                  {displayStep.controls.map((id) => (
                    <button type="button" key={id} onClick={() => handleControlPress(id)}>
                      <span aria-hidden="true" /> {controlById.get(id)?.label ?? id}
                    </button>
                  ))}
                </div>
              )}
              {displayStep.note && <p className="step-note">{displayStep.note}</p>}
            </article>

            {liveTranscript && <p className="live-transcript"><span>Тренер</span>{liveTranscript}</p>}
            {liveError && <p className="live-error" role="alert">{liveError}</p>}

            {liveStatus === "idle" || liveStatus === "error" ? (
              <button className="live-primary" type="button" onClick={startLive}>
                {liveStatus === "error" ? "Повторить подключение" : "Начать разговор"}
              </button>
            ) : (
              <button className="live-primary stop" type="button" onClick={stopLive}>
                Завершить разговор
              </button>
            )}
            <p className="live-privacy">Аудио идёт напрямую в realtime-сессию и не записывается приложением.</p>
          </aside>
        ) : (
          <aside className="lesson-panel" aria-label="Текущий урок">
            <div className="lesson-heading">
              <div>
                <p className="kicker">Сейчас</p>
                <h2>{tutorial.title}</h2>
              </div>
              <span className="step-count">{stepIndex + 1}/{tutorial.steps.length}</span>
            </div>
            <div className="progress-track" aria-label={`Прогресс ${Math.round(progress)}%`}><i style={{ width: `${progress}%` }} /></div>

            <article className="instruction-card" key={currentStep.id}>
              <p className="action-label">{actionLabels[currentStep.action]}</p>
              <h3>{currentStep.title}</h3>
              <p>{currentStep.instruction}</p>
              <div className="target-chips">
                {currentStep.controls.map((id) => (
                  <button type="button" key={id} onClick={() => handleControlPress(id)}>
                    <span aria-hidden="true" /> {controlById.get(id)?.label ?? id}
                  </button>
                ))}
              </div>
              {currentStep.note && <p className="step-note">{currentStep.note}</p>}
            </article>

            <div className="player-controls">
              <button type="button" onClick={previous} disabled={stepIndex === 0} aria-label="Предыдущий шаг">←</button>
              <button className="play-toggle" type="button" onClick={() => setIsPlaying((value) => !value)} aria-label={isPlaying ? "Пауза" : "Автопоказ"}>
                {isPlaying ? "Пауза" : "Авто"}
              </button>
              <button type="button" onClick={next} disabled={stepIndex === tutorial.steps.length - 1} aria-label="Следующий шаг">→</button>
            </div>
            <button className="done-button" type="button" onClick={next} disabled={stepIndex === tutorial.steps.length - 1}>Готово, следующий шаг</button>
            <p className="shortcut-hint">← → шаги · пробел — автопоказ</p>
          </aside>
        )}
      </div>
      )}

      {editorOpen && (
        <div className="editor-backdrop" role="presentation" onMouseDown={() => setEditorOpen(false)}>
          <section className="editor-drawer" role="dialog" aria-modal="true" aria-labelledby="editor-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="editor-header">
              <div>
                <p className="kicker">Сценарий агента</p>
                <h2 id="editor-title">JSON / YAML</h2>
              </div>
              <button className="close-button" type="button" onClick={() => setEditorOpen(false)} aria-label="Закрыть">×</button>
            </div>
            <p className="editor-copy">Вставьте последовательность. Псевдонимы вроде <code>save</code> сами превращаются в сочетания физических кнопок.</p>
            <div className="editor-tools">
              <div className="segmented dark" aria-label="Формат сценария">
                <button className={format === "yaml" ? "selected" : ""} type="button" onClick={() => changeFormat("yaml")}>YAML</button>
                <button className={format === "json" ? "selected" : ""} type="button" onClick={() => changeFormat("json")}>JSON</button>
              </div>
              <button className="text-button" type="button" onClick={loadExample}>Пример</button>
            </div>
            <textarea
              value={editorSource}
              onChange={(event) => setEditorSource(event.target.value)}
              onKeyDown={(event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
                if ((event.metaKey || event.ctrlKey) && event.key === "Enter") applyEditor();
              }}
              spellCheck={false}
              aria-label={`Сценарий в формате ${format.toUpperCase()}`}
            />
            {editorError && <p className="editor-error" role="alert">{editorError}</p>}
            <details>
              <summary>Ручки и программный API</summary>
              <p><code>window.MPCTutor.load(object)</code>, <code>.play()</code>, <code>.pause()</code>, <code>.next()</code>, <code>.previous()</code>, <code>.controls()</code>.</p>
              <p>Также поддержан <code>postMessage</code> с типом <code>mpc-tutor:load</code> и URL-параметр <code>?sequence=JSON</code>.</p>
            </details>
            <div className="editor-actions">
              <button className="ghost-button on-dark" type="button" onClick={copyAgentPrompt}>Скопировать промпт агенту</button>
              <button className="primary-button" type="button" onClick={applyEditor}>Запустить сценарий</button>
            </div>
          </section>
        </div>
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}
