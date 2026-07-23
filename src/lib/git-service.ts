import "server-only";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import {
  parseStatus,
  safeJoin,
  parseBranchList,
  localNameForRemote,
  isValidBranchRef,
  type GitFileStatus,
} from "./git-core";

const run = promisify(execFile);

const MAX_BUFFER = 10 * 1024 * 1024; // 10 MB, enough for large diffs
const TIMEOUT = 15_000;

/**
 * Run git with an argument array. execFile never spawns a shell, so user input
 * cannot be interpreted as commands. Args are always constructed by us; only
 * validated file paths and user-authored commit messages flow in as values.
 */
async function git(cwd: string, args: string[], timeout = TIMEOUT): Promise<string> {
  const { stdout, stderr } = await run("git", args, {
    cwd,
    maxBuffer: MAX_BUFFER,
    timeout,
    windowsHide: true,
    // Never let git open an interactive credential/editor prompt on the server.
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_EDITOR: "true" },
  });
  // Some porcelain commands (push/pull) report progress on stderr.
  return stdout || stderr || "";
}

const NET_TIMEOUT = 60_000;

export class GitError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function cleanGitError(e: unknown): never {
  const err = e as { stderr?: string; message?: string; code?: string };
  if (err.code === "ENOENT") {
    throw new GitError("git is not installed or not on PATH.", 500);
  }
  const msg = (err.stderr || err.message || "git command failed").trim();
  throw new GitError(msg.split("\n").slice(0, 4).join("\n"));
}

/** Verify the directory exists and resolve its repository root. */
export async function resolveRepo(dir: string): Promise<string> {
  if (typeof dir !== "string" || dir.trim() === "") {
    throw new GitError("Repository path is required.");
  }
  try {
    const stat = await fs.stat(dir);
    if (!stat.isDirectory()) throw new GitError("Path is not a directory.");
  } catch (e) {
    if (e instanceof GitError) throw e;
    throw new GitError(`Path not found: ${dir}`, 404);
  }
  try {
    const root = (await git(dir, ["rev-parse", "--show-toplevel"])).trim();
    if (!root) throw new GitError("Not a git repository.");
    return root;
  } catch (e) {
    if (e instanceof GitError) throw e;
    throw new GitError(`Not a git repository: ${dir}`, 400);
  }
}

export interface RepoInfo {
  root: string;
  branch: string;
  files: string[];
  status: GitFileStatus[];
  remote: string | null;
  ahead: number;
  behind: number;
}

/** Fetch quietly; never fail the caller if the network or auth is unavailable. */
export async function tryFetch(root: string): Promise<void> {
  try {
    await git(root, ["fetch", "--quiet", "--prune"], NET_TIMEOUT);
  } catch {
    // offline, no remote, or credentials unavailable — status still works
  }
}

export async function repoInfo(root: string): Promise<RepoInfo> {
  try {
    const [branchOut, lsOut, statusOut, othersOut] = await Promise.all([
      git(root, ["rev-parse", "--abbrev-ref", "HEAD"]),
      git(root, ["ls-files"]),
      git(root, ["status", "--porcelain=v1", "--untracked-files=all"]),
      git(root, ["ls-files", "--others", "--exclude-standard"]),
    ]);

    const tracked = lsOut.split("\n").filter(Boolean);
    const untracked = othersOut.split("\n").filter(Boolean);
    const files = Array.from(new Set([...tracked, ...untracked])).sort();

    let remote: string | null = null;
    try {
      remote = (await git(root, ["remote", "get-url", "origin"])).trim() || null;
    } catch {
      remote = null;
    }

    let ahead = 0;
    let behind = 0;
    try {
      const counts = (
        await git(root, ["rev-list", "--left-right", "--count", "@{upstream}...HEAD"])
      ).trim();
      const [b, a] = counts.split(/\s+/).map((n) => Number(n) || 0);
      behind = b;
      ahead = a;
    } catch {
      // no upstream configured — fine
    }

    return {
      root,
      branch: branchOut.trim(),
      files,
      status: parseStatus(statusOut),
      remote,
      ahead,
      behind,
    };
  } catch (e) {
    cleanGitError(e);
  }
}

