"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTrackerStore, fmtDuration } from "@/lib/store/tracker.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { Project } from "@/lib/types/timeEntry.types";
import { Modal } from "@/components/ui/Modal";
import { ProjectModal } from "./ProjectModal";

const NAV_ITEMS = [
  { href: "/tracker",          icon: "ti-sun",          label: "Aujourd'hui" },
  { href: "/tracker/week",     icon: "ti-calendar-week", label: "Cette semaine" },
  { href: "/tracker/projects", icon: "ti-folder",        label: "Projets" },
  { href: "/tracker/stats",    icon: "ti-chart-bar",     label: "Statistiques" },
] as const;

export function TrackerSidebar() {
  const pathname = usePathname();
  const { projects, entries, deleteProject } = useTrackerStore();
  const uid = useAuthStore((s) => s.user?.uid ?? "");
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Project | null>(null);

  const linkedEntries = toDelete ? entries.filter((e) => e.projectId === toDelete.id) : [];
  const linkedSeconds = linkedEntries.reduce((sum, e) => sum + (e.duration ?? 0), 0);

  function confirmDelete() {
    if (toDelete) deleteProject(uid, toDelete.id);
    setToDelete(null);
  }

  return (
    <>
      <div style={{ padding: "14px 14px 8px", fontSize: 11, fontWeight: 500, color: "var(--color-text-secondary)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
        Time Tracker
      </div>

      {NAV_ITEMS.map((item) => {
        const active = item.href === "/tracker" ? pathname === "/tracker" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            style={{ display: "flex", alignItems: "center", gap: 9, padding: "8px 14px", textDecoration: "none", background: active ? "var(--color-background-secondary)" : "transparent", color: active ? "var(--color-text-primary)" : "var(--color-text-secondary)", fontWeight: active ? 500 : 400, fontSize: 14, transition: "background 0.1s, color 0.1s" }}
            onMouseEnter={(e) => { if (!active) { e.currentTarget.style.background = "var(--color-background-secondary)"; e.currentTarget.style.color = "var(--color-text-primary)"; } }}
            onMouseLeave={(e) => { if (!active) { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "var(--color-text-secondary)"; } }}
          >
            <i className={`ti ${item.icon}`} style={{ fontSize: 16 }} />
            {item.label}
          </Link>
        );
      })}

      <div style={{ height: "0.5px", background: "var(--color-border-tertiary)", margin: "8px 0" }} />

      <div style={{ padding: "8px 14px 4px", fontSize: 11, color: "var(--color-text-secondary)" }}>
        Projets
      </div>
      {projects.filter((p) => !p.archived).map((p) => (
        <div key={p.id} className="project-row" style={{ display: "flex", alignItems: "center", gap: 8, padding: "2px 8px 2px 14px", minHeight: 30 }}>
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: p.color, flexShrink: 0 }} />
          <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: "var(--color-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {p.name}
          </span>
          <button
            onClick={() => setToDelete(p)}
            className="row-action"
            title={`Supprimer le projet « ${p.name} »`}
            aria-label={`Supprimer le projet « ${p.name} »`}
            style={{ width: 26, height: 26, flexShrink: 0, border: "none", background: "transparent", cursor: "pointer", color: "var(--color-text-tertiary)", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 6, fontSize: 14, padding: 0 }}
            onMouseEnter={(e) => { e.currentTarget.style.color = "#E24B4A"; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = "var(--color-text-tertiary)"; }}
          >
            <i className="ti ti-trash" />
          </button>
        </div>
      ))}

      {projects.length === 0 && (
        <div style={{ padding: "6px 14px", fontSize: 12, color: "var(--color-text-tertiary)", fontStyle: "italic" }}>
          Aucun projet
        </div>
      )}

      <div style={{ marginTop: "auto", padding: "12px 14px" }}>
        <button
          onClick={() => setProjectModalOpen(true)}
          style={{ display: "flex", alignItems: "center", gap: 7, width: "100%", padding: "7px 10px", background: "#1D9E75", color: "#fff", border: "none", borderRadius: "var(--border-radius-md)", fontSize: 13, cursor: "pointer", fontWeight: 500 }}
        >
          <i className="ti ti-plus" style={{ fontSize: 14 }} />
          Nouveau projet
        </button>
      </div>

      <ProjectModal open={projectModalOpen} onClose={() => setProjectModalOpen(false)} />

      <Modal
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        title="Supprimer le projet ?"
        maxWidth={380}
        footer={
          <>
            <button onClick={() => setToDelete(null)} style={{ padding: "7px 14px", border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", background: "transparent", color: "var(--color-text-primary)", fontSize: 13, cursor: "pointer" }}>
              Annuler
            </button>
            <button onClick={confirmDelete} autoFocus style={{ padding: "7px 14px", border: "none", borderRadius: "var(--border-radius-md)", background: "#E24B4A", color: "#fff", fontSize: 13, fontWeight: 500, cursor: "pointer" }}>
              Supprimer
            </button>
          </>
        }
      >
        {toDelete && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13, color: "var(--color-text-secondary)", lineHeight: 1.5 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: "var(--color-text-primary)", fontWeight: 500 }}>
              <span style={{ width: 9, height: 9, borderRadius: "50%", background: toDelete.color, flexShrink: 0 }} />
              {toDelete.name}
            </div>
            {linkedEntries.length > 0 ? (
              <span>
                Ses {linkedEntries.length} entrée{linkedEntries.length > 1 ? "s" : ""} de temps ({fmtDuration(linkedSeconds)}) sont gardées, classées « sans projet ».
              </span>
            ) : (
              <span>Aucun temps n&apos;est enregistré sur ce projet.</span>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
