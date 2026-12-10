import { longDate } from "./contracts";
import type { DocLang } from "./doc-lang";

export function esc(value: string | undefined | null): string {
  if (!value) return "________";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function textOr(value: string | undefined, fallback: string): string {
  return value && value.trim() ? esc(value) : fallback;
}

export function clause(n: number | string, title: string, body: string): string {
  return `<section class="clause"><h3>${n}. ${esc(title)}</h3><p>${body}</p></section>`;
}

export function moneyFor(lang: DocLang, value: number): string {
  return new Intl.NumberFormat(lang === "en" ? "en-GB" : "es-ES", {
    style: "currency",
    currency: "EUR",
  }).format(value);
}

export function longDateFor(lang: DocLang, iso: string | undefined): string {
  if (lang === "es") return longDate(iso);
  if (!iso) return lang === "ca" ? "____ de ______________ de ______" : "____ ______________ ______";
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(lang === "ca" ? "ca-ES" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
