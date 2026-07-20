"use client";
import { useStrata } from "@/lib/store";
import { compileDockerfile, compileYaml } from "@/lib/lint-engine";
import type { ComposeService, DockerCompileResult, YamlCompileResult } from "@/lib/types";

function Metric({ v, l }: { v: React.ReactNode; l: string }) {
  return (
    <div className="metric">
      <div className="v">{v}</div>
      <div className="l">{l}</div>
    </div>
  );
}

function DockerOutput({ r, name }: { r: DockerCompileResult; name: string }) {
  if (!r.ok) {
    return (
      <>
        <div className="out-h">Build plan</div>
        <div className="out-sub">{name}</div>
        <div className="prob error">
          <span className="sev" />
          <div className="msg">No FROM instruction — cannot build an image.</div>
        </div>
      </>
    );
  }
  return (
    <>
      <div className="out-h">
        Build plan · <span style={{ color: "var(--brand)" }}>valid</span>
      </div>
      <div className="out-sub">{name} → static analysis (no daemon)</div>
      <div className="metrics">
        <Metric v={r.totalStages} l="stages" />
        <Metric v={r.totalLayers} l="image layers" />
        <Metric v={r.exposed.length} l="exposed ports" />
        <Metric v={r.finalBase ? 1 : 0} l="final image" />
      </div>
      <div className="osec">Stages</div>
      <div className="olist">
        {r.stages.map((s, i) => (
          <div className="orow" key={i}>
            <span className="key">{s.name || `#${i + 1}`}</span>
            <span>{s.image}</span>
            <span className="sub" style={{ marginLeft: "auto" }}>
              {s.layers} layer{s.layers === 1 ? "" : "s"}
            </span>
          </div>
        ))}
      </div>
      {r.exposed.length > 0 && (
        <>
          <div className="osec">Exposes</div>
          <div>
            {r.exposed.map((p) => (
              <span className="badge b" key={p}>
                {p}
              </span>
            ))}
          </div>
        </>
      )}
      {r.entrypoint ? (
        <>
          <div className="osec">Entrypoint</div>
          <div className="orow">
            <span>{r.entrypoint}</span>
          </div>
        </>
      ) : r.cmd ? (
        <>
          <div className="osec">Default command</div>
          <div className="orow">
            <span>{r.cmd}</span>
          </div>
        </>
      ) : null}
      <div className="hint">
        This is a static build plan: layer count, stage graph and metadata are derived by parsing
        the Dockerfile. Running an actual <code>docker build</code> needs a daemon and is out of
        scope for the in-browser build.
      </div>
    </>
  );
}

function YamlOutput({ r, name }: { r: YamlCompileResult; name: string }) {
  if (!r.ok) {
    return (
      <>
        <div className="out-h">Validation</div>
        <div className="out-sub">{name}</div>
        <div className="prob error">
          <span className="sev" />
          <div className="msg">YAML has syntax errors — resolve the Problems tab first.</div>
        </div>
      </>
    );
  }
  const s = r.summary ?? {};
  return (
    <>
      <div className="out-h">
        Validation · <span style={{ color: "var(--brand)" }}>parsed</span>
      </div>
      <div className="out-sub">
        {name} · detected type: <b style={{ color: "var(--accent)" }}>{r.docType}</b>
      </div>

      {r.docType === "docker-compose" && (
        <>
          <div className="metrics">
            <Metric v={(s.services as ComposeService[]).length} l="services" />
            <Metric v={(s.volumes as string[]).length} l="volumes" />
          </div>
          <div className="osec">Services</div>
          <div className="olist">
            {(s.services as ComposeService[]).map((svc) => (
              <div className="orow" key={svc.name}>
                <span className="key">{svc.name}</span>
                <span>{String(svc.image)}</span>
                <span className="sub" style={{ marginLeft: "auto" }}>
                  {(svc.ports as unknown[]).length ? ` · ${(svc.ports as unknown[]).join(", ")}` : ""}
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      {r.docType === "kubernetes" && (
        <>
          <div className="metrics">
            <Metric v={String(s.kind)} l="kind" />
            <Metric v={String(s.name)} l="name" />
          </div>
          <div className="olist">
            <div className="orow">
              <span className="key">apiVersion</span>
              <span>{String(s.apiVersion)}</span>
            </div>
            <div className="orow">
              <span className="key">namespace</span>
              <span>{String(s.namespace)}</span>
            </div>
          </div>
          {(s.missing as string[])?.length > 0 && (
            <>
              <div className="osec">Missing required</div>
              <div>
                {(s.missing as string[]).map((m) => (
                  <span className="badge" key={m}>
                    {m}
                  </span>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {r.docType === "generic" && (
        <>
          <div className="osec">Top-level keys</div>
          <div>
            {(s.topKeys as string[])?.map((k) => (
              <span className="badge b" key={k}>
                {k}
              </span>
            ))}
          </div>
        </>
      )}

      <div className="osec">Parsed structure</div>
      <pre className="tree-json">{JSON.stringify(r.parsed, null, 2).slice(0, 4000)}</pre>
    </>
  );
}

export default function OutputPanel() {
  const file = useStrata((s) => s.activeFile());
  const src = useStrata((s) => s.contents[s.active] ?? "");

  if (file.lang === "dockerfile") {
    return <DockerOutput r={compileDockerfile(src)} name={file.name} />;
  }
  return <YamlOutput r={compileYaml(src)} name={file.name} />;
}
