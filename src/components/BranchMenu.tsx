"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRepo } from "@/lib/repo-store";
import { localNameForRemote } from "@/lib/git-core";

export default function BranchMenu() {
  const branch = useRepo((s) => s.branch);
  const branches = useRepo((s) => s.branches);
  const checkout = useRepo((s) => s.checkout);
  const createBranch = useRepo((s) => s.createBranch);
  const loadBranches = useRepo((s) => s.loadBranches);
  const fetchRemote = useRepo((s) => s.fetch);
  const busy = useRepo((s) => s.busy);

  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    void loadBranches();
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        setCreating(false);
      }
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, loadBranches]);

  const localSet = useMemo(() => new Set(branches.local), [branches.local]);

  const { locals, remotes } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (v: string) => !q || v.toLowerCase().includes(q);
    return {
      locals: branches.local.filter(match),
      // Hide remote refs that already have a local branch of the same name;
      // switching to those is the local entry's job.
      remotes: branches.remote
        .filter((r) => !localSet.has(localNameForRemote(r)))
        .filter(match),
    };
  }, [branches, query, localSet]);

  const pick = async (ref: string) => {
    if (ref === branch) return setOpen(false);
    const ok = await checkout(ref);
    if (ok) {
      setOpen(false);
      setQuery("");
    }
  };

  return (
    <div className="branchmenu" ref={wrapRef}>
      <button
        className="branchbtn"
        onClick={() => setOpen((o) => !o)}
        disabled={busy === "checkout"}
        title="Switch branch"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="6" cy="6" r="2" />
          <circle cx="6" cy="18" r="2" />
          <circle cx="18" cy="8" r="2" />
          <path d="M6 8v8M8 6h6a4 4 0 0 1 4 4v0" />
        </svg>
        <b>{busy === "checkout" ? "Switching…" : branch}</b>
        <svg className="caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="branchpop" role="menu">
          <div className="branchsearch">
            <input
              autoFocus
              className="nameinput"
              placeholder="Find a branch…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button
              className="iconbtn xs"
              title="Fetch remote branches"
              disabled={!!busy}
              onClick={async () => {
                await fetchRemote();
                await loadBranches();
              }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 12a9 9 0 1 1-3-6.7M21 3v6h-6" />
              </svg>
            </button>
          </div>

          <div className="branchlist">
            <div className="branchpop-head">Local</div>
            {locals.length === 0 && <div className="tree-empty small">No matches.</div>}
            {locals.map((b) => (
              <button
                key={b}
                className={`branchitem ${b === branch ? "current" : ""}`}
                onClick={() => void pick(b)}
              >
                <span className="tick">{b === branch ? "✓" : ""}</span>
                {b}
              </button>
            ))}

            <div className="branchpop-head">
              Remote
              {remotes.length > 0 && <span className="hintlabel">creates a tracking branch</span>}
            </div>
            {remotes.length === 0 ? (
              <div className="tree-empty small">
                {branches.remote.length === 0
                  ? "No remote branches. Try fetching."
                  : "All remote branches exist locally."}
              </div>
            ) : (
              remotes.map((r) => (
                <button key={r} className="branchitem remote" onClick={() => void pick(r)}>
                  <span className="tick">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M18 10h-1.3A5 5 0 0 0 7 8.6 4 4 0 0 0 6 16h12a3 3 0 0 0 0-6z" />
                    </svg>
                  </span>
                  {r}
                </button>
              ))
            )}
          </div>

          {creating ? (
            <div className="branchcreate">
              <input
                autoFocus
                className="nameinput"
                placeholder="new-branch-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={async (e) => {
                  if (e.key === "Enter" && name.trim()) {
                    const ok = await createBranch(name.trim());
                    if (ok) {
                      setName("");
                      setCreating(false);
                      setOpen(false);
                    }
                  }
                  if (e.key === "Escape") setCreating(false);
                }}
              />
            </div>
          ) : (
            <button className="branchitem newbranch" onClick={() => setCreating(true)}>
              <span className="tick">+</span> Create new branch…
            </button>
          )}
        </div>
      )}
    </div>
  );
}
