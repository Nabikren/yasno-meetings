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
    const response = await summarize(post(text), { key: "test" }, () => assert.fail());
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
  const response = await summarize(post(EXAMPLE), { key: "test" }, async (url, options) => {
    assert.equal(url, "https://ai-gateway.vercel.sh/v1/chat/completions");
    assert.equal(options.headers.Authorization, "Bearer test");
    payload = JSON.parse(options.body);
    return answer([
      { action: "Подготовить макет", owner: "Аня", deadline: "в пятницу", quote: "Аня подготовит макет" },
      { action: "Проверить форму", owner: "Иван", deadline: null, quote: "Борис проверит форму" },
    ]);
  });
  assert.equal(payload.model, "openai/gpt-5.2");
  assert.equal(payload.messages[0].role, "system");
  assert.equal(payload.stream, false);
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
  const response = await summarize(post(quote), { key: "test" }, async () =>
    answer([{ action: "Проверить форму", owner: null, deadline: "до среды", quote }]));
  assert.deepEqual((await response.json()).tasks[0], { action: "Проверить форму", owner: null, deadline: "до среды" });
});

test("допускается встреча без задач", async () => {
  const response = await summarize(post("Релиз в пятницу."), { key: "test" }, async () => answer([]));
  assert.deepEqual((await response.json()).tasks, []);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("ошибка сети, ответ с нарушенной схемой и лимит не раскрывают детали провайдера", async () => {
  for (const [status, send] of [
    [502, async () => { throw new Error("sensitive"); }],
    [502, async () => answer([{ action: "Без обязательных полей" }])],
    [503, async () => new Response("sensitive", { status: 401 })],
    [503, async () => new Response("sensitive", { status: 403 })],
    [429, async () => new Response("sensitive", { status: 429 })],
  ]) {
    const response = await summarize(post("Встреча"), { key: "test" }, send);
    assert.equal(response.status, status);
    assert.doesNotMatch((await response.json()).error, /sensitive/);
  }
});

test("DeepSeek — модель задаётся только на сервере, клиент не может изменить её", async () => {
  const request = new Request("http://localhost/api/summarize", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Подвели итоги.", model: "unauthorized", key: "client" }),
  });
  const gateway = { key: "server", model: "deepseek/deepseek-v3.1" };
  const response = await summarize(request, gateway, async (url, options) => {
    assert.equal(options.headers.Authorization, "Bearer server");
    const payload = JSON.parse(options.body);
    assert.equal(payload.model, gateway.model);
    assert.equal(payload.response_format.type, "json_schema");
    return answer([]);
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).demo, undefined);
});

test("ошибка квоты не запускает резервный или демонстрационный ответ", async () => {
  let requests = 0;
  const response = await summarize(post(EXAMPLE), { key: "test" }, async () => {
    requests++;
    return new Response("sensitive", { status: 402 });
  });
  assert.equal(requests, 1);
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /Лимит обработки/);
});

test("неизвестная модель блокируется до обращения к API", async () => {
  const response = await summarize(post(EXAMPLE), { key: "test", model: "other" }, () => assert.fail());
  assert.equal(response.status, 503);
});
