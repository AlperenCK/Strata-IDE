import { load as yamlLoad, JSON_SCHEMA } from "js-yaml";
import type {
  Problem,
  Severity,
  Lang,
  DockerStage,
  DockerCompileResult,
  YamlCompileResult,
  ComposeService,
} from "./types";

const DOCKER_INSTRUCTIONS = new Set([
  "FROM", "RUN", "CMD", "LABEL", "MAINTAINER", "EXPOSE", "ENV", "ADD", "COPY",
  "ENTRYPOINT", "VOLUME", "USER", "WORKDIR", "ARG", "ONBUILD", "STOPSIGNAL",
  "HEALTHCHECK", "SHELL",
]);
const LAYER_INSTRUCTIONS = new Set(["RUN", "COPY", "ADD"]);

function mk(line: number, col: number, severity: Severity, code: string, message: string): Problem {
  return { line, col: col || 1, severity, code, message };
}

interface LogicalLine { line: number; text: string; }

export function logicalDockerLines(src: string): LogicalLine[] {
  const raw = src.replace(/\r\n?/g, "\n").split("\n");
  const out: LogicalLine[] = [];
  let buf: LogicalLine | null = null;
  for (let i = 0; i < raw.length; i++) {
    const stripped = raw[i].replace(/\s+$/, "");
    if (buf === null) buf = { line: i + 1, text: stripped };
    else buf.text += "\n" + stripped;
    if (/\\$/.test(stripped)) buf.text = buf.text.replace(/\\$/, " ");
    else { out.push(buf); buf = null; }
  }
  if (buf) out.push(buf);
  return out;
}

export function lintDockerfile(src: string): Problem[] {
  const problems: Problem[] = [];
  const logical = logicalDockerLines(src);
  let sawInstruction = false;
  let sawFrom = false;
  let lastUser: string | null = null;

  for (const unit of logical) {
    const firstLine = unit.text.split("\n")[0];
    const trimmed = firstLine.trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;

    const m = trimmed.match(/^(\S+)\s*(.*)$/);
    const instr = (m ? m[1] : "").toUpperCase();
    const full = unit.text.replace(/\n/g, " ").trim();
    const argsFull = full.slice(instr.length).trim();

    if (!DOCKER_INSTRUCTIONS.has(instr)) {
      problems.push(mk(unit.line, 1, "error", "DL1000",
        `Unknown instruction "${m ? m[1] : trimmed}".`));
      sawInstruction = true;
      continue;
    }

    if (!sawInstruction && instr !== "FROM" && instr !== "ARG") {
      problems.push(mk(unit.line, 1, "error", "DL3061",
        "The first instruction must be FROM or ARG."));
    }
    sawInstruction = true;

    switch (instr) {
      case "FROM": {
        sawFrom = true;
        lastUser = null;
        const image = argsFull.split(/\s+/)[0] || "";
        const namePart = image.split("@")[0];
        if (image.includes("@sha256:")) break;
        if (!namePart.includes(":") && !/^\$/.test(namePart)) {
          problems.push(mk(unit.line, 1, "warning", "DL3006",
            "Always tag the base image with an explicit version."));
        } else if (/:latest\b/.test(namePart)) {
          problems.push(mk(unit.line, 1, "warning", "DL3007",
            "Using latest is prone to errors; pin an explicit version."));
        }
        break;
      }
      case "MAINTAINER":
        problems.push(mk(unit.line, 1, "warning", "DL4000",
          "MAINTAINER is deprecated; use a LABEL instead."));
        break;
      case "ADD":
        if (!/^https?:\/\//i.test(argsFull) && !/\.(tar|gz|tgz|bz2|xz|zip)(\s|$)/i.test(argsFull)) {
          problems.push(mk(unit.line, 1, "warning", "DL3020",
            "Use COPY instead of ADD for files and folders."));
        }
        break;
      case "WORKDIR":
        if (argsFull && !argsFull.startsWith("/") && !/^\$/.test(argsFull)) {
          problems.push(mk(unit.line, 1, "warning", "DL3000", "Use absolute WORKDIR paths."));
        }
        break;
      case "USER":
        lastUser = argsFull.trim();
        break;
      case "CMD":
      case "ENTRYPOINT":
        if (argsFull && !argsFull.trim().startsWith("[")) {
          problems.push(mk(unit.line, 1, "info", "DL3025",
            `Use JSON (exec) form for ${instr}: ${instr} ["cmd", "arg"].`));
        }
        break;
      case "RUN": {
        const body = argsFull;
        if (/\bapt-get\s+install\b/.test(body) && !/--no-install-recommends/.test(body)) {
          problems.push(mk(unit.line, 1, "info", "DL3015",
            "Avoid extra packages: add --no-install-recommends."));
        }
        if (/\bapt-get\s+update\b/.test(body) && !/rm\s+-rf\s+\/var\/lib\/apt\/lists/.test(body)) {
          problems.push(mk(unit.line, 1, "warning", "DL3009",
            "Delete the apt-get lists after installing (rm -rf /var/lib/apt/lists/*)."));
        }
        if (/(^|&&|;|\s)cd\s+\//.test(" " + body)) {
          problems.push(mk(unit.line, 1, "info", "DL3003",
            "Use WORKDIR to change directory instead of RUN cd."));
        }
        break;
      }
      case "EXPOSE": {
        for (const tok of argsFull.split(/\s+/).filter(Boolean)) {
          const port = tok.split("/")[0];
          const n = Number(port);
          if (!/^\$/.test(port) && (!Number.isInteger(n) || n < 1 || n > 65535)) {
            problems.push(mk(unit.line, 1, "error", "DL3011",
              `Invalid port "${tok}" in EXPOSE (1-65535).`));
          }
        }
        break;
      }
    }
  }

  if (!sawFrom && logical.some((u) => u.text.trim() && !u.text.trim().startsWith("#"))) {
    problems.push(mk(1, 1, "error", "DL3060", "No FROM instruction found."));
  }
  if (lastUser !== null && /^root$/i.test(lastUser)) {
    problems.push(mk(1, 1, "warning", "DL3002", "Last USER is root; run as a non-root user."));
  }
  return problems.sort((a, b) => a.line - b.line || a.col - b.col);
}

