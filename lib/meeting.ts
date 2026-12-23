export const MAX_LENGTH = 30_000;

export const EXAMPLE = "Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.";

export type Task = {
  action: string;
  owner: string | null;
  deadline: string | null;
};

export type Meeting = {
  summary: string;
  tasks: Task[];
  demo?: boolean;
};

export function validate(text: string) {
  if (!text.trim()) return "Введите текст встречи, чтобы подвести итоги.";
  if (text.length > MAX_LENGTH) return "Сократите текст до 30 000 символов.";
  return "";
}
