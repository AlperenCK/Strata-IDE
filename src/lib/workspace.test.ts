import { describe, it, expect } from "vitest";
import { validateFileName, uniqueName, templateFor, tabNameForRepoFile } from "./workspace";

describe("validateFileName", () => {
  const existing = ["Dockerfile", "docker-compose.yml"];
  it("rejects empty", () => expect(validateFileName("  ", existing)).toBeTruthy());
  it("rejects path separators", () =>
    expect(validateFileName("a/b.yml", existing)).toBeTruthy());
  it("rejects invalid characters", () =>
    expect(validateFileName('bad"name.yml', existing)).toBeTruthy());
  it("rejects duplicates case-insensitively", () =>
    expect(validateFileName("dockerfile", existing)).toBeTruthy());
  it("allows renaming a file to its own name", () =>
    expect(validateFileName("Dockerfile", existing, "Dockerfile")).toBeNull());
  it("accepts a valid new name", () =>
    expect(validateFileName("api.Dockerfile", existing)).toBeNull());
  it("rejects overly long names", () =>
    expect(validateFileName("a".repeat(101), existing)).toBeTruthy());
});

describe("uniqueName", () => {
  it("returns the base name when free", () =>
    expect(uniqueName("new.yml", ["a.yml"])).toBe("new.yml"));
  it("suffixes on clash preserving extension", () =>
    expect(uniqueName("app.yml", ["app.yml"])).toBe("app (2).yml"));
  it("keeps incrementing past multiple clashes", () =>
    expect(uniqueName("app.yml", ["app.yml", "app (2).yml"])).toBe("app (3).yml"));
  it("handles extensionless names", () =>
    expect(uniqueName("Dockerfile", ["Dockerfile"])).toBe("Dockerfile (2)"));
});

describe("templateFor", () => {
  it("Dockerfile gets a lint-clean starter", () => {
    const t = templateFor("api.Dockerfile");
    expect(t.lang).toBe("dockerfile");
    expect(t.body).toContain("FROM alpine:3.20");
  });
  it("compose files get a services skeleton", () => {
    const t = templateFor("docker-compose.yml");
    expect(t.body).toContain("services:");
  });
  it("plain yaml gets a generic starter", () =>
    expect(templateFor("values.yaml").lang).toBe("yaml"));
});

describe("tabNameForRepoFile", () => {
  it("uses the basename when free", () =>
    expect(tabNameForRepoFile("k8s/deploy.yaml", [])).toBe("deploy.yaml"));
  it("disambiguates same basenames with a parent folder", () =>
    expect(tabNameForRepoFile("web/service.yaml", ["service.yaml"])).toBe("web/service.yaml"));
  it("walks further up when still clashing", () =>
    expect(
      tabNameForRepoFile("a/b/c.yaml", ["c.yaml", "b/c.yaml"]),
    ).toBe("a/b/c.yaml"));
  it("falls back to a numeric suffix when the path is exhausted", () =>
    expect(tabNameForRepoFile("c.yaml", ["c.yaml"])).toBe("c.yaml (2)"));
});
