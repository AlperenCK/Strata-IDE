"use client";
import { useRef, useState } from "react";
import { useStrata, useAllProblemCounts } from "@/lib/store";
import { validateFileName, uniqueName } from "@/lib/workspace";
import type { Lang } from "@/lib/types";
import RepoBrowser from "./RepoBrowser";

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
  if (lang === "yaml") {
    return (
      <svg className="ico" viewBox="0 0 24 24" fill="#ffb454" aria-hidden="true">
        <path d="M5 4h9l5 5v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" opacity=".25" />
        <path d="M13 4l6 6h-6V4z" />
      </svg>
    );
  }
  return (
    <svg className="ico" viewBox="0 0 24 24" fill="#8890a6" aria-hidden="true">
      <path d="M5 4h9l5 5v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" opacity=".4" />
    </svg>
  );
}

export default function FileTree() {
  const files = useStrata((s) => s.files);
  const active = useStrata((s) => s.active);
  const setActive = useStrata((s) => s.setActive);
  const addFile = useStrata((s) => s.addFile);
  const renameFile = useStrata((s) => s.renameFile);
  const deleteFile = useStrata((s) => s.deleteFile);
  const duplicateFile = useStrata((s) => s.duplicateFile);
  const contents = useStrata((s) => s.contents);
  const counts = useAllProblemCounts();

  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const names = files.map((f) => f.name);

  const startCreate = () => {
    setCreating(true);
    setRenaming(null);
    setError(null);
    setDraft("");
  };

  const commitCreate = () => {
    const err = validateFileName(draft, names);
    if (err) {
      setError(err);
      return;
    }
    addFile(draft.trim());
    setCreating(false);
    setDraft("");
    setError(null);
  };

  const commitRename = (oldName: string) => {
    const err = validateFileName(draft, names, oldName);
    if (err) {
      setError(err);
      return;
    }
    renameFile(oldName, draft.trim());
    setRenaming(null);
    setDraft("");
    setError(null);
  };

  const cancel = () => {
    setCreating(false);
    setRenaming(null);
    setDraft("");
    setError(null);
  };

  const onImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    const taken = [...names];
    for (const f of picked) {
      const text = await f.text();
      const name = uniqueName(f.name, taken);
      taken.push(name);
      addFile(name, text);
    }
    if (importRef.current) importRef.current.value = "";
  };

  const onExport = (name: string) => {
    const blob = new Blob([contents[name] ?? ""], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <aside className="tree" aria-label="Workspace files">
      <div className="tree-head">
        <h4>Workspace</h4>
        <div className="tree-actions">
          <button className="iconbtn" onClick={startCreate} title="New file" aria-label="New file">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
          <button
            className="iconbtn"
            onClick={() => importRef.current?.click()}
            title="Import from disk"
            aria-label="Import files"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 21V9M7 14l5-5 5 5M4 3h16" />
            </svg>
          </button>
          <input
            ref={importRef}
            type="file"
            multiple
            hidden
            onChange={onImport}
          />
        </div>
      </div>

      {creating && (
        <div className="namerow">
          <input
            autoFocus
            className="nameinput"
            placeholder="e.g. api.Dockerfile"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitCreate();
              if (e.key === "Escape") cancel();
            }}
          />
        </div>
      )}
      {error && <div className="nameerr">{error}</div>}

      <div>
        {files.length === 0 && !creating && (
          <div className="tree-empty">
            No files yet.
            <button className="linkbtn" onClick={startCreate}>
              Create one
            </button>
          </div>
        )}

        {files.map((f) => {
          const errs = counts[f.name]?.errors ?? 0;
          const warns = counts[f.name]?.warnings ?? 0;

          if (renaming === f.name) {
            return (
              <div className="namerow" key={f.name}>
                <input
                  autoFocus
                  className="nameinput"
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    setError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitRename(f.name);
                    if (e.key === "Escape") cancel();
                  }}
                />
              </div>
            );
          }

          return (
            <div className={`filerow ${f.name === active ? "active" : ""}`} key={f.name}>
              <button className="file" onClick={() => setActive(f.name)} title={f.name}>
                <FileIcon lang={f.lang} />
                <span className="tree-name">{f.name}</span>
                {errs > 0 ? (
                  <span className="count err">{errs}</span>
                ) : warns > 0 ? (
                  <span className="count warn">{warns}</span>
                ) : null}
              </button>

              <div className="rowactions">
                <button
                  className="iconbtn xs"
                  title="Rename"
                  onClick={() => {
                    setRenaming(f.name);
                    setCreating(false);
                    setDraft(f.name);
                    setError(null);
                  }}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M4 20h4L20 8l-4-4L4 16v4z" />
                  </svg>
                </button>
                <button className="iconbtn xs" title="Duplicate" onClick={() => duplicateFile(f.name)}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="9" y="9" width="11" height="11" rx="2" />
                    <path d="M5 15V5a2 2 0 0 1 2-2h10" />
                  </svg>
                </button>
                <button className="iconbtn xs" title="Download" onClick={() => onExport(f.name)}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 3v12M7 10l5 5 5-5M4 21h16" />
                  </svg>
                </button>
                <button
                  className="iconbtn xs danger"
                  title="Delete"
                  onClick={() => setConfirming(f.name)}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" />
                  </svg>
                </button>
              </div>

              {confirming === f.name && (
                <div className="confirm">
                  <span>Delete {f.name}?</span>
                  <div className="confirm-actions">
                    <button
                      className="tiny danger"
                      onClick={() => {
                        deleteFile(f.name);
                        setConfirming(null);
                      }}
                    >
                      Delete
                    </button>
                    <button className="tiny" onClick={() => setConfirming(null)}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <RepoBrowser />
    </aside>
  );
}
