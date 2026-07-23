import { NextResponse } from "next/server";
import {
  GitError,
  resolveRepo,
  repoInfo,
  readRepoFile,
  writeRepoFile,
  fileDiff,
  stageFiles,
  unstageFiles,
  commit,
  listBranches,
  recentLog,
  fetchRemote,
  tryFetch,
  pull,
  push,
  checkoutBranch,
  createBranch,
} from "@/lib/git-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Body {
  action?: string;
  path?: string;
  root?: string;
  file?: string;
  files?: string[];
  content?: string;
  message?: string;
  limit?: number;
  branch?: string;
  mode?: "ff" | "rebase" | "merge";
}

/**
 * Single POST endpoint with an explicit action allowlist.
 * Every action re-resolves the repository root from disk, so a client can never
 * point file operations at an arbitrary directory.
 */
export async function POST(req: Request) {
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    const { action } = body;

    if (action === "open") {
      const root = await resolveRepo(body.path ?? "");
      // Refresh remote-tracking refs so ahead/behind is correct immediately.
      await tryFetch(root);
      return NextResponse.json(await repoInfo(root));
    }

    // All remaining actions operate on an already-opened repository.
    const root = await resolveRepo(body.root ?? "");

    switch (action) {
      case "status":
        return NextResponse.json(await repoInfo(root));
      case "read":
        return NextResponse.json({ content: await readRepoFile(root, body.file ?? "") });
      case "write":
        await writeRepoFile(root, body.file ?? "", body.content ?? "");
        return NextResponse.json({ ok: true });
      case "diff":
        return NextResponse.json({ diff: await fileDiff(root, body.file ?? "") });
      case "stage":
        await stageFiles(root, body.files ?? []);
        return NextResponse.json(await repoInfo(root));
      case "unstage":
        await unstageFiles(root, body.files ?? []);
        return NextResponse.json(await repoInfo(root));
      case "commit": {
        const out = await commit(root, body.message ?? "");
        return NextResponse.json({ output: out, ...(await repoInfo(root)) });
      }
      case "branches":
        return NextResponse.json(await listBranches(root));
      case "fetch": {
        const out = await fetchRemote(root);
        return NextResponse.json({ output: out, ...(await repoInfo(root)) });
      }
      case "pull": {
        const out = await pull(root, body.mode ?? "ff");
        return NextResponse.json({ output: out, ...(await repoInfo(root)) });
      }
      case "push": {
        const out = await push(root);
        return NextResponse.json({ output: out, ...(await repoInfo(root)) });
      }
      case "sync": {
        const pulled = await pull(root, body.mode ?? "ff");
        const pushed = await push(root);
        return NextResponse.json({
          output: `${pulled}\n${pushed}`.trim(),
          ...(await repoInfo(root)),
        });
      }
      case "checkout": {
        const out = await checkoutBranch(root, body.branch ?? "");
        return NextResponse.json({ output: out, ...(await repoInfo(root)) });
      }
      case "createBranch": {
        const out = await createBranch(root, body.branch ?? "");
        return NextResponse.json({ output: out, ...(await repoInfo(root)) });
      }
      case "log":
        return NextResponse.json({ log: await recentLog(root, body.limit ?? 10) });
      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (e) {
    if (e instanceof GitError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json({ error: "Unexpected server error." }, { status: 500 });
  }
}
