"use client";
import { create } from "zustand";
import { SEED_FILES } from "./files";
import { lintDockerfile, lintYaml } from "./lint-engine";
import type { Problem, WorkspaceFile } from "./types";

function problemsFor(file: WorkspaceFile, src: string): Problem[] {
  return file.lang === "dockerfile" ? lintDockerfile(src) : lintYaml(src).problems;
}

interface StrataState {
  files: WorkspaceFile[];
  contents: Record<string, string>;
  active: string;
  panel: "problems" | "output";
  cursor: { line: number; col: number };
  setActive: (name: string) => void;
  setContent: (name: string, body: string) => void;
  setPanel: (p: "problems" | "output") => void;
  setCursor: (line: number, col: number) => void;
  activeFile: () => WorkspaceFile;
  activeSource: () => string;
  problems: (name?: string) => Problem[];
}

export const useStrata = create<StrataState>((set, get) => ({
  files: SEED_FILES,
  contents: Object.fromEntries(SEED_FILES.map((f) => [f.name, f.body])),
  active: SEED_FILES[0].name,
  panel: "problems",
  cursor: { line: 1, col: 1 },

  setActive: (name) => set({ active: name }),
  setContent: (name, body) =>
    set((s) => ({ contents: { ...s.contents, [name]: body } })),
  setPanel: (panel) => set({ panel }),
  setCursor: (line, col) => set({ cursor: { line, col } }),

  activeFile: () => get().files.find((f) => f.name === get().active)!,
  activeSource: () => get().contents[get().active] ?? "",
  problems: (name) => {
    const n = name ?? get().active;
    const file = get().files.find((f) => f.name === n)!;
    return problemsFor(file, get().contents[n] ?? "");
  },
}));
