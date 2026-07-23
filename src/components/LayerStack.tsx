"use client";
import { useActiveFile, useSource } from "@/lib/store";
import { logicalDockerLines } from "@/lib/lint-engine";

const CREATES = new Set(["RUN", "COPY", "ADD"]);

export default function LayerStack({ onGoto }: { onGoto: (line: number) => void }) {
  const file = useActiveFile();
  const src = useSource();

  if (!file) return <div className="strata" />;

  if (file.lang === "dockerfile") {
    const units = logicalDockerLines(src);
    let stageNo = 0;
    const items: React.ReactNode[] = [];
    for (const u of units) {
      const first = u.text.split("\n")[0].trim();
      if (!first || first.startsWith("#")) continue;
      const m = first.match(/^(\S+)/);
      if (!m) continue;
      const k = m[1].toUpperCase();
      const isFrom = k === "FROM";
      const creates = CREATES.has(k);
      if (isFrom) stageNo++;
      const rest = first.slice(k.length).trim().slice(0, 20);
      items.push(
        <button
          key={u.line}
          className={`layer ${isFrom ? "stage" : creates ? "build" : ""}`}
          data-stage={isFrom ? `stage ${stageNo}` : undefined}
          title={`Line ${u.line}: ${first}`}
          onClick={() => onGoto(u.line)}
        >
          <span className="k">{k}</span>
          {rest && (
            <>
              <br />
              {rest}
            </>
          )}
        </button>,
      );
    }
    return (
      <div className="strata" aria-label="Image layers">
        <div className="cap">Image layers</div>
        <div className="stack">
          {items.length ? items : <div className="stack-empty">No instructions yet.<br />Start with FROM.</div>}
        </div>
      </div>
    );
  }

  const keys: { key: string; line: number }[] = [];
  src.split(/\r?\n/).forEach((line, i) => {
    const mm = line.match(/^([A-Za-z0-9_.-]+):/);
    if (mm) keys.push({ key: mm[1], line: i + 1 });
  });
  return (
    <div className="strata" aria-label="Document outline">
      <div className="cap">Document outline</div>
      <div className="stack">
        {keys.length ? (
          keys.slice(0, 40).map((k) => (
            <button key={`${k.key}-${k.line}`} className="layer" onClick={() => onGoto(k.line)}>
              <span className="k">{k.key}</span>
            </button>
          ))
        ) : (
          <div className="stack-empty">No top-level keys.</div>
        )}
      </div>
    </div>
  );
}
