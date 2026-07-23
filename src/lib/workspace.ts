import { detectLanguage } from "./lint-engine";
import type { Lang } from "./types";

/** Characters that are unsafe in a filename across common filesystems. */
const INVALID_CHARS = /[\\/:*?"<>|]/;

export function validateFileName(
  name: string,
  existing: string[],
  currentName?: string,
): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "File name cannot be empty.";
  if (trimmed.length > 100) return "File name is too long (max 100 characters).";
  if (INVALID_CHARS.test(trimmed))
    return 'File name cannot contain \\ / : * ? " < > |';
  if (trimmed.startsWith(".") && trimmed.length === 1)
    return "File name cannot be just a dot.";
  const clash = existing.some(
    (e) =>
      e.toLowerCase() === trimmed.toLowerCase() &&
      e.toLowerCase() !== (currentName ?? "").toLowerCase(),
  );
  if (clash) return `"${trimmed}" already exists in the workspace.`;
  return null;
}

/** Starter content so a new file is never a blank page. */
export function templateFor(name: string): { lang: Lang; body: string } {
  const lang = detectLanguage(name);
  if (lang === "dockerfile") {
    return {
      lang,
      body: `FROM alpine:3.20\nWORKDIR /app\nCOPY . .\nUSER nobody\nCMD ["/bin/sh"]\n`,
    };
  }
  if (lang === "yaml") {
    if (/compose/i.test(name)) {
      return {
        lang,
        body: `services:\n  app:\n    image: alpine:3.20\n    ports:\n      - "8080:8080"\n`,
      };
    }
    return { lang, body: `name: new-config\nversion: 1\n` };
  }
  return { lang, body: "" };
}

/** Suggest a non-clashing name, e.g. "Dockerfile" -> "Dockerfile (copy)". */
export function uniqueName(base: string, existing: string[]): string {
  if (!existing.some((e) => e.toLowerCase() === base.toLowerCase())) return base;
  const dot = base.lastIndexOf(".");
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot) : "";
  let i = 2;
  let candidate = `${stem} (${i})${ext}`;
  while (existing.some((e) => e.toLowerCase() === candidate.toLowerCase())) {
    i++;
    candidate = `${stem} (${i})${ext}`;
  }
  return candidate;
}

/**
 * Pick a tab label for a repo file. Uses the basename, but falls back to
 * progressively longer path suffixes when two files share a basename
 * (k8s/service.yaml vs web/service.yaml).
 */
export function tabNameForRepoFile(repoPath: string, taken: string[]): string {
  const parts = repoPath.split("/");
  const base = parts[parts.length - 1] || repoPath;
  if (!taken.includes(base)) return base;

  for (let i = 2; i <= parts.length; i++) {
    const candidate = parts.slice(-i).join("/");
    if (!taken.includes(candidate)) return candidate;
  }
  let n = 2;
  while (taken.includes(`${base} (${n})`)) n++;
  return `${base} (${n})`;
}
