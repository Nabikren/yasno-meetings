import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ясно — итоги встречи",
  description: "Краткое резюме и список задач из текста встречи.",
  icons: { icon: "/favicon.svg" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="ru"><body>{children}</body></html>;
}
