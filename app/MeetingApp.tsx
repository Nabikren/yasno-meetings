"use client";

import { useRef, useState } from "react";
import {
  AlignLeft, BookOpenText, Check, CircleAlert, CircleHelp, Copy, FileText,
  History, LoaderCircle, LockKeyhole, Paperclip, Plus, Sparkles, Trash2, X,
  CalendarDays, UserRound, ListChecks, SquarePen,
} from "lucide-react";
import { EXAMPLE, MAX_LENGTH, validate, type Meeting } from "../lib/meeting";

type Saved = { when: number; result: Meeting };
const historyKey = "yasno:history";
const noTasks = "На встрече задачи не обсуждали.";

function readHistory(): Saved[] {
  try {
    return JSON.parse(sessionStorage.getItem(historyKey) || "[]");
  } catch {
    return [];
  }
}

function Report({ result }: { result: Meeting }) {
  const [copied, setCopied] = useState("");
  async function copy() {
    const items = result.tasks.map(t =>
      "• " + (t.owner ? t.owner + " — " : "") + t.action + (t.deadline ? " (" + t.deadline + ")" : ""));
    try {
      await navigator.clipboard.writeText(["Резюме встречи", result.summary, "", "Задачи", ...items.length ? items : [noTasks]].join("\n"));
      setCopied("Скопировано");
    } catch {
      setCopied("Скопируйте вручную");
    }
    setTimeout(() => setCopied(""), 2400);
  }
  return <article className="report">
    {result.demo && <p className="demo">Демонстрационный ответ для примера. Модель не подключена.</p>}
    <div className="row">
      <h2><FileText />Резюме встречи</h2>
      <button className="soft" onClick={copy} aria-label={copied || "Скопировать итоги"}>
        {copied === "Скопировано" ? <Check /> : <Copy />}
        <span className={copied ? "" : "optional"}>{copied || "Скопировать"}</span>
      </button>
    </div>
    <p className="summary">{result.summary}</p>
    <h2><ListChecks />Задачи {result.tasks.length > 0 && <span className="badge">{result.tasks.length}</span>}</h2>
    {result.tasks.length === 0 && <p className="summary">{noTasks}</p>}
    <ul>{result.tasks.map((task, index) => <li key={index}>
      <span>{task.action}</span>
      {task.owner && <span className="tag"><UserRound />{task.owner}</span>}
      {task.deadline && <span className="tag"><CalendarDays />{task.deadline}</span>}
    </li>)}</ul>
  </article>;
}

