export type Severity = "error" | "warning" | "info";

export interface Problem {
  line: number;
  col: number;
  severity: Severity;
  code: string;
  message: string;
}

export type Lang = "dockerfile" | "yaml" | "plaintext";

export interface DockerStage {
  image: string;
  name: string | null;
  layers: number;
  startLine: number;
  instructions: number;
}

export interface DockerCompileResult {
  kind: "dockerfile";
  ok: boolean;
  stages: DockerStage[];
  totalStages: number;
  totalLayers: number;
  finalBase: string | null;
  exposed: string[];
  entrypoint: string | null;
  cmd: string | null;
}

export interface ComposeService {
  name: string;
  image: string;
  ports: unknown[];
  depends_on: unknown[];
}

export type YamlDocType = "docker-compose" | "kubernetes" | "generic" | "unknown";

export interface YamlCompileResult {
  kind: "yaml";
  ok: boolean;
  docType: YamlDocType;
  summary?: Record<string, unknown>;
  parsed?: unknown;
  problems?: Problem[];
}

export interface WorkspaceFile {
  name: string;
  lang: Lang;
  body: string;
  /** Set when the file came from an opened git repository (repo-relative path). */
  repoPath?: string;
}
