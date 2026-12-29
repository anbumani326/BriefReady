// Copy formats: the brief as Markdown, and the client questions as a chat
// message or an email.

import type { BriefField, ChecklistItem, Question } from "./types";

export function briefToMarkdown(opts: {
  request: string;
  fields: BriefField[];
  checklist: ChecklistItem[];
  questions: Question[];
}): string {
  const { request, fields, checklist, questions } = opts;
  const lines: string[] = [];
  lines.push("# Project brief (draft)");
  lines.push("");
  lines.push("_Made with BriefReady. Anything marked \"To be confirmed\" still needs the client's answer._");
  lines.push("");
  lines.push("## Original request");
  lines.push("");
  for (const l of request.trim().split("\n")) lines.push(`> ${l}`);
  lines.push("");
  lines.push("## Brief");
  lines.push("");
  for (const f of fields) {
    const tag = f.origin === "user" ? " _(edited by builder)_" : "";
    lines.push(`- **${f.title}:** ${f.value}${tag}`);
    if (f.origin === "client" && f.quotes.length) {
      lines.push(`  - Client said: ${f.quotes.map((q) => `"${q}"`).join(", ")}`);
    } else if (f.origin === "tbc" && f.quotes.length) {
      lines.push(`  - Unclear wording: ${f.quotes.map((q) => `"${q}"`).join(", ")}`);
    }
  }
  lines.push("");
  lines.push("## Deliverables checklist");
  lines.push("");
  if (checklist.length === 0) lines.push("- [ ] To be confirmed");
  for (const c of checklist) {
    const tag = c.origin === "user" ? " _(added by builder)_" : "";
    lines.push(`- [${c.done ? "x" : " "}] ${c.text}${tag}`);
  }
  const included = questions.filter((q) => q.included);
  if (included.length) {
    lines.push("");
    lines.push("## Open questions for the client");
    lines.push("");
    included.forEach((q, i) => lines.push(`${i + 1}. ${q.text}`));
  }
  return lines.join("\n");
}

function questionLines(questions: Question[], bullet: (i: number) => string): string[] {
  const lines: string[] = [];
  questions.forEach((q, i) => {
    lines.push(`${bullet(i)} ${q.text}`);
    if (q.options?.length) lines.push(`   Options: ${q.options.join(" / ")}`);
  });
  return lines;
}

export function questionsAsChat(questions: Question[]): string {
  const included = questions.filter((q) => q.included);
  return [
    "Hi! Thanks for sharing the details. Before I send a quote and timeline, could you help me with a few quick questions?",
    "",
    ...questionLines(included, (i) => `${i + 1}.`),
    "",
    "Thank you!",
  ].join("\n");
}

export function questionsAsEmail(questions: Question[]): string {
  const included = questions.filter((q) => q.included);
  return [
    "Subject: A few questions before we start your project",
    "",
    "Hi [Client name],",
    "",
    "Thank you for reaching out about your project. To make sure I build exactly what you need, and to give you an accurate quote and timeline, could you answer the questions below?",
    "",
    ...questionLines(included, (i) => `${i + 1}.`),
    "",
    "Once I have your answers, I will send you a short project brief to confirm before work begins.",
    "",
    "Best regards,",
    "[Your name]",
  ].join("\n");
}
