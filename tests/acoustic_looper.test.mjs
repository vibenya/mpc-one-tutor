import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parse } from "yaml";

const root = new URL("../", import.meta.url);

const physicalControls = new Set([
  "screen",
  "main", "menu", "browse", "track-mix", "track-mute", "next-seq", "tap-tempo", "undo", "shift",
  "step-seq", "tc", "sampler", "sample-edit", "program-edit",
  "rec", "over-dub", "stop", "play", "play-start",
  "data-dial", "dial-minus", "dial-plus",
  "q-link", "q-link-1", "q-link-2", "q-link-3", "q-link-4",
  "bank-a-e", "bank-b-f", "bank-c-g", "bank-d-h",
  "full-level", "16-levels", "copy", "erase", "note-repeat",
  ...Array.from({ length: 16 }, (_, index) => `pad-${index + 1}`),
]);

const aliases = {
  looper: ["shift", "sampler"],
  save: ["shift", "browse"],
};

test("acoustic Looper tutorial is safe, programmable, and covers the complete workflow", async () => {
  const source = await readFile(new URL("examples/acoustic-instrument-looper.yaml", root), "utf8");
  const tutorial = parse(source);

  assert.equal(tutorial.schemaVersion, 1);
  assert.equal(tutorial.id, "acoustic-instrument-looper");
  assert.match(tutorial.title, /Looper/i);
  assert.ok(tutorial.steps.length >= 14 && tutorial.steps.length <= 24);

  const actions = new Set(["press", "hold", "turn", "tap"]);
  for (const step of tutorial.steps) {
    assert.ok(step.control || step.controls, `missing control in step: ${step.title}`);
    assert.ok(actions.has(step.action), `unsupported action in step: ${step.title}`);
    const requested = step.controls ?? [step.control];
    const expanded = requested.flatMap((control) => aliases[control] ?? [control]);
    assert.ok(expanded.every((control) => physicalControls.has(control)), `unsupported control in step: ${step.title}`);
    assert.equal(step.screen, undefined, `unstable screen coordinates in step: ${step.title}`);
  }

  const lessonText = [tutorial.summary, ...tutorial.steps.flatMap((step) => [step.title, step.instruction, step.note])]
    .filter(Boolean)
    .join(" ");

  for (const concept of [
    /предусилител|аудиоинтерфейс/i,
    /красн|клиппинг/i,
    /Input|вход/i,
    /Monitor/i,
    /темп|BPM/i,
    /отсч[её]т|Count-In/i,
    /Looper/i,
    /Bars|длин/i,
    /Threshold|порог/i,
    /перв.+сло|перв.+петл/i,
    /Overdub/i,
    /Stop|останов/i,
    /Play|прослуш/i,
    /Export|экспорт/i,
    /п[эе]д/i,
    /сохран/i,
  ]) {
    assert.match(lessonText, concept);
  }
});
