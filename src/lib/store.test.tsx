// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useProblems, useAllProblemCounts, useStrata } from "./store";

/*
 * Regression tests for the infinite-render loop: selectors/derived hooks must
 * return referentially stable values when nothing has changed, otherwise
 * Zustand re-renders forever ("Maximum update depth exceeded").
 */
describe("derived state stability", () => {
  it("useProblems returns the same reference across re-renders", () => {
    const { result, rerender } = renderHook(() => useProblems());
    const first = result.current;
    rerender();
    rerender();
    expect(result.current).toBe(first);
  });

  it("useAllProblemCounts returns the same reference across re-renders", () => {
    const { result, rerender } = renderHook(() => useAllProblemCounts());
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });

  it("useProblems recomputes only when the source actually changes", () => {
    const { result } = renderHook(() => useProblems());
    const before = result.current;
    act(() => {
      useStrata.getState().setContent("Dockerfile", "FROM node:20-alpine\n");
    });
    expect(result.current).not.toBe(before);
    expect(result.current.length).toBe(0);
  });

  it("switching files yields that file's diagnostics", () => {
    const { result } = renderHook(() => useProblems());
    act(() => {
      useStrata.getState().setActive("broken.yaml");
    });
    expect(result.current.some((p) => p.code === "YL-TAB")).toBe(true);
  });
});

describe("file operations", () => {
  beforeEach(() => {
    act(() => useStrata.getState().resetWorkspace());
  });

  it("adds a file with template content and focuses it", () => {
    act(() => useStrata.getState().addFile("api.Dockerfile"));
    const s = useStrata.getState();
    expect(s.files.some((f) => f.name === "api.Dockerfile")).toBe(true);
    expect(s.active).toBe("api.Dockerfile");
    expect(s.contents["api.Dockerfile"]).toContain("FROM");
  });

  it("assigns language from the file name", () => {
    act(() => useStrata.getState().addFile("values.yaml"));
    expect(useStrata.getState().files.find((f) => f.name === "values.yaml")?.lang).toBe("yaml");
  });

  it("does not add a duplicate name", () => {
    const before = useStrata.getState().files.length;
    act(() => useStrata.getState().addFile("Dockerfile"));
    expect(useStrata.getState().files.length).toBe(before);
  });

  it("rename moves content and keeps focus", () => {
    const body = useStrata.getState().contents["Dockerfile"];
    act(() => useStrata.getState().setActive("Dockerfile"));
    act(() => useStrata.getState().renameFile("Dockerfile", "web.Dockerfile"));
    const s = useStrata.getState();
    expect(s.contents["web.Dockerfile"]).toBe(body);
    expect(s.contents["Dockerfile"]).toBeUndefined();
    expect(s.active).toBe("web.Dockerfile");
  });

  it("rename re-detects language", () => {
    act(() => useStrata.getState().renameFile("Dockerfile", "config.yaml"));
    expect(useStrata.getState().files.find((f) => f.name === "config.yaml")?.lang).toBe("yaml");
  });

  it("deleting the active file focuses a neighbour", () => {
    act(() => useStrata.getState().setActive("Dockerfile"));
    act(() => useStrata.getState().deleteFile("Dockerfile"));
    const s = useStrata.getState();
    expect(s.files.some((f) => f.name === "Dockerfile")).toBe(false);
    expect(s.contents["Dockerfile"]).toBeUndefined();
    expect(s.active).not.toBe("");
    expect(s.files.some((f) => f.name === s.active)).toBe(true);
  });

  it("deleting every file leaves an empty workspace", () => {
    act(() => {
      const st = useStrata.getState();
      st.files.map((f) => f.name).forEach((n) => useStrata.getState().deleteFile(n));
    });
    const s = useStrata.getState();
    expect(s.files.length).toBe(0);
    expect(s.active).toBe("");
  });

  it("duplicate creates a non-clashing copy with same content", () => {
    act(() => useStrata.getState().duplicateFile("Dockerfile"));
    const s = useStrata.getState();
    expect(s.files.some((f) => f.name === "Dockerfile (2)")).toBe(true);
    expect(s.contents["Dockerfile (2)"]).toBe(s.contents["Dockerfile"]);
  });

  it("imported content is linted like any other file", () => {
    act(() => useStrata.getState().addFile("imported.yaml", "foo: 1\n\tbar: 2\n"));
    act(() => useStrata.getState().setActive("imported.yaml"));
    const { result } = renderHook(() => useProblems());
    expect(result.current.some((p) => p.code === "YL-TAB")).toBe(true);
  });
});
