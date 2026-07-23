"use client";
import { useStrata, useAllProblemCounts } from "@/lib/store";

export default function TopBar() {
  const files = useStrata((s) => s.files);
  const active = useStrata((s) => s.active);
  const setActive = useStrata((s) => s.setActive);
  const setPanel = useStrata((s) => s.setPanel);
  const counts = useAllProblemCounts();
  return (
    <header className="top">
      <div className="brand">
        <svg className="glyph" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2 22 7 12 12 2 7z" fill="#37e0c8" />
          <path d="M2 12 12 17 22 12" stroke="#8b7bf0" strokeWidth="1.6" />
          <path d="M2 17 12 22 22 17" stroke="#54e08a" strokeWidth="1.6" />
        </svg>
        <span className="name">
          <b>Strata</b>
        </span>
        <span className="tag">DevOps IDE</span>
      </div>

      <nav className="tabs" aria-label="Open files">
        {files.map((f) => {
          const errs = counts[f.name]?.errors ?? 0;
          return (
            <button
              key={f.name}
              className={`tab ${f.lang === "dockerfile" ? "docker" : "yaml"} ${
                f.name === active ? "active" : ""
              }`}
              onClick={() => setActive(f.name)}
            >
              <span className="dot" />
              {f.name}
              {errs > 0 && <span className="bad">{errs}●</span>}
            </button>
          );
        })}
      </nav>

      <div className="spacer" />
      <button
        className="run"
        onClick={() => setPanel("output")}
        title="Validate & compile (Ctrl/Cmd+Enter)"
      >
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M5 3l14 9-14 9V3z" fill="#06231f" />
        </svg>
        Validate
      </button>
    </header>
  );
}
