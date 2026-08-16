import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";

const moduleUrl = new URL("../lib/liveProtocol.mjs", import.meta.url);

test("LIVE protocol module exists", () => {
  assert.equal(existsSync(moduleUrl), true, "lib/liveProtocol.mjs must define the shared LIVE protocol");
});

test("LIVE cues expand hardware aliases and reject unknown controls", async () => {
  const protocol = await import(moduleUrl.href);

  assert.equal(typeof protocol.normalizeLiveCue, "function");
  const cue = protocol.normalizeLiveCue({
    title: "Откройте Looper",
    instruction: "Удерживайте SHIFT и нажмите SAMPLER.",
    control: "looper",
    action: "hold",
  });

  assert.deepEqual(cue.controls, ["shift", "sampler"]);
  assert.equal(cue.action, "hold");
  assert.throws(
    () => protocol.normalizeLiveCue({ title: "Нет", instruction: "Нет", control: "magic" }),
    /неизвестные control ID/i,
  );
});

test("Realtime session is a Russian one-step MPC coach with a narrow display tool", async () => {
  const protocol = await import(moduleUrl.href);

  assert.equal(typeof protocol.buildRealtimeSession, "function");
  const session = protocol.buildRealtimeSession();
  const tool = session.tools.find((item) => item.name === "show_controls");

  assert.equal(session.model, "gpt-realtime-2.1");
  assert.equal(session.reasoning.effort, "low");
  assert.equal(session.audio.output.voice, "marin");
  assert.equal(session.tool_choice, "auto");
  assert.ok(tool);
  assert.equal(tool.type, "function");
  assert.ok(tool.parameters.properties.controls.items.enum.includes("looper"));
  assert.match(session.instructions, /русском/i);
  assert.match(session.instructions, /один шаг/i);
  assert.match(session.instructions, /готово/i);
});

test("Realtime function-call events become display cues", async () => {
  const protocol = await import(moduleUrl.href);
  assert.equal(typeof protocol.readLiveToolCall, "function");

  const result = protocol.readLiveToolCall({
    type: "response.output_item.done",
    item: {
      type: "function_call",
      name: "show_controls",
      call_id: "call_123",
      arguments: JSON.stringify({
        title: "Сохраните проект",
        instruction: "Удерживайте SHIFT и нажмите BROWSE.",
        controls: ["save"],
        action: "hold",
        direction: null,
        note: null,
      }),
    },
  });

  assert.equal(result.callId, "call_123");
  assert.deepEqual(result.cue.controls, ["shift", "browse"]);
  assert.equal(protocol.readLiveToolCall({ type: "response.done" }), null);
});