export function compileDockerfile(src: string): DockerCompileResult {
  const logical = logicalDockerLines(src);
  const stages: DockerStage[] = [];
  let cur: DockerStage | null = null;
  let layers = 0;
  const exposed: string[] = [];
  let entrypoint: string | null = null;
  let cmd: string | null = null;

  for (const unit of logical) {
    const trimmed = unit.text.split("\n")[0].trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const m = trimmed.match(/^(\S+)\s*(.*)$/);
    if (!m) continue;
    const instr = m[1].toUpperCase();
    const argsFull = unit.text.replace(/\n/g, " ").slice(m[1].length).trim();

    if (instr === "FROM") {
      const parts = argsFull.split(/\s+/);
      const asIdx = parts.findIndex((p) => p.toLowerCase() === "as");
      cur = {
        image: parts[0] || "",
        name: asIdx >= 0 ? parts[asIdx + 1] : null,
        layers: 0, startLine: unit.line, instructions: 0,
      };
      stages.push(cur);
    }
    if (cur) {
      cur.instructions++;
      if (LAYER_INSTRUCTIONS.has(instr)) { cur.layers++; layers++; }
    }
    if (instr === "EXPOSE") argsFull.split(/\s+/).filter(Boolean).forEach((p) => exposed.push(p));
    if (instr === "ENTRYPOINT") entrypoint = argsFull;
    if (instr === "CMD") cmd = argsFull;
  }
  return {
    kind: "dockerfile",
    ok: stages.length > 0,
    stages,
    totalStages: stages.length,
    totalLayers: layers,
    finalBase: stages.length ? stages[stages.length - 1].image : null,
    exposed, entrypoint, cmd,
  };
}

