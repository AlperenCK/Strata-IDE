"use client";
import Editor, { type OnMount } from "@monaco-editor/react";
import { useStrata, useActiveFile, useSource } from "@/lib/store";

export default function EditorPane({ onMount }: { onMount: OnMount }) {
  const file = useActiveFile();
  const source = useSource();
  const setContent = useStrata((s) => s.setContent);
  const active = useStrata((s) => s.active);
  const wrap = useStrata((s) => s.wrap);

  if (!file) return <div className="monaco-host" />;

  return (
    <div className="monaco-host">
      <Editor
        path={active}
        language={file.lang}
        value={source}
        onMount={onMount}
        onChange={(val) => setContent(active, val ?? "")}
        loading={<div className="editor-loading">Loading editor…</div>}
        options={{
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 13,
          lineHeight: 20,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          wordWrap: wrap ? "on" : "off",
          wrappingIndent: "indent",
          renderWhitespace: "selection",
          smoothScrolling: true,
          padding: { top: 12 },
          automaticLayout: true,
          tabSize: 2,
          scrollbar: { verticalScrollbarSize: 9, horizontalScrollbarSize: 9 },
        }}
        theme="strata"
      />
    </div>
  );
}
