"use client";
import { useRepo } from "@/lib/repo-store";

export default function DiffView() {
  const diff = useRepo((s) => s.diff);
  const clearDiff = useRepo((s) => s.clearDiff);
  if (!diff) return null;

  const lines = diff.text.split("\n");

  return (
    <div className="diffwrap">
      <div className="diffhead">
        <span className="difffile">{diff.file}</span>
        <button className="iconbtn xs" title="Close diff" onClick={clearDiff}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
      {diff.text.trim() === "" ? (
        <div className="tree-empty">No changes to show.</div>
      ) : (
        <pre className="diff">
          {lines.map((l, i) => {
            let cls = "";
            if (l.startsWith("+++") || l.startsWith("---")) cls = "meta";
            else if (l.startsWith("@@")) cls = "hunk";
            else if (l.startsWith("diff ") || l.startsWith("index ")) cls = "meta";
            else if (l.startsWith("+")) cls = "add";
            else if (l.startsWith("-")) cls = "del";
            return (
              <span className={`dl ${cls}`} key={i}>
                {l || " "}
              </span>
            );
          })}
        </pre>
      )}
    </div>
  );
}
