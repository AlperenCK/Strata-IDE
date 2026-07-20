import { describe, it, expect } from "vitest";
import {
  lintDockerfile, compileDockerfile, lintYaml, compileYaml, detectLanguage,
} from "./lint-engine";
import type { Problem } from "./types";

const has = (p: Problem[], code: string) => p.some((x) => x.code === code);
const at = (p: Problem[], code: string, line: number) =>
  p.some((x) => x.code === code && x.line === line);

describe("Dockerfile linter", () => {
  const d = lintDockerfile(
    `FROM ubuntu\nRUN apt-get update && apt-get install -y curl\nADD src /app\nUSER root\nCMD echo hi`,
  );
  it("untagged FROM -> DL3006 on line 1", () => expect(at(d, "DL3006", 1)).toBe(true));
  it("apt update w/o cleanup -> DL3009", () => expect(has(d, "DL3009")).toBe(true));
  it("apt install w/o --no-install-recommends -> DL3015", () => expect(has(d, "DL3015")).toBe(true));
  it("ADD of plain files -> DL3020", () => expect(has(d, "DL3020")).toBe(true));
  it("final USER root -> DL3002", () => expect(has(d, "DL3002")).toBe(true));
  it("shell-form CMD -> DL3025", () => expect(has(d, "DL3025")).toBe(true));

  it("clean Dockerfile has no problems", () => {
    const clean = lintDockerfile(
      `FROM node:20-alpine\nWORKDIR /app\nCOPY . .\nRUN npm ci --omit=dev\nUSER node\nCMD ["node","index.js"]`,
    );
    expect(clean.length).toBe(0);
  });
  it("missing FROM flagged", () => {
    const r = lintDockerfile(`RUN echo nope`);
    expect(has(r, "DL3061") || has(r, "DL3060")).toBe(true);
  });
  it("unknown instruction -> DL1000", () =>
    expect(has(lintDockerfile(`FROM ubuntu:22.04\nFOO bar`), "DL1000")).toBe(true));
  it("invalid port -> DL3011", () =>
    expect(has(lintDockerfile(`FROM ubuntu:22.04\nEXPOSE 99999`), "DL3011")).toBe(true));
  it("explicit latest -> DL3007", () =>
    expect(has(lintDockerfile(`FROM ubuntu:latest`), "DL3007")).toBe(true));
});

describe("Dockerfile compile", () => {
  const c = compileDockerfile(
    `FROM golang:1.22 AS build\nWORKDIR /src\nCOPY . .\nRUN go build -o app\nFROM alpine:3.20\nCOPY --from=build /src/app /app\nEXPOSE 8080\nENTRYPOINT ["/app"]`,
  );
  it("two stages", () => expect(c.totalStages).toBe(2));
  it("first stage named build", () => expect(c.stages[0].name).toBe("build"));
  it("counts 3 layer instructions", () => expect(c.totalLayers).toBe(3));
  it("captures exposed port", () => expect(c.exposed).toContain("8080"));
  it("final base identified", () => expect(c.finalBase).toBe("alpine:3.20"));
});

describe("YAML linter", () => {
  it("tab indentation -> YL-TAB", () =>
    expect(has(lintYaml("foo: 1\n\tbar: 2\n").problems, "YL-TAB")).toBe(true));
  it("trailing whitespace -> YL-TRAIL", () =>
    expect(has(lintYaml("foo: 1   \n").problems, "YL-TRAIL")).toBe(true));
  it("broken flow seq -> YL-SYNTAX", () =>
    expect(has(lintYaml("foo: [1, 2\nbar: 3\n").problems, "YL-SYNTAX")).toBe(true));
  it("clean yaml has no problems", () =>
    expect(lintYaml("name: app\nversion: 1\n").problems.length).toBe(0));
});

describe("YAML compile", () => {
  const cy = compileYaml("services:\n  web:\n    image: nginx:1.27\n  db:\n    image: postgres:16\n");
  it("detects docker-compose", () => expect(cy.docType).toBe("docker-compose"));
  it("lists 2 services", () =>
    expect((cy.summary!.services as unknown[]).length).toBe(2));

  const cy2 = compileYaml("apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web\n");
  it("detects kubernetes", () => expect(cy2.docType).toBe("kubernetes"));
  it("captures k8s kind", () => expect(cy2.summary!.kind).toBe("Deployment"));
  it("invalid yaml -> ok:false", () => expect(compileYaml("foo: [1, 2\n").ok).toBe(false));
});

describe("detectLanguage", () => {
  it("Dockerfile", () => expect(detectLanguage("Dockerfile")).toBe("dockerfile"));
  it("yml", () => expect(detectLanguage("docker-compose.yml")).toBe("yaml"));
  it("yaml", () => expect(detectLanguage("deploy.yaml")).toBe("yaml"));
});
