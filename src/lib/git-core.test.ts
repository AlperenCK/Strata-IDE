import { describe, it, expect } from "vitest";
import path from "node:path";
import { parseStatus, safeJoin, isRelevantFile, parseBranchList, localNameForRemote, isValidBranchRef } from "./git-core";

describe("parseStatus", () => {
  it("parses modified worktree file", () => {
    const r = parseStatus(" M src/app.ts\n");
    expect(r[0]).toMatchObject({ file: "src/app.ts", staged: "unchanged", unstaged: "modified" });
  });
  it("parses staged addition", () => {
    const r = parseStatus("A  new.yml\n");
    expect(r[0]).toMatchObject({ file: "new.yml", staged: "added", unstaged: "unchanged" });
  });
  it("parses untracked", () => {
    const r = parseStatus("?? scratch.yaml\n");
    expect(r[0]).toMatchObject({ file: "scratch.yaml", staged: "untracked" });
  });
  it("parses staged+unstaged modification", () => {
    const r = parseStatus("MM Dockerfile\n");
    expect(r[0]).toMatchObject({ staged: "modified", unstaged: "modified" });
  });
  it("parses renames with the previous path", () => {
    const r = parseStatus("R  old.yml -> new.yml\n");
    expect(r[0]).toMatchObject({ file: "new.yml", from: "old.yml", staged: "renamed" });
  });
  it("unquotes paths with spaces", () => {
    const r = parseStatus('?? "my config.yaml"\n');
    expect(r[0].file).toBe("my config.yaml");
  });
  it("ignores blank lines", () => expect(parseStatus("\n\n").length).toBe(0));
  it("parses deletions", () => {
    const r = parseStatus(" D gone.yml\n");
    expect(r[0].unstaged).toBe("deleted");
  });
});

describe("safeJoin", () => {
  const root = path.resolve("/repo");
  it("allows a normal relative path", () =>
    expect(safeJoin(root, "src/a.yml")).toBe(path.resolve(root, "src/a.yml")));
  it("blocks parent traversal", () => expect(safeJoin(root, "../../etc/passwd")).toBeNull());
  it("blocks sneaky traversal inside the path", () =>
    expect(safeJoin(root, "src/../../outside.yml")).toBeNull());
  it("blocks absolute paths outside the repo", () =>
    expect(safeJoin(root, path.resolve("/etc/passwd"))).toBeNull());
  it("blocks the .git directory", () => expect(safeJoin(root, ".git/config")).toBeNull());
  it("blocks empty input", () => expect(safeJoin(root, "  ")).toBeNull());
  it("blocks null bytes", () => expect(safeJoin(root, "a\0b.yml")).toBeNull());
  it("blocks the root itself", () => expect(safeJoin(root, ".")).toBeNull());
});

describe("isRelevantFile", () => {
  it("matches Dockerfile", () => expect(isRelevantFile("app/Dockerfile")).toBe(true));
  it("matches Dockerfile.prod", () => expect(isRelevantFile("Dockerfile.prod")).toBe(true));
  it("matches yaml/yml", () => {
    expect(isRelevantFile("k8s/deploy.yaml")).toBe(true);
    expect(isRelevantFile("compose.yml")).toBe(true);
  });
  it("skips unrelated files", () => expect(isRelevantFile("src/index.ts")).toBe(false));
});

describe("parseBranchList", () => {
  it("keeps plain branch names", () =>
    expect(parseBranchList("main\nfeature/x\n")).toEqual(["main", "feature/x"]));
  it("drops the origin/HEAD pointer", () =>
    expect(parseBranchList("origin/HEAD -> origin/main\norigin/main\n")).toEqual([
      "origin/main",
    ]));
  it("drops blank lines", () => expect(parseBranchList("\n\nmain\n")).toEqual(["main"]));
});

describe("localNameForRemote", () => {
  it("strips the remote prefix", () =>
    expect(localNameForRemote("origin/feature/x")).toBe("feature/x"));
  it("handles single-segment refs", () =>
    expect(localNameForRemote("main")).toBe("main"));
});

describe("isValidBranchRef", () => {
  it("accepts normal names", () => expect(isValidBranchRef("feature/new-lint")).toBe(true));
  it("rejects shell metacharacters", () =>
    expect(isValidBranchRef("main; rm -rf /")).toBe(false));
  it("rejects option-like refs", () => expect(isValidBranchRef("--force")).toBe(false));
  it("rejects traversal", () => expect(isValidBranchRef("a/../b")).toBe(false));
  it("rejects empty", () => expect(isValidBranchRef("")).toBe(false));
});
