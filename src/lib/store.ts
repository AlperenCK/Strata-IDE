"use client";
import { useMemo } from "react";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { SEED_FILES } from "./files";
import { lintDockerfile, lintYaml, detectLanguage } from "./lint-engine";
import { templateFor, uniqueName } from "./workspace";
import type { Problem, WorkspaceFile, Lang } from "./types";

export function problemsFor(lang: Lang, src: string): Problem[] {
  return lang === "dockerfile" ? lintDockerfile(src) : lintYaml(src).problems;
}

interface StrataState {
  files: WorkspaceFile[];
  contents: Record<string, string>;
  active: string;
  panel: "problems" | "output" | "git";
  cursor: { line: number; col: number };
  wrap: boolean;

  setActive: (name: string) => void;
  setContent: (name: string, body: string) => void;
  setPanel: (p: "problems" | "output" | "git") => void;
  setCursor: (line: number, col: number) => void;
  toggleWrap: () => void;

  addFile: (name: string, body?: string, repoPath?: string) => void;
  renameFile: (oldName: string, newName: string) => void;
  deleteFile: (name: string) => void;
  duplicateFile: (name: string) => void;
  resetWorkspace: () => void;
}

const seedState = () => ({
  files: SEED_FILES,
  contents: Object.fromEntries(SEED_FILES.map((f) => [f.name, f.body])),
  active: SEED_FILES[0].name,
});

export const useStrata = create<StrataState>()(
  persist(
    (set) => ({
      ...seedState(),
      panel: "problems" as const,
      cursor: { line: 1, col: 1 },
      wrap: true,

      setActive: (name) => set({ active: name }),
      setContent: (name, body) =>
        set((s) => ({ contents: { ...s.contents, [name]: body } })),
      setPanel: (panel) => set({ panel }),
      setCursor: (line, col) => set({ cursor: { line, col } }),
      toggleWrap: () => set((s) => ({ wrap: !s.wrap })),

      addFile: (name, body, repoPath) =>
        set((s) => {
          if (s.files.some((f) => f.name === name)) {
            // Re-opening the same repo file just refreshes it.
            if (repoPath) {
              return {
                contents: { ...s.contents, [name]: body ?? s.contents[name] },
                active: name,
              };
            }
            return s;
          }
          const tpl = templateFor(name);
          const file: WorkspaceFile = {
            name,
            lang: detectLanguage(name),
            body: body ?? tpl.body,
            ...(repoPath ? { repoPath } : {}),
          };
          return {
            files: [...s.files, file],
            contents: { ...s.contents, [name]: file.body },
            active: name,
          };
        }),

      renameFile: (oldName, newName) =>
        set((s) => {
          if (oldName === newName) return s;
          if (s.files.some((f) => f.name === newName)) return s;
          const contents = { ...s.contents };
          const body = contents[oldName] ?? "";
          delete contents[oldName];
          contents[newName] = body;
          return {
            files: s.files.map((f) =>
              f.name === oldName
                ? { ...f, name: newName, lang: detectLanguage(newName) }
                : f,
            ),
            contents,
            active: s.active === oldName ? newName : s.active,
          };
        }),

      deleteFile: (name) =>
        set((s) => {
          const idx = s.files.findIndex((f) => f.name === name);
          if (idx === -1) return s;
          const files = s.files.filter((f) => f.name !== name);
          const contents = { ...s.contents };
          delete contents[name];
          let active = s.active;
          if (active === name) {
            // Focus the neighbour that takes the deleted file's place.
            const next = files[Math.min(idx, files.length - 1)];
            active = next ? next.name : "";
          }
          return { files, contents, active };
        }),

      duplicateFile: (name) =>
        set((s) => {
          const src = s.files.find((f) => f.name === name);
          if (!src) return s;
          const copy = uniqueName(name, s.files.map((f) => f.name));
          const body = s.contents[name] ?? "";
          return {
            files: [...s.files, { ...src, name: copy, body }],
            contents: { ...s.contents, [copy]: body },
            active: copy,
          };
        }),

      resetWorkspace: () => set({ ...seedState() }),
    }),
    {
      name: "strata-workspace",
      storage: createJSONStorage(() => localStorage),
      // Only persist the workspace itself, not transient UI state.
      partialize: (s) => ({
        files: s.files,
        contents: s.contents,
        active: s.active,
        wrap: s.wrap,
      }),
      // Server renders the seed; the client rehydrates after mount so SSR and
      // the first client render agree (no hydration mismatch).
      skipHydration: true,
    },
  ),
);

/*
 * Derived state lives in hooks, not in the store.
 * Selectors return only stable primitives/references, so Zustand's reference
 * equality check never sees a "new" value on every render.
 */

export function useActiveFile(): WorkspaceFile | undefined {
  const files = useStrata((s) => s.files);
  const active = useStrata((s) => s.active);
  return useMemo(() => files.find((f) => f.name === active), [files, active]);
}

export function useSource(name?: string): string {
  const active = useStrata((s) => s.active);
  const key = name ?? active;
  return useStrata((s) => s.contents[key] ?? "");
}

export function useProblems(name?: string): Problem[] {
  const files = useStrata((s) => s.files);
  const active = useStrata((s) => s.active);
  const key = name ?? active;
  const source = useStrata((s) => s.contents[key] ?? "");
  const lang = useMemo(
    () => files.find((f) => f.name === key)?.lang ?? "plaintext",
    [files, key],
  );
  return useMemo(() => problemsFor(lang, source), [lang, source]);
}

export interface ProblemCounts {
  errors: number;
  warnings: number;
}

/** Error/warning counts for every file, memoized on the contents map. */
export function useAllProblemCounts(): Record<string, ProblemCounts> {
  const files = useStrata((s) => s.files);
  const contents = useStrata((s) => s.contents);
  return useMemo(() => {
    const out: Record<string, ProblemCounts> = {};
    for (const f of files) {
      const p = problemsFor(f.lang, contents[f.name] ?? "");
      out[f.name] = {
        errors: p.filter((x) => x.severity === "error").length,
        warnings: p.filter((x) => x.severity === "warning").length,
      };
    }
    return out;
  }, [files, contents]);
}