export async function readRepoFile(root: string, file: string): Promise<string> {
  const abs = safeJoin(root, file);
  if (!abs) throw new GitError("Invalid file path.", 403);
  try {
    const buf = await fs.readFile(abs);
    if (buf.includes(0)) throw new GitError("Binary files are not supported.", 415);
    return buf.toString("utf8");
  } catch (e) {
    if (e instanceof GitError) throw e;
    throw new GitError(`Could not read ${file}`, 404);
  }
}

export async function writeRepoFile(
  root: string,
  file: string,
  content: string,
): Promise<void> {
  const abs = safeJoin(root, file);
  if (!abs) throw new GitError("Invalid file path.", 403);
  if (typeof content !== "string") throw new GitError("Content must be a string.");
  await fs.writeFile(abs, content, "utf8");
}

export async function fileDiff(root: string, file: string): Promise<string> {
  const abs = safeJoin(root, file);
  if (!abs) throw new GitError("Invalid file path.", 403);
  try {
    // "--" terminates option parsing so a path can never be read as a flag.
    const unstaged = await git(root, ["diff", "--", file]);
    if (unstaged.trim()) return unstaged;
    const staged = await git(root, ["diff", "--staged", "--", file]);
    if (staged.trim()) return staged;
    return "";
  } catch (e) {
    cleanGitError(e);
  }
}

export async function stageFiles(root: string, files: string[]): Promise<void> {
  const safe = files.map((f) => {
    if (!safeJoin(root, f)) throw new GitError(`Invalid file path: ${f}`, 403);
    return f;
  });
  if (safe.length === 0) return;
  try {
    await git(root, ["add", "--", ...safe]);
  } catch (e) {
    cleanGitError(e);
  }
}

export async function unstageFiles(root: string, files: string[]): Promise<void> {
  const safe = files.map((f) => {
    if (!safeJoin(root, f)) throw new GitError(`Invalid file path: ${f}`, 403);
    return f;
  });
  if (safe.length === 0) return;
  try {
    await git(root, ["restore", "--staged", "--", ...safe]);
  } catch (e) {
    cleanGitError(e);
  }
}

export async function commit(root: string, message: string): Promise<string> {
  const msg = (message ?? "").trim();
  if (!msg) throw new GitError("Commit message cannot be empty.");
  if (msg.length > 2000) throw new GitError("Commit message is too long.");
  try {
    // Passed as a value to -m, never through a shell.
    const out = await git(root, ["commit", "-m", msg]);
    return out.trim();
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string };
    const combined = `${err.stdout ?? ""}${err.stderr ?? ""}`;
    if (/nothing to commit/i.test(combined)) {
      throw new GitError("Nothing staged to commit.");
    }
    cleanGitError(e);
  }
}

export interface BranchList {
  current: string;
  local: string[];
  /** Fully qualified remote refs, e.g. "origin/feature/x". */
  remote: string[];
}

export async function listBranches(root: string): Promise<BranchList> {
  try {
    const [localOut, remoteOut, current] = await Promise.all([
      git(root, ["branch", "--format=%(refname:short)"]),
      git(root, ["branch", "--remotes", "--format=%(refname:short)"]),
      git(root, ["rev-parse", "--abbrev-ref", "HEAD"]),
    ]);
    return {
      current: current.trim(),
      local: parseBranchList(localOut),
      remote: parseBranchList(remoteOut),
    };
  } catch (e) {
    cleanGitError(e);
  }
}

export async function recentLog(
  root: string,
  limit = 10,
): Promise<{ hash: string; subject: string; author: string; date: string }[]> {
  const n = Math.min(Math.max(Number(limit) || 10, 1), 50);
  try {
    const out = await git(root, [
      "log",
      `-${n}`,
      "--format=%h\u001f%s\u001f%an\u001f%ar",
    ]);
    return out
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [hash, subject, author, date] = line.split("\u001f");
        return { hash, subject, author, date };
      });
  } catch (e) {
    cleanGitError(e);
  }
}

/** True when the working tree has uncommitted changes. */
export async function isDirty(root: string): Promise<boolean> {
  const out = await git(root, ["status", "--porcelain=v1"]);
  return out.trim() !== "";
}

