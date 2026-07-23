"use client";
import { useState } from "react";
import { useRepo } from "@/lib/repo-store";
import { isRelevantFile } from "@/lib/git-core";
import type { GitFileStatus } from "@/lib/git-core";
import BranchMenu from "./BranchMenu";

function badge(s: GitFileStatus): { label: string; cls: string } {
  const code = s.staged !== "unchanged" ? s.staged : s.unstaged;
  switch (code) {
    case "modified": return { label: "M", cls: "m" };
    case "added": return { label: "A", cls: "a" };
    case "deleted": return { label: "D", cls: "d" };
    case "renamed": return { label: "R", cls: "a" };
    case "untracked": return { label: "U", cls: "u" };
    case "conflicted": return { label: "!", cls: "d" };
    default: return { label: "", cls: "" };
  }
}

export default function SourceControl({
  onOpenFile,
}: {
  onOpenFile: (file: string) => void;
}) {
  const repo = useRepo();
  const [path, setPath] = useState("");
  const [message, setMessage] = useState("");
  const [onlyRelevant, setOnlyRelevant] = useState(false);

  if (!repo.root) {
    return (
      <div className="sc">
        <div className="sc-intro">
          <b>Open a repository</b>
          <p>
            Point Strata at a local git repo to browse, edit and commit its
            Dockerfiles and YAML.
          </p>
        </div>
        <input
          className="nameinput"
          placeholder="/path/to/repo  or  Z:\Github\my-repo"
          value={path}
          onChange={(e) => setPath(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && repo.open(path)}
        />
        <button
          className="run full"
          onClick={() => repo.open(path)}
          disabled={repo.loading || !path.trim()}
        >
          {repo.loading ? "Opening…" : "Open repository"}
        </button>
        {repo.error && <div className="nameerr">{repo.error}</div>}
      </div>
    );
  }

  const staged = repo.status.filter(
    (s) => s.staged !== "unchanged" && s.staged !== "untracked",
  );
  const changed = repo.status.filter(
    (s) => s.unstaged !== "unchanged" || s.staged === "untracked",
  );

  const visible = (list: GitFileStatus[]) =>
    onlyRelevant ? list.filter((s) => isRelevantFile(s.file)) : list;

  const row = (s: GitFileStatus, isStaged: boolean) => {
    const b = badge(s);
    return (
      <div className="screw" key={(isStaged ? "s:" : "u:") + s.file}>
        <button className="scfile" onClick={() => onOpenFile(s.file)} title={s.file}>
          <span className={`gbadge ${b.cls}`}>{b.label}</span>
          <span className="scname">{s.file}</span>
        </button>
        <div className="rowactions always">
          <button className="iconbtn xs" title="View diff" onClick={() => repo.showDiff(s.file)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 3v18M15 3v18M3 9h18M3 15h18" />
            </svg>
          </button>
          <button
            className="iconbtn xs"
            title={isStaged ? "Unstage" : "Stage"}
            onClick={() => (isStaged ? repo.unstage([s.file]) : repo.stage([s.file]))}
          >
            {isStaged ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M5 12h14" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20 6L9 17l-5-5" />
              </svg>
            )}
          </button>
        </div>
      </div>
    );
  };

  const netBusy = !!repo.busy;

  return (
    <div className="sc">
      <div className="sc-repo">
        <div className="sc-branchrow">
          <BranchMenu />
          <button className="iconbtn xs" title="Refresh status" onClick={() => repo.refresh()}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 12a9 9 0 1 1-3-6.7M21 3v6h-6" />
            </svg>
          </button>
          <button className="iconbtn xs" title="Close repository" onClick={() => repo.close()}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="synctools">
          <button
            className="syncbtn primary"
            onClick={() => void repo.sync()}
            disabled={netBusy || !repo.remote}
            title={repo.remote ? "Pull, then push" : "No remote configured"}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 12a9 9 0 1 1-3-6.7M21 3v6h-6" />
            </svg>
            {repo.busy === "sync" ? "Syncing…" : "Sync"}
            {(repo.ahead > 0 || repo.behind > 0) && (
              <span className="syncpill">
                {repo.behind > 0 ? `↓${repo.behind}` : ""}
                {repo.ahead > 0 ? ` ↑${repo.ahead}` : ""}
              </span>
            )}
          </button>
          <button
            className="syncbtn"
            onClick={() => void repo.pull()}
            disabled={netBusy || !repo.remote}
            title="Pull (fast-forward only)"
          >
            {repo.busy === "pull" ? "…" : "Pull"}
          </button>
          <button
            className="syncbtn"
            onClick={() => void repo.push()}
            disabled={netBusy || !repo.remote}
            title="Push"
          >
            {repo.busy === "push" ? "…" : "Push"}
          </button>
          <button
            className="syncbtn"
            onClick={() => void repo.fetch()}
            disabled={netBusy || !repo.remote}
            title="Fetch from remote"
          >
            {repo.busy === "fetch" ? "…" : "Fetch"}
          </button>
        </div>

        <div className="sc-root" title={repo.root}>{repo.root}</div>
        {!repo.remote && (
          <div className="sc-hint">No remote configured — sync is disabled.</div>
        )}
      </div>

      {repo.error && (
        <div className="nameerr dismissible">
          <span onClick={() => repo.clearNotice()}>
            {repo.error.replace(/^DIVERGED: /, "")}
          </span>
          {repo.error.startsWith("DIVERGED") && (
            <div className="synctools">
              <button className="syncbtn" disabled={netBusy} onClick={() => void repo.sync("rebase")}>
                Sync with rebase
              </button>
              <button className="syncbtn" disabled={netBusy} onClick={() => void repo.sync("merge")}>
                Sync with merge
              </button>
            </div>
          )}
        </div>
      )}
      {repo.notice && (
        <div className="sc-ok" onClick={() => repo.clearNotice()}>
          {repo.notice}
        </div>
      )}
      {repo.lastCommit && <div className="sc-ok">{repo.lastCommit.split("\n")[0]}</div>}

      <textarea
        className="commitbox"
        placeholder="Commit message"
        rows={2}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
      />
      <button
        className="run full"
        disabled={netBusy || staged.length === 0 || !message.trim()}
        onClick={async () => {
          const ok = await repo.commit(message);
          if (ok) setMessage("");
        }}
      >
        {repo.busy === "commit" ? "Committing…" : `Commit${staged.length ? ` (${staged.length})` : ""}`}
      </button>

      <label className="filtertoggle">
        <input
          type="checkbox"
          checked={onlyRelevant}
          onChange={(e) => setOnlyRelevant(e.target.checked)}
        />
        Only Dockerfiles &amp; YAML
      </label>

      {staged.length > 0 && (
        <>
          <div className="osec">
            Staged ({visible(staged).length})
            <button
              className="linkbtn inline"
              onClick={() => repo.unstage(staged.map((s) => s.file))}
            >
              unstage all
            </button>
          </div>
          {visible(staged).map((s) => row(s, true))}
        </>
      )}

      <div className="osec">
        Changes ({visible(changed).length})
        {changed.length > 0 && (
          <button
            className="linkbtn inline"
            onClick={() => repo.stage(changed.map((s) => s.file))}
          >
            stage all
          </button>
        )}
      </div>
      {changed.length === 0 ? (
        <div className="tree-empty">Working tree clean.</div>
      ) : (
        visible(changed).map((s) => row(s, false))
      )}
    </div>
  );
}
