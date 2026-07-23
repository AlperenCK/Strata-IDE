"use client";
import { useCallback } from "react";
import { useStrata } from "./store";
import { useRepo } from "./repo-store";
import { tabNameForRepoFile } from "./workspace";

/**
 * Load a repo-relative file into the editor workspace.
 * Re-opening a file that is already loaded refreshes it from disk instead of
 * creating a duplicate tab.
 */
export function useOpenRepoFile() {
  const readFile = useRepo((s) => s.readFile);

  return useCallback(
    async (file: string) => {
      const content = await readFile(file);
      if (content === null) return;

      const store = useStrata.getState();
      const existing = store.files.find((f) => f.repoPath === file);
      if (existing) {
        store.setContent(existing.name, content);
        store.setActive(existing.name);
        return;
      }

      const name = tabNameForRepoFile(
        file,
        store.files.map((f) => f.name),
      );
      store.addFile(name, content, file);
    },
    [readFile],
  );
}
