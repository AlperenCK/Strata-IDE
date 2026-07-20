"use client";
import { useStrata } from "@/lib/store";

export default function ProblemsPanel({ onGoto }: { onGoto: (line: number, col: number) => void }) {
  const problems = useStrata((s) => s.problems());

  if (!problems.length) {
    return (
      <div className="clean">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M20 6L9 17l-5-5" />
        </svg>
        <div>
          <b>No problems detected</b>
          <br />
          <span style={{ color: "var(--faint)" }}>Syntax, lint &amp; style checks pass.</span>
        </div>
      </div>
    );
  }

  return (
    <>
      {problems.map((p, i) => (
        <button key={i} className={`prob ${p.severity}`} onClick={() => onGoto(p.line, p.col)}>
          <span className="sev" />
          <div>
            <div className="msg">{p.message}</div>
            <div className="meta">
              <span className="code">{p.code}</span> · Ln {p.line}, Col {p.col}
            </div>
          </div>
        </button>
      ))}
    </>
  );
}
