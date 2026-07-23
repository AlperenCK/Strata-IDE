# Strata — DevOps IDE

A browser IDE for DevOps engineers to edit, **lint**, and **validate** Dockerfiles
and YAML (docker-compose / Kubernetes) with real-time diagnostics. Built with
Next.js (App Router), TypeScript and the Monaco editor.

![status](https://img.shields.io/badge/build-passing-37e0c8) ![license](https://img.shields.io/badge/license-MIT-8b7bf0)

## Features

- **Editor** — Monaco with Dockerfile + YAML highlighting and a custom Strata theme.
- **Lint** — hadolint-inspired Dockerfile rules (DL3006, DL3009, DL3020, DL3002,
  DL3025, DL3007, DL4000, DL3011, …) and yamllint-inspired YAML rules (tabs,
  trailing space, indentation, line length) plus real syntax errors from `js-yaml`.
  Inline squiggles + a Problems panel with rule id and jump-to-line.
- **Validate** — Dockerfiles compile to a build plan (stages, image-layer count,
  exposed ports, entrypoint); YAML parses and auto-detects docker-compose vs
  Kubernetes vs generic, listing services / kind and the parsed tree.
- **Workspace** — create, rename, duplicate and delete files; import from disk and
  export back out. New files start from a language-aware template, names are
  validated (no duplicates or path separators), and the workspace persists in
  `localStorage` across reloads.
- **Git integration** — open a local repository, browse its files, edit them, see
  per-file diffs, stage/unstage and commit without leaving the IDE. Switch
  between local *and* remote branches (checking out a remote-only branch creates
  a local tracking branch), create branches, and fetch / pull / push / sync. Runs real
  `git` on the server (Node runtime), so it works with your actual repo and
  credentials.
- **Layer stack** — a signature gutter that renders each Dockerfile instruction as
  a physical image layer (teal = creates a layer, violet = new stage), and doubles
  as a document outline for YAML.

## Getting started

```bash
npm install
npm run dev      # http://localhost:3000
```

## Scripts

| Script | Does |
|--------|------|
| `npm run dev` | Start the dev server (Turbopack) |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Run the engine test suite (Vitest) |

## Architecture

```
src/
  lib/
    lint-engine.ts       # pure lint + compile functions (no DOM, fully tested)
    lint-engine.test.ts  # Vitest suite (28 assertions)
    files.ts             # seeded workspace
    workspace.ts         # file-name validation, templates, unique names
    git-core.ts          # pure git helpers: status parsing, path containment
    git-service.ts       # server-only git runner (execFile, no shell)
    repo-store.ts        # client store for the opened repository
  app/api/git/route.ts   # single POST endpoint with an action allowlist
    store.ts             # Zustand workspace/diagnostics store
    types.ts             # shared types
  components/            # TopBar, FileTree, LayerStack, EditorPane,
                         # ProblemsPanel, OutputPanel, StatusBar, Strata
  app/                   # layout, page, globals.css (design system)
```

The lint/compile engine is intentionally UI-free so it can be tested in isolation
and later reused by a server-side build service.

## Git integration & security

The `/api/git` route executes real git commands, so it is built for **local
development use** and assumes the person running the dev server already has
access to the repository. Defences in place:

- `execFile` with argument arrays — no shell is ever spawned, so file names and
  commit messages cannot be interpreted as commands.
- Every path is resolved and checked to stay inside the repository root;
  traversal (`../`), absolute paths and writes into `.git/` are rejected (403).
- A fixed action allowlist; unknown actions are refused.
- The repository root is re-resolved from disk on every request via
  `git rev-parse --show-toplevel`.

Guard rails on destructive operations:

- Branch switching is refused while the working tree is dirty, so uncommitted
  work is never silently discarded.
- `pull` is fast-forward only by default. When histories diverge, Strata says so
  and offers an explicit rebase or merge instead of picking for you.
- Branch names are validated against a strict pattern.
- Interactive prompts are disabled server-side (`GIT_TERMINAL_PROMPT=0`), so a
  push that needs credentials fails with a clear message instead of hanging.

Do not expose this dev server to an untrusted network.

## Notes & limitations

- **"Validate" is static analysis.** A real `docker build` needs a Docker daemon
  and is out of scope for the in-browser build — it's the natural next milestone
  (a small backend service that shells out to `docker`/`hadolint`/`yamllint`).
- Lint rules are a curated subset of hadolint/yamllint, not full parity. The rule
  table in `lint-engine.ts` is designed to be easy to extend.
- Fonts load at runtime via `<link>` so builds and CI need no font fetch.

## License

MIT — see [LICENSE](./LICENSE).
