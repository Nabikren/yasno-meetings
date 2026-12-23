import { test } from "node:test";
import assert from "node:assert/strict";
import { EXAMPLE, MAX_LENGTH, validate } from "../lib/meeting.ts";
import { summarize } from "../lib/summarize.ts";

const post = text => new Request("http://localhost/api/summarize", {
  method: "POST", body: JSON.stringify({ text }), headers: { "Content-Type": "application/json" },
});

const answer = tasks => Response.json({
  choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ summary: "Релиз в пятницу.", tasks }) } }],
});

test("валидация до обращения к модели", async () => {
  for (const text of ["", " \n\t", "\u00a0", "a".repeat(MAX_LENGTH + 1)]) {
    assert.ok(validate(text));
    const response = await summarize(post(text), "test", () => assert.fail());
    assert.equal(response.status, 400);
  }
  assert.equal(validate("я".repeat(MAX_LENGTH)), "");
  assert.equal((await summarize(post(123))).status, 400);
  assert.equal((await summarize(post("x".repeat(200001)))).status, 413);
});

test("без ключа явно помечен только встроенный пример", async () => {
  const response = await summarize(post(EXAMPLE));
  const data = await response.json();
  assert.equal(data.demo, true);
  assert.deepEqual(data.tasks.map(t => t.deadline), [null, null]);
  assert.equal((await summarize(post("Другой разговор"))).status, 503);
});

test("с ключом пример проходит через модель, сроки из другой фразы отбрасываются", async () => {
  let payload;
  const response = await summarize(post(EXAMPLE), "test", async (url, options) => {
    assert.equal(url, "https://api.openai.com/v1/chat/completions");
    assert.equal(options.headers.Authorization, "Bearer test");
    payload = JSON.parse(options.body);
    return answer([
      { action: "Подготовить макет", owner: "Аня", deadline: "в пятницу", quote: "Аня подготовит макет" },
      { action: "Проверить форму", owner: "Иван", deadline: null, quote: "Борис проверит форму" },
    ]);
  });
  assert.equal(payload.store, false);
  assert.equal(payload.messages[1].content, EXAMPLE);
  assert.equal(payload.response_format.json_schema.strict, true);
  const result = await response.json();
  assert.deepEqual(result.tasks, [
    { action: "Подготовить макет", owner: "Аня", deadline: null },
    { action: "Проверить форму", owner: null, deadline: null },
  ]);
});

test("сохраняется срок без исполнителя", async () => {
  const quote = "Проверить форму до среды";
  const response = await summarize(post(quote), "test", async () =>
    answer([{ action: "Проверить форму", owner: null, deadline: "до среды", quote }]));
  assert.deepEqual((await response.json()).tasks[0], { action: "Проверить форму", owner: null, deadline: "до среды" });
});

test("допускается встреча без задач", async () => {
  const response = await summarize(post("Релиз в пятницу."), "test", async () => answer([]));
  assert.deepEqual((await response.json()).tasks, []);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("ошибка сети, ответ с нарушенной схемой и лимит не раскрывают детали провайдера", async () => {
  for (const [status, send] of [
    [502, async () => { throw new Error("sensitive"); }],
    [502, async () => answer([{ action: "Без обязательных полей" }])],
    [502, async () => new Response("sensitive", { status: 401 })],
    [429, async () => new Response("sensitive", { status: 429 })],
  ]) {
    const response = await summarize(post("Встреча"), "test", send);
    assert.equal(response.status, status);
    assert.doesNotMatch((await response.json()).error, /sensitive/);
  }
});
