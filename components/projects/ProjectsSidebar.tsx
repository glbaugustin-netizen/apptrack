"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLongProjectsStore, progressOf, sortProjects } from "@/lib/store/longProjects.store";
import { useUIStore } from "@/lib/store/ui.store";

export const ACCENT = "#0E9AA7";

function hover(active: boolean) {
  return {
    onMouseEnter: (e: React.MouseEvent<HTMLAnchorElement>) => { if (!active) { e.currentTarget.style.background = "var(--color-background-secondary)"; e.currentTarget.style.color = "var(--color-text-primary)"; } },
    onMouseLeave: (e: React.MouseEvent<HTMLAnchorElement>) => { if (!active) { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "var(--color-text-secondary)"; } },
  };
}

export function ProjectsSidebar() {
  const pathname = usePathname();
  const { projects, openModal } = useLongProjectsStore();
  const closeSidebar = useUIStore((s) => s.closeSidebar);
  const allActive = pathname === "/projects";
  const sorted = sortProjects(projects);
  const open = sorted.filter((p) => p.status !== "done");
  const done = sorted.filter((p) => p.status === "done");

  function row(p: (typeof projects)[number]) {
    const active = pathname === `/projects/${p.id}`;
    const { pct } = progressOf(p.steps);
    return (
      <Link
        key={p.id}
        href={`/projects/${p.id}`}
        onClick={closeSidebar}
        style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 14px", textDecoration: "none", fontSize: 13, background: active ? "var(--color-background-secondary)" : "transparent", color: active ? "var(--color-text-primary)" : "var(--color-text-secondary)", fontWeight: active ? 500 : 400, opacity: p.status === "paused" ? 0.65 : 1 }}
        {...hover(active)}
      >
        <span style={{ width: 8, height: 8, borderRadius: "50%", background: p.color, flexShrink: 0 }} />
        <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</span>
        <span className="tabular-nums" style={{ fontSize: 11, fontWeight: 400, flexShrink: 0 }}>
          {p.status === "paused" ? <i className="ti ti-player-pause" style={{ fontSize: 12 }} /> : `${pct}%`}
        </span>
      </Link>
    );
  }

  return (
    <>
      <div style={{ padding: "14px 14px 8px", fontSize: 11, fontWeight: 500, color: "var(--color-text-secondary)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
        Projets
      </div>
      <Link
        href="/projects"
        onClick={closeSidebar}
        style={{ display: "flex", alignItems: "center", gap: 9, padding: "8px 14px", textDecoration: "none", fontSize: 13, background: allActive ? "var(--color-background-secondary)" : "transparent", color: allActive ? "var(--color-text-primary)" : "var(--color-text-secondary)", fontWeight: allActive ? 500 : 400 }}
        {...hover(allActive)}
      >
        <i className="ti ti-layout-grid" style={{ fontSize: 16 }} />
        Tous les projets
      </Link>

      <div style={{ height: "0.5px", background: "var(--color-border-tertiary)", margin: "8px 0" }} />
      <div style={{ padding: "4px 14px 6px", fontSize: 11, color: "var(--color-text-secondary)" }}>En cours</div>
      {open.map(row)}
      {open.length === 0 && (
        <div style={{ padding: "6px 14px", fontSize: 12, color: "var(--color-text-tertiary)", fontStyle: "italic" }}>Aucun projet en cours</div>
      )}
      {done.length > 0 && (
        <>
          <div style={{ padding: "10px 14px 6px", fontSize: 11, color: "var(--color-text-secondary)" }}>Terminés</div>
          {done.map(row)}
        </>
      )}

      <div style={{ marginTop: "auto", padding: "12px 14px" }}>
        <button
          onClick={() => { closeSidebar(); openModal(); }}
          style={{ display: "flex", alignItems: "center", gap: 7, width: "100%", padding: "7px 10px", background: ACCENT, color: "#fff", border: "none", borderRadius: "var(--border-radius-md)", fontSize: 13, cursor: "pointer", fontWeight: 500 }}
        >
          <i className="ti ti-plus" style={{ fontSize: 14 }} />
          Nouveau projet
        </button>
      </div>
    </>
  );
}
