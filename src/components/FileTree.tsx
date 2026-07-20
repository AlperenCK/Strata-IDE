"use client";
import { useStrata } from "@/lib/store";
import type { Lang } from "@/lib/types";

function FileIcon({ lang }: { lang: Lang }) {
  if (lang === "dockerfile") {
    return (
      <svg className="ico" viewBox="0 0 24 24" fill="#5aa9ff" aria-hidden="true">
        <rect x="3" y="10" width="3" height="3" />
        <rect x="7" y="10" width="3" height="3" />
        <rect x="11" y="10" width="3" height="3" />
        <rect x="7" y="6" width="3" height="3" />
        <path d="M2 14h16a4 4 0 0 0 4-4 3 3 0 0 0-3 2c-.4-2-2-3-2-3s-1 1-1 2.5c0 .8.3 1.4.7 1.9C15 15.5 12 16 8 16c-3 0-5-.6-6-2z" />
      </svg>
    );
  }
  return (
    <svg className="ico" viewBox="0 0 24 24" fill="#ffb454" aria-hidden="true">
      <path d="M5 4h9l5 5v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" opacity=".25" />
      <path d="M13 4l6 6h-6V4z" />
    </svg>
  );
}

export default function FileTree() {
  const { files, active, setActive, problems } = useStrata();
  return (
    <aside className="tree" aria-label="Workspace files">
      <h4>Workspace</h4>
      <div>
        {files.map((f) => {
          const p = problems(f.name);
          const errs = p.filter((x) => x.severity === "error").length;
          const warns = p.filter((x) => x.severity === "warning").length;
          return (
            <button
              key={f.name}
              className={`file ${f.name === active ? "active" : ""}`}
              onClick={() => setActive(f.name)}
            >
              <FileIcon lang={f.lang} />
              <span className="tree-name">{f.name}</span>
              {errs > 0 ? (
                <span className="count err">{errs}</span>
              ) : warns > 0 ? (
                <span className="count warn">{warns}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </aside>
  );
}