export default function MeetingApp({ api }: { api: string }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<Meeting>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(false);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [panel, setPanel] = useState<"help" | "history" | "past">("help");
  const [past, setPast] = useState<Meeting>();
  const dialog = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const card = useRef<HTMLDivElement>(null);

  function open(name: "help" | "history") {
    setSaved(readHistory());
    setPanel(name);
    dialog.current?.showModal();
  }

  function update(value: string) {
    setText(value);
    setRetry(false);
    setError(value.length > MAX_LENGTH ? validate(value) : "");
  }

  async function loadFile(file?: File) {
    if (!file) return;
    if (!/\.txt$/i.test(file.name)) return setError("Выберите текстовый файл .txt.");
    if (file.size > MAX_LENGTH * 4) return setError("В файле больше 30 000 символов.");
    try {
      const content = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      if (validate(content)) return setError(validate(content));
      if (text.trim() && !window.confirm("Заменить введённый текст содержимым файла?")) return;
      update(content);
      area.current?.focus();
    } catch {
      setError("Не удалось прочитать файл. Сохраните его как .txt в кодировке UTF-8.");
    }
  }

  async function submit() {
    if (loading) return;
    const message = validate(text);
    if (message) {
      setError(message);
      area.current?.focus();
      return;
    }
    setLoading(true);
    setError("");
    const signal = AbortSignal.timeout(55_000);
    try {
      const response = await fetch(api, {
        method: "POST", signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await response.json() as Meeting | { error: string };
      if ("error" in data) {
        setError(data.error || "Не удалось обработать встречу. Повторите запрос.");
        setRetry(true);
        return;
      }
      if (!response.ok || !data?.summary || !Array.isArray(data.tasks)) throw new Error();
      setResult(data);
      try {
        const history = [{ when: Date.now(), result: data }, ...readHistory()].slice(0, 10);
        sessionStorage.setItem(historyKey, JSON.stringify(history));
      } catch { /* History is optional in private browsing. */ }
      requestAnimationFrame(() => card.current?.focus());
    } catch {
      setError(signal.aborted ? "Сервер долго не отвечает. Повторите запрос." : "Не удалось получить ответ. Проверьте подключение и повторите запрос.");
      setRetry(true);
    } finally {
      setLoading(false);
    }
  }

  function edit(clear: boolean) {
    setResult(undefined);
    update(clear ? "" : text);
    requestAnimationFrame(() => area.current?.focus());
  }

  return <>
    <header>
      <div className="brand"><img src="./favicon.svg" alt="" width="42" height="42"/>Ясно</div>
      <nav>
        <button className="help" onClick={() => open("help")} aria-label="Как это работает"><CircleHelp /><span className="optional">Как это работает</span></button>
        <button className="history" onClick={() => open("history")}><History />История</button>
      </nav>
    </header>
    <main>
      <div className="hero">
        <h1>Итоги встречи</h1>
        <p>{result ? "Проверьте детали и поделитесь итогами с командой" : "Превратите расшифровку в краткое резюме и список задач"}</p>
      </div>
      <div className="card" ref={card} tabIndex={-1}>
        {result ? <>
          <Report result={result}/>
          <div className="actions">
            <button onClick={() => edit(false)}><SquarePen />К тексту</button>
            <button className="primary" onClick={() => edit(true)}><Plus />Новая встреча</button>
          </div>
        </> :
        <form onSubmit={e => { e.preventDefault(); void submit(); }}>
          <div className="row">
            <label htmlFor="transcript"><AlignLeft />Текст встречи</label>
            {text.trim() ?
              <button type="button" className="clear" disabled={loading} onClick={() => { update(""); area.current?.focus(); }}><Trash2 />Очистить</button> :
              <button type="button" className="soft" onClick={() => { update(EXAMPLE); area.current?.focus(); }}><BookOpenText />Вставить пример</button>}
          </div>
          <textarea id="transcript" ref={area} value={text} onChange={e => update(e.target.value)}
            placeholder="Вставьте сюда расшифровку встречи…" readOnly={loading}
            onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); void submit(); } }}
            aria-describedby="feedback count" aria-invalid={Boolean(error && !retry)} />
          <div className="feedback">
            <span id="feedback" role="alert">{error && <><CircleAlert />{error}</>}</span>
            <span id="count" className={text.length > MAX_LENGTH ? "over" : ""}>{text.length.toLocaleString("ru-RU")} / 30 000</span>
          </div>
          <div className="actions">
            <input ref={upload} hidden type="file" accept=".txt,text/plain" onChange={e => { void loadFile(e.target.files?.[0]); e.target.value = ""; }}/>
            <button className="upload" type="button" disabled={loading} onClick={() => upload.current?.click()}><Paperclip />Загрузить файл<span>.txt</span></button>
            <button className="primary" disabled={loading} type="submit" aria-live="polite">
              {loading ? <><LoaderCircle className="spin"/>Анализируем…</> : <><Sparkles />{retry ? "Повторить запрос" : "Подвести итоги"}</>}
            </button>
          </div>
        </form>}
      </div>
      <div className="privacy"><LockKeyhole />Мы не сохраняем текст встречи на сервере</div>
    </main>
    <dialog ref={dialog} aria-label={panel === "help" ? "Как это работает" : "История"} onClick={e => {
      if (e.target === dialog.current) dialog.current.close();
    }}>
      <div className="dialog-inner">
        <div className="row">
          <h2>{panel === "help" ? "Как это работает" : "История встреч"}</h2>
          <button onClick={() => dialog.current?.close()} aria-label="Закрыть"><X /></button>
        </div>
        {panel === "help" && <>
          <p>Вставьте текст разговора или загрузите файл .txt в кодировке UTF-8 до 30 000 символов. Можно начать с примера.</p>
          <p>Нажмите «Подвести итоги» или Ctrl + Enter. Для анализа сервер отправляет текст в Groq, где его обрабатывает модель OpenAI GPT-OSS 120B. Не отправляйте конфиденциальные данные.</p>
          <p>Вы получите резюме и список задач. Имена и сроки появятся, если их назвали на встрече. Перед отправкой команде проверьте результат.</p>
          <p>В истории этой вкладки остаются только последние 10 результатов. При закрытии вкладки история удаляется.</p>
        </>}
        {panel === "history" && <>
          {!saved.length ? <p>Здесь появятся итоги обработанных встреч. История хранится до закрытия вкладки.</p> : <>
            {saved.map(s => <button className="saved" key={s.when} onClick={() => { setPast(s.result); setPanel("past"); }}>
              <small>{new Date(s.when).toLocaleString("ru-RU")}</small>
              <span>{s.result.summary}</span>
            </button>)}
            <button className="clear" onClick={() => { sessionStorage.removeItem(historyKey); setSaved([]); }}><Trash2 />Очистить историю</button>
          </>}
        </>}
        {panel === "past" && past && <><Report result={past}/><button className="soft" onClick={() => setPanel("history")}>Все встречи</button></>}
      </div>
    </dialog>
  </>;
}
