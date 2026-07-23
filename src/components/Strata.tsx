"use client";
import { useEffect, useRef, useState } from "react";
import type { OnMount, Monaco } from "@monaco-editor/react";
import type { editor as MonacoEditor } from "monaco-editor";
import { useStrata, useProblems, useActiveFile } from "@/lib/store";
import TopBar from "./TopBar";
import FileTree from "./FileTree";
import LayerStack from "./LayerStack";
import EditorPane from "./EditorPane";
import ProblemsPanel from "./ProblemsPanel";
import OutputPanel from "./OutputPanel";
import StatusBar from "./StatusBar";
import SourceControl from "./SourceControl";
import DiffView from "./DiffView";
import { useRepo } from "@/lib/repo-store";
import { useOpenRepoFile } from "@/lib/use-repo-file";

export default function Strata() {
  const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<Monaco | null>(null);

  const active = useStrata((s) => s.active);
  const panel = useStrata((s) => s.panel);
  const repo = useRepo();
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const setPanel = useStrata((s) => s.setPanel);
  const setCursor = useStrata((s) => s.setCursor);
  const problems = useProblems();
  const files = useStrata((s) => s.files);
  const activeFile = useActiveFile();

  useEffect(() => {
    useStrata.persist.rehydrate();
  }, []);

  const saveActiveToRepo = async () => {
    const store = useStrata.getState();
    const f = store.files.find((x) => x.name === store.active);
    if (!f?.repoPath) return;
    setSaving("saving");
    const ok = await useRepo.getState().saveFile(f.repoPath, store.contents[f.name] ?? "");
    setSaving(ok ? "saved" : "error");
    setTimeout(() => setSaving("idle"), 1800);
  };

  const openRepoFile = useOpenRepoFile();

  const gotoLine = (line: number, col = 1) => {
    const ed = editorRef.current;
    if (!ed) return;
    ed.revealLineInCenter(line);
    ed.setPosition({ lineNumber: line, column: col });
    ed.focus();
  };

  const handleMount: OnMount = (ed, monaco) => {
    editorRef.current = ed;
    monacoRef.current = monaco;
    monaco.editor.defineTheme("strata", {
      base: "vs-dark",
      inherit: true,
      rules: [
        { token: "keyword", foreground: "37e0c8" },
        { token: "type", foreground: "8b7bf0" },
        { token: "string", foreground: "9ee6c8" },
        { token: "comment", foreground: "5b6479", fontStyle: "italic" },
        { token: "number", foreground: "ffb454" },
      ],
      colors: {
        "editor.background": "#0f1218",
        "editorLineNumber.foreground": "#3a4258",
        "editorLineNumber.activeForeground": "#8890a6",
        "editor.selectionBackground": "#37e0c833",
        "editor.lineHighlightBackground": "#161a22",
        "editorCursor.foreground": "#37e0c8",
        "editorIndentGuide.background1": "#1d2230",
        "editorGutter.background": "#0f1218",
      },
    });
    monaco.editor.setTheme("strata");
    ed.onDidChangeCursorPosition((e) =>
      setCursor(e.position.lineNumber, e.position.column),
    );
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => setPanel("output"));
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      void saveActiveToRepo();
    });
  };

  // Push diagnostics into Monaco as inline markers whenever they change.
  useEffect(() => {
    const monaco = monacoRef.current;
    const ed = editorRef.current;
    if (!monaco || !ed) return;
    const model = ed.getModel();
    if (!model) return;
    const sevMap = {
      error: monaco.MarkerSeverity.Error,
      warning: monaco.MarkerSeverity.Warning,
      info: monaco.MarkerSeverity.Info,
    };
    const markers = problems.map((p) => {
      const lineLen = (model.getLineContent(Math.min(p.line, model.getLineCount())) || "").length + 1;
      return {
        severity: sevMap[p.severity],
        message: `[${p.code}] ${p.message}`,
        startLineNumber: p.line,
        startColumn: p.col,
        endLineNumber: p.line,
        endColumn: Math.max(p.col + 1, lineLen),
      };
    });
    monaco.editor.setModelMarkers(model, "strata", markers);
  }, [problems, active]);

  const errCount = problems.filter((p) => p.severity === "error").length;

  return (
    <div className="app" role="application" aria-label="Strata DevOps IDE">
      <TopBar />
      <FileTree />
      <section className="editor">
        {files.length === 0 || !activeFile ? (
          <div className="empty-editor">
            <b>No file open</b>
            <span>Create a file or import one from disk to start editing.</span>
          </div>
        ) : (
          <>
            <LayerStack onGoto={(line) => gotoLine(line)} />
            <EditorPane onMount={handleMount} />
            <DiffView />
            {activeFile?.repoPath && (
              <button
                className={`savepill ${saving}`}
                onClick={() => void saveActiveToRepo()}
                title="Save to repository (Ctrl/Cmd+S)"
              >
                {saving === "saving"
                  ? "Saving…"
                  : saving === "saved"
                    ? "Saved"
                    : saving === "error"
                      ? "Save failed"
                      : "Save to repo"}
              </button>
            )}
          </>
        )}
      </section>
      <aside className="panel" aria-label="Diagnostics">
        <div className="ptabs">
          <button
            className={`ptab ${panel === "problems" ? "active" : ""}`}
            onClick={() => setPanel("problems")}
          >
            Problems
            <span className={`n ${errCount ? "err" : ""}`}>{problems.length}</span>
          </button>
          <button
            className={`ptab ${panel === "output" ? "active" : ""}`}
            onClick={() => setPanel("output")}
          >
            Output
          </button>
          <button
            className={`ptab ${panel === "git" ? "active" : ""}`}
            onClick={() => setPanel("git")}
            title="Source control"
          >
            Git
            {repo.status.length > 0 && <span className="n">{repo.status.length}</span>}
          </button>
        </div>
        <div className="pbody">
          {panel === "problems" && <ProblemsPanel onGoto={gotoLine} />}
          {panel === "output" && <OutputPanel />}
          {panel === "git" && <SourceControl onOpenFile={openRepoFile} />}
        </div>
      </aside>
      <StatusBar />
    </div>
  );
}
