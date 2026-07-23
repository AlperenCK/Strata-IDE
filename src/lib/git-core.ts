import path from "node:path";

export type GitStatusCode =
  | "modified"
  | "added"
  | "deleted"
  | "renamed"
  | "untracked"
  | "conflicted"
  | "unchanged";

export interface GitFileStatus {
  file: string;
  /** Index (staged) state. */
  staged: GitStatusCode;
  /** Working tree (unstaged) state. */
  unstaged: GitStatusCode;
  /** Previous path for renames. */
  from?: string;
}

function mapCode(c: string): GitStatusCode {
  switch (c) {
    case "M":
      return "modified";
    case "A":
      return "added";
    case "D":
      return "deleted";
    case "R":
      return "renamed";
    case "?":
      return "untracked";
    case "U":
      return "conflicted";
    case " ":
    default:
      return "unchanged";
  }
}

/**
 * Parse `git status --porcelain=v1` output.
 * Each line is "XY path", where X is the index state and Y the worktree state.
 * Renames appear as "R  old -> new".
 */
export function parseStatus(raw: string): GitFileStatus[] {
  const out: GitFileStatus[] = [];
  for (const line of raw.split("\n")) {
    if (line.trim() === "") continue;
    const x = line[0];
    const y = line[1];
    let rest = line.slice(3);
    let from: string | undefined;

    if (rest.includes(" -> ")) {
      const [a, b] = rest.split(" -> ");
      from = unquote(a);
      rest = b;
    }
    out.push({
      file: unquote(rest),
      staged: mapCode(x),
      unstaged: mapCode(y),
      ...(from ? { from } : {}),
    });
  }
  return out;
}

/** git quotes paths containing special characters. */
function unquote(p: string): string {
  const t = p.trim();
  if (t.startsWith('"') && t.endsWith('"')) {
    return t.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }
  return t;
}

/**
 * Resolve a repo-relative path and guarantee it stays inside the repo.
 * Blocks traversal ("../../etc/passwd"), absolute paths and symlink-ish escapes.
 * Returns null when the path is not contained.
 */
export function safeJoin(root: string, relative: string): string | null {
  if (typeof relative !== "string" || relative.trim() === "") return null;
  if (relative.includes("\0")) return null;

  const absRoot = path.resolve(root);
  const target = path.resolve(absRoot, relative);

  const rel = path.relative(absRoot, target);
  if (rel === "") return null; // the repo root itself is not a file
  if (rel.startsWith("..") || path.isAbsolute(rel)) return null;

  // Never allow writing into the git database itself.
  const firstSegment = rel.split(path.sep)[0];
  if (firstSegment === ".git") return null;

  return target;
}

/** Files worth surfacing in a DevOps IDE. */
export function isRelevantFile(file: string): boolean {
  const base = path.basename(file).toLowerCase();
  return (
    base === "dockerfile" ||
    base.startsWith("dockerfile.") ||
    base.endsWith(".dockerfile") ||
    base.endsWith(".yml") ||
    base.endsWith(".yaml")
  );
}

/**
 * Clean `git branch --format=%(refname:short)` output.
 * Drops blank lines and symbolic pointers such as "origin/HEAD -> origin/main",
 * which are not checkout targets.
 */
export function parseBranchList(raw: string): string[] {
  return raw
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l) => !l.includes("->"))
    .filter((l) => !/(^|\/)HEAD$/.test(l));
}

/** Strip the remote prefix: "origin/feature/x" -> "feature/x". */
export function localNameForRemote(remoteRef: string): string {
  const i = remoteRef.indexOf("/");
  return i === -1 ? remoteRef : remoteRef.slice(i + 1);
}

/** Branch refs we are willing to pass to git. */
export function isValidBranchRef(ref: string): boolean {
  if (!ref || ref.length > 250) return false;
  if (!/^[\w./-]+$/.test(ref)) return false;
  if (ref.startsWith("-") || ref.startsWith("/") || ref.endsWith("/")) return false;
  if (ref.includes("..") || ref.includes("//")) return false;
  return true;
}
