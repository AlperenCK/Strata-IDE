"use client";
import { useStrata, useActiveFile, useProblems } from "@/lib/store";
import { useRepo } from "@/lib/repo-store";

export default function StatusBar() {
  const file = useActiveFile();
  const cursor = useStrata((s) => s.cursor);
  const problems = useProblems();
  const wrap = useStrata((s) => s.wrap);
  const toggleWrap = useStrata((s) => s.toggleWrap);
  const setPanel = useStrata((s) => s.setPanel);
  const branch = useRepo((s) => s.branch);
  const root = useRepo((s) => s.root);
  const ahead = useRepo((s) => s.ahead);
  const behind = useRepo((s) => s.behind);
  const busy = useRepo((s) => s.busy);
  const sync = useRepo((s) => s.sync);
  const errs = problems.filter((p) => p.severity === "error").length;
  const warns = problems.filter((p) => p.severity === "warning").length;

  return (
    <footer className="status">
      {root && (
        <span className="s">
          <button
            className="gitwidget"
            onClick={() => void sync()}
            title="Sync with remote (pull, then push)"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="6" cy="6" r="2" />
              <circle cx="6" cy="18" r="2" />
              <circle cx="18" cy="8" r="2" />
              <path d="M6 8v8M8 6h6a4 4 0 0 1 4 4v0" />
            </svg>
            {branch}
            {busy ? " …" : ""}
            {!busy && (behind > 0 || ahead > 0) ? ` ↓${behind} ↑${ahead}` : ""}
          </button>
        </span>
      )}
      <span className="s" onClick={() => root && setPanel("git")}>
        <span className="pill">
          {!file ? "—" : file.lang === "dockerfile" ? "Dockerfile" : "YAML"}
        </span>
      </span>
      <span className="s">
        Ln {cursor.line}, Col {cursor.col}
      </span>
      <span className="s push">
        <span className="e">
          {errs} {errs === 1 ? "error" : "errors"}
        </span>
      </span>
      <span className="s">
        <span className="w">
          {warns} {warns === 1 ? "warning" : "warnings"}
        </span>
      </span>
      <span className="s">
        <button
          className="pill pill-btn"
          onClick={toggleWrap}
          title="Toggle word wrap"
          aria-pressed={wrap}
        >
          Wrap: {wrap ? "on" : "off"}
        </button>
      </span>
      <span className="s">
        <span className="pill">UTF-8</span>
      </span>
    </footer>
  );
}
