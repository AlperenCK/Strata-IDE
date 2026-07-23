"use client";
import { create } from "zustand";
import type { GitFileStatus } from "./git-core";

export interface RepoState {
  root: string | null;
  branch: string;
  files: string[];
  status: GitFileStatus[];
  remote: string | null;
  ahead: number;
  behind: number;
  loading: boolean;
  error: string | null;
  diff: { file: string; text: string } | null;
  lastCommit: string | null;
  branches: { current: string; local: string[]; remote: string[] };
  /** Name of the in-flight operation, for spinners and disabling buttons. */
  busy: string | null;
  notice: string | null;

  open: (path: string) => Promise<void>;
  refresh: () => Promise<void>;
  readFile: (file: string) => Promise<string | null>;
  saveFile: (file: string, content: string) => Promise<boolean>;
  showDiff: (file: string) => Promise<void>;
  clearDiff: () => void;
  stage: (files: string[]) => Promise<void>;
  unstage: (files: string[]) => Promise<void>;
  commit: (message: string) => Promise<boolean>;
  loadBranches: () => Promise<void>;
  checkout: (branch: string) => Promise<boolean>;
  createBranch: (branch: string) => Promise<boolean>;
  fetch: () => Promise<void>;
  pull: (mode?: "ff" | "rebase" | "merge") => Promise<void>;
  push: () => Promise<void>;
  sync: (mode?: "ff" | "rebase" | "merge") => Promise<void>;
  clearNotice: () => void;
  close: () => void;
}

interface ApiPayload {
  action: string;
  [k: string]: unknown;
}

async function api<T>(payload: ApiPayload): Promise<T> {
  const res = await fetch("/api/git", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data as T;
}

/** The repository fields the server returns on every mutating call. */
interface InfoResponse {
  root: string;
  branch: string;
  files: string[];
  status: GitFileStatus[];
  remote: string | null;
  ahead: number;
  behind: number;
}

const EMPTY = {
  root: null,
  branch: "",
  files: [],
  status: [],
  remote: null,
  ahead: 0,
  behind: 0,
  diff: null,
  lastCommit: null,
  branches: { current: "", local: [], remote: [] },
  busy: null,
  notice: null,
  error: null,
};

export const useRepo = create<RepoState>((set, get) => {
  /** Shared wrapper for fetch/pull/push/sync. */
  async function netOp(action: string, okMessage: string, extra: Record<string, unknown> = {}) {
    const root = get().root;
    if (!root) return;
    set({ busy: action, error: null, notice: null });
    try {
      const res = await api<InfoResponse & { output: string }>({ action, root, ...extra });
      const { output, ...info } = res;
      set({
        ...info,
        busy: null,
        notice: output.trim() ? output.trim().split("\n")[0] : okMessage,
      });
    } catch (e) {
      set({ busy: null, error: (e as Error).message });
    }
  }

  return {
    ...EMPTY,
    loading: false,

    open: async (path) => {
      set({ loading: true, error: null });
      try {
        const info = await api<InfoResponse>({ action: "open", path });
        set({ ...info, loading: false, error: null });
        await get().loadBranches();
      } catch (e) {
        set({ loading: false, error: (e as Error).message });
      }
    },

    refresh: async () => {
      const root = get().root;
      if (!root) return;
      try {
        const info = await api<InfoResponse>({ action: "status", root });
        set({ ...info });
      } catch (e) {
        set({ error: (e as Error).message });
      }
    },

    readFile: async (file) => {
      const root = get().root;
      if (!root) return null;
      try {
        const { content } = await api<{ content: string }>({ action: "read", root, file });
        return content;
      } catch (e) {
        set({ error: (e as Error).message });
        return null;
      }
    },

    saveFile: async (file, content) => {
      const root = get().root;
      if (!root) return false;
      try {
        await api({ action: "write", root, file, content });
        await get().refresh();
        return true;
      } catch (e) {
        set({ error: (e as Error).message });
        return false;
      }
    },

    showDiff: async (file) => {
      const root = get().root;
      if (!root) return;
      try {
        const { diff } = await api<{ diff: string }>({ action: "diff", root, file });
        set({ diff: { file, text: diff } });
      } catch (e) {
        set({ error: (e as Error).message });
      }
    },

    clearDiff: () => set({ diff: null }),

    stage: async (files) => {
      const root = get().root;
      if (!root) return;
      try {
        const info = await api<InfoResponse>({ action: "stage", root, files });
        set({ ...info });
      } catch (e) {
        set({ error: (e as Error).message });
      }
    },

    unstage: async (files) => {
      const root = get().root;
      if (!root) return;
      try {
        const info = await api<InfoResponse>({ action: "unstage", root, files });
        set({ ...info });
      } catch (e) {
        set({ error: (e as Error).message });
      }
    },

    commit: async (message) => {
      const root = get().root;
      if (!root) return false;
      set({ busy: "commit", error: null, notice: null });
      try {
        const res = await api<InfoResponse & { output: string }>({
          action: "commit",
          root,
          message,
        });
        const { output, ...info } = res;
        set({ ...info, busy: null, lastCommit: output });
        return true;
      } catch (e) {
        set({ busy: null, error: (e as Error).message });
        return false;
      }
    },

    loadBranches: async () => {
      const root = get().root;
      if (!root) return;
      try {
        const branches = await api<{ current: string; local: string[]; remote: string[] }>({
          action: "branches",
          root,
        });
        set({ branches });
      } catch (e) {
        set({ error: (e as Error).message });
      }
    },

    checkout: async (branch) => {
      const root = get().root;
      if (!root) return false;
      set({ busy: "checkout", error: null, notice: null });
      try {
        const res = await api<InfoResponse & { output: string }>({
          action: "checkout",
          root,
          branch,
        });
        const { output, ...info } = res;
        set({
          ...info,
          busy: null,
          notice: output.split("\n")[0] || `Switched to ${branch}`,
        });
        return true;
      } catch (e) {
        set({ busy: null, error: (e as Error).message });
        return false;
      }
    },

    createBranch: async (branch) => {
      const root = get().root;
      if (!root) return false;
      set({ busy: "branch", error: null, notice: null });
      try {
        const res = await api<InfoResponse & { output: string }>({
          action: "createBranch",
          root,
          branch,
        });
        const { output, ...info } = res;
        set({ ...info, busy: null, notice: output.split("\n")[0] });
        await get().loadBranches();
        return true;
      } catch (e) {
        set({ busy: null, error: (e as Error).message });
        return false;
      }
    },

    fetch: () => netOp("fetch", "Fetched from remote."),
    pull: (mode = "ff") => netOp("pull", "Pulled.", { mode }),
    push: () => netOp("push", "Pushed."),
    sync: (mode = "ff") => netOp("sync", "Synced with remote.", { mode }),

    clearNotice: () => set({ notice: null, error: null }),

    close: () => set({ ...EMPTY }),
  };
});
