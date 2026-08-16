import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parse } from "yaml";

const root = new URL("../", import.meta.url);

test("example tutorial is valid YAML with programmable steps", async () => {
  const source = await readFile(new URL("examples/first-beat.yaml", root), "utf8");
  const tutorial = parse(source);

  assert.equal(tutorial.schemaVersion, 1);
  assert.equal(tutorial.id, "first-beat-from-agent");
  assert.ok(Array.isArray(tutorial.steps));
  assert.ok(tutorial.steps.length >= 5);
  assert.ok(tutorial.steps.every((step) => step.control || step.controls));
  assert.ok(tutorial.steps.every((step) => ["press", "hold", "turn", "tap"].includes(step.action)));
});

test("the client exposes the agent API and all example handles", async () => {
  const [client, example] = await Promise.all([
    readFile(new URL("app/MpcTutor.tsx", root), "utf8"),
    readFile(new URL("examples/first-beat.yaml", root), "utf8"),
  ]);
  const tutorial = parse(example);

  assert.match(client, /window\.MPCTutor/);
  assert.match(client, /mpc-tutor:load/);
  assert.match(client, /URLSearchParams/);

  for (const step of tutorial.steps) {
    if (step.control === "save") {
      assert.match(client, /save: \["shift", "browse"\]/);
    } else {
      assert.match(client, new RegExp(`id: "${step.control}"`));
    }
  }
});