export async function fetchRemote(root: string): Promise<string> {
  try {
    return await git(root, ["fetch", "--all", "--prune"], NET_TIMEOUT);
  } catch (e) {
    cleanGitError(e);
  }
}

export type PullMode = "ff" | "rebase" | "merge";

export async function pull(root: string, mode: PullMode = "ff"): Promise<string> {
  const args =
    mode === "rebase"
      ? ["pull", "--rebase"]
      : mode === "merge"
        ? ["pull", "--no-rebase"]
        : ["pull", "--ff-only"];
  try {
    return await git(root, args, NET_TIMEOUT);
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string };
    const combined = `${err.stdout ?? ""}${err.stderr ?? ""}`;
    if (/not possible to fast-forward|diverging/i.test(combined)) {
      throw new GitError(
        "DIVERGED: local and remote have both moved on. Choose rebase " +
          "(replay your commits on top) or merge (create a merge commit).",
      );
    }
    if (/conflict/i.test(combined)) {
      throw new GitError(
        "Merge conflicts — resolve them in your git client, then refresh.",
      );
    }
    if (/no tracking information|no such ref/i.test(combined)) {
      throw new GitError("This branch has no upstream to pull from.");
    }
    cleanGitError(e);
  }
}

export async function push(root: string): Promise<string> {
  const branch = (await git(root, ["rev-parse", "--abbrev-ref", "HEAD"])).trim();
  try {
    // Set the upstream automatically the first time a branch is pushed.
    const hasUpstream = await git(root, ["rev-parse", "--abbrev-ref", "@{upstream}"])
      .then(() => true)
      .catch(() => false);
    const args = hasUpstream ? ["push"] : ["push", "--set-upstream", "origin", branch];
    return await git(root, args, NET_TIMEOUT);
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string };
    const combined = `${err.stdout ?? ""}${err.stderr ?? ""}`;
    if (/could not read Username|Authentication failed|terminal prompts disabled/i.test(combined)) {
      throw new GitError(
        "Push needs credentials that are not available to the server. " +
          "Configure a credential helper (or an SSH remote) and try again.",
      );
    }
    if (/non-fast-forward|rejected/i.test(combined)) {
      throw new GitError("Push rejected — pull the remote changes first.");
    }
    if (/no configured push destination|does not appear to be a git repo/i.test(combined)) {
      throw new GitError("No remote configured for this repository.");
    }
    cleanGitError(e);
  }
}

export async function checkoutBranch(root: string, ref: string): Promise<string> {
  if (!isValidBranchRef(ref)) throw new GitError("Invalid branch name.");
  if (await isDirty(root)) {
    throw new GitError(
      "You have uncommitted changes. Commit or stash them before switching branches.",
    );
  }

  const { local, remote } = await listBranches(root);

  // Plain local branch.
  if (local.includes(ref)) {
    try {
      return await git(root, ["checkout", ref]);
    } catch (e) {
      cleanGitError(e);
    }
  }

  // Remote ref such as "origin/feature/x".
  if (remote.includes(ref)) {
    const localName = localNameForRemote(ref);
    try {
      if (local.includes(localName)) {
        // A local branch already exists for it — just switch.
        return await git(root, ["checkout", localName]);
      }
      const out = await git(root, ["checkout", "-b", localName, "--track", ref]);
      return out || `Created local branch '${localName}' tracking '${ref}'.`;
    } catch (e) {
      const err = e as { stderr?: string };
      if (/already exists/i.test(err.stderr ?? "")) {
        throw new GitError(
          `A local branch named "${localName}" already exists but does not track ${ref}.`,
        );
      }
      cleanGitError(e);
    }
  }

  throw new GitError(`Branch "${ref}" not found. Fetch first if it is new on the remote.`);
}

export async function createBranch(root: string, branch: string): Promise<string> {
  if (!isValidBranchRef(branch)) {
    throw new GitError(
      "Invalid branch name. Use letters, digits, dot, dash, slash or underscore.",
    );
  }
  try {
    return await git(root, ["checkout", "-b", branch]);
  } catch (e) {
    const err = e as { stderr?: string };
    if (/already exists/i.test(err.stderr ?? "")) {
      throw new GitError(`Branch "${branch}" already exists.`);
    }
    cleanGitError(e);
  }
}