interface YamlMark { line?: number; column?: number; }
interface YamlErr { mark?: YamlMark; reason?: string; message?: string; }

export function lintYaml(src: string): { problems: Problem[]; parsed: unknown } {
  const problems: Problem[] = [];
  const lines = src.replace(/\r\n?/g, "\n").split("\n");

  lines.forEach((text, idx) => {
    const ln = idx + 1;
    if (/[ \t]+$/.test(text)) {
      problems.push(mk(ln, text.replace(/[ \t]+$/, "").length + 1, "warning", "YL-TRAIL", "Trailing whitespace."));
    }
    const indentTab = text.match(/^( *)\t/);
    if (indentTab) {
      problems.push(mk(ln, indentTab[1].length + 1, "error", "YL-TAB", "Tabs are not allowed for indentation in YAML."));
    }
    if (text.length > 120) {
      problems.push(mk(ln, 121, "info", "YL-LONG", `Line too long (${text.length} > 120).`));
    }
    const indent = (text.match(/^ */) || [""])[0].length;
    if (indent % 2 !== 0 && text.trim() !== "") {
      problems.push(mk(ln, 1, "info", "YL-INDENT", "Indentation is not a multiple of 2 spaces."));
    }
  });

  let parsed: unknown;
  try {
    parsed = yamlLoad(src, { schema: JSON_SCHEMA });
  } catch (e) {
    const err = e as YamlErr;
    const mark = err.mark || {};
    problems.push(mk((mark.line || 0) + 1, (mark.column || 0) + 1, "error", "YL-SYNTAX",
      err.reason || err.message || "YAML syntax error"));
  }

  return { problems: problems.sort((a, b) => a.line - b.line || a.col - b.col), parsed };
}

export function compileYaml(src: string): YamlCompileResult {
  const { problems, parsed } = lintYaml(src);
  const hasError = problems.some((p) => p.severity === "error");
  if (hasError || parsed === undefined) {
    return { kind: "yaml", ok: false, docType: "unknown", problems };
  }
  const obj = (parsed || {}) as Record<string, unknown>;

  if (obj && typeof obj === "object" && obj.services) {
    const svc = obj.services as Record<string, Record<string, unknown>>;
    const services: ComposeService[] = Object.keys(svc).map((name) => {
      const s = svc[name] || {};
      return {
        name,
        image: (s.image as string) || (s.build ? "(build)" : "(none)"),
        ports: (s.ports as unknown[]) || [],
        depends_on: (s.depends_on as unknown[]) || [],
      };
    });
    return {
      kind: "yaml", ok: true, docType: "docker-compose",
      summary: {
        services,
        volumes: Object.keys((obj.volumes as object) || {}),
        networks: Object.keys((obj.networks as object) || {}),
      },
      parsed: obj,
    };
  }
  if (obj && obj.apiVersion && obj.kind) {
    const meta = (obj.metadata as Record<string, unknown>) || undefined;
    return {
      kind: "yaml", ok: true, docType: "kubernetes",
      summary: {
        apiVersion: obj.apiVersion,
        kind: obj.kind,
        name: (meta && meta.name) || "(unnamed)",
        namespace: (meta && meta.namespace) || "default",
        missing: [
          !meta ? "metadata" : null,
          meta && !meta.name ? "metadata.name" : null,
        ].filter(Boolean),
      },
      parsed: obj,
    };
  }
  return {
    kind: "yaml", ok: true, docType: "generic",
    summary: { topKeys: obj && typeof obj === "object" ? Object.keys(obj) : [] },
    parsed: obj,
  };
}

export function detectLanguage(filename: string): Lang {
  const f = (filename || "").toLowerCase();
  if (f === "dockerfile" || f.endsWith(".dockerfile") || f.startsWith("dockerfile."))
    return "dockerfile";
  if (f.endsWith(".yml") || f.endsWith(".yaml")) return "yaml";
  return "plaintext";
}
