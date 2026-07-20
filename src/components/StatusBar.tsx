"use client";
import { useStrata } from "@/lib/store";

export default function StatusBar() {
  const file = useStrata((s) => s.activeFile());
  const cursor = useStrata((s) => s.cursor);
  const problems = useStrata((s) => s.problems());
  const errs = problems.filter((p) => p.severity === "error").length;
  const warns = problems.filter((p) => p.severity === "warning").length;

  return (
    <footer className="status">
      <span className="s">
        <span className="pill">{file.lang === "dockerfile" ? "Dockerfile" : "YAML"}</span>
      </span>
      <span className="s">
        Ln {cursor.line}, Col {cursor.col}
      </span>
      <span className="s push">
        <span className="e">
          {errs} {errs === 1 ? "error" : "errors"}
        </span>
      </span>
      <span className="s">
        <span className="w">
          {warns} {warns === 1 ? "warning" : "warnings"}
        </span>
      </span>
      <span className="s">
        <span className="pill">UTF-8</span>
      </span>
    </footer>
  );
}
