"use client";
import { useMemo, useState } from "react";
import { useRepo } from "@/lib/repo-store";
import { isRelevantFile } from "@/lib/git-core";
import { useOpenRepoFile } from "@/lib/use-repo-file";
import { useStrata } from "@/lib/store";

const MAX_RENDER = 300;

export default function RepoBrowser() {
  const root = useRepo((s) => s.root);
  const branch = useRepo((s) => s.branch);
  const files = useRepo((s) => s.files);
  const status = useRepo((s) => s.status);
  const refresh = useRepo((s) => s.refresh);
  const close = useRepo((s) => s.close);
  const openRepoFile = useOpenRepoFile();
  const openPaths = useStrata((s) => s.files);

  const [query, setQuery] = useState("");
  const [onlyRelevant, setOnlyRelevant] = useState(true);
  const [collapsed, setCollapsed] = useState(false);

  const statusByFile = useMemo(() => {
    const m: Record<string, string> = {};
    for (const s of status) {
      const code = s.staged !== "unchanged" ? s.staged : s.unstaged;
      m[s.file] = code;
    }
    return m;
  }, [status]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return files.filter((f) => {
      if (onlyRelevant && !isRelevantFile(f)) return false;
      if (q && !f.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [files, onlyRelevant, query]);

  if (!root) return null;

  const loaded = new Set(openPaths.map((f) => f.repoPath).filter(Boolean));
  const shown = filtered.slice(0, MAX_RENDER);

  const mark = (code?: string) => {
    if (!code) return null;
    const map: Record<string, [string, string]> = {
      modified: ["M", "m"],
      added: ["A", "a"],
      deleted: ["D", "d"],
      renamed: ["R", "a"],
      untracked: ["U", "u"],
      conflicted: ["!", "d"],
    };
    const hit = map[code];
    if (!hit) return null;
    return <span className={`gbadge ${hit[1]}`}>{hit[0]}</span>;
  };

  return (
    <div className="repobrowser">
      <div className="tree-head repo">
        <button
          className="collapse"
          onClick={() => setCollapsed((c) => !c)}
          aria-expanded={!collapsed}
          title={collapsed ? "Expand" : "Collapse"}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            style={{ transform: collapsed ? "rotate(-90deg)" : "none" }}
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        <h4>Repository</h4>
        <div className="tree-actions">
          <button className="iconbtn" title="Refresh" onClick={() => refresh()}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 12a9 9 0 1 1-3-6.7M21 3v6h-6" />
            </svg>
          </button>
          <button className="iconbtn" title="Close repository" onClick={() => close()}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          <div className="repobranch" title={root}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="6" cy="6" r="2" />
              <circle cx="6" cy="18" r="2" />
              <circle cx="18" cy="8" r="2" />
              <path d="M6 8v8M8 6h6a4 4 0 0 1 4 4v0" />
            </svg>
            {branch}
          </div>

          <input
            className="searchinput"
            placeholder="Filter files…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <label className="filtertoggle small">
            <input
              type="checkbox"
              checked={onlyRelevant}
              onChange={(e) => setOnlyRelevant(e.target.checked)}
            />
            Dockerfiles &amp; YAML only
          </label>

          {filtered.length === 0 ? (
            <div className="tree-empty">
              {files.length === 0
                ? "Repository has no files."
                : onlyRelevant
                  ? "No Dockerfiles or YAML found. Untick the filter to see all files."
                  : "No files match the filter."}
            </div>
          ) : (
            <div className="repolist">
              {shown.map((f) => (
                <button
                  key={f}
                  className={`repofile ${loaded.has(f) ? "loaded" : ""}`}
                  title={f}
                  onClick={() => void openRepoFile(f)}
                >
                  {mark(statusByFile[f])}
                  <span className="repopath">{f}</span>
                </button>
              ))}
              {filtered.length > MAX_RENDER && (
                <div className="tree-empty small">
                  Showing {MAX_RENDER} of {filtered.length}. Refine the filter to
                  narrow it down.
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
