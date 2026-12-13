"use client";

import { useState } from "react";
import Link from "next/link";
import { useLongProjectsStore, progressOf, currentStep, daysLeft, deadlineText, sortProjects, STATUS_LABEL } from "@/lib/store/longProjects.store";
import { LongProject, LongProjectStatus } from "@/lib/types/longProject.types";
import { ACCENT } from "@/components/projects/ProjectsSidebar";

const CARD: React.CSSProperties = {
  background: "var(--color-background-primary)",
  border: "0.5px solid var(--color-border-tertiary)",
  borderRadius: "var(--border-radius-lg)",
  padding: 16,
};

type Filter = "open" | LongProjectStatus | "all";
const FILTERS: [Filter, string][] = [["open", "En cours"], ["paused", "En pause"], ["done", "Terminés"], ["all", "Tous"]];

function ProjectCard({ p }: { p: LongProject }) {
  const { done, total, pct } = progressOf(p.steps);
  const cur = currentStep(p);
  const left = daysLeft(p.deadline);
  const late = left !== null && left < 0 && p.status !== "done";
  const deadline = deadlineText(p.deadline);
  return (
    <Link
      href={`/projects/${p.id}`}
      style={{ ...CARD, display: "flex", flexDirection: "column", gap: 12, textDecoration: "none", opacity: p.status === "paused" ? 0.75 : 1, transition: "border-color 0.15s" }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = p.color; }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = "var(--color-border-tertiary)"; }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
        <div style={{ width: 34, height: 34, borderRadius: "50%", background: p.color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <i className={`ti ${p.status === "done" ? "ti-trophy" : "ti-flag-3"}`} style={{ fontSize: 17, color: "#fff" }} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 500, color: "var(--color-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</div>
          <div style={{ fontSize: 12, color: "var(--color-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {p.description || `${p.steps.length} étape${p.steps.length > 1 ? "s" : ""}`}
          </div>
        </div>
        {p.status !== "active" && (
          <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 20, background: "var(--color-background-secondary)", color: "var(--color-text-secondary)", whiteSpace: "nowrap" }}>
            {STATUS_LABEL[p.status]}
          </span>
        )}
      </div>

      <div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--color-text-secondary)", marginBottom: 5 }}>
          <span>{total ? `${done} / ${total} tâche${total > 1 ? "s" : ""}` : "Aucune tâche"}</span>
          <span style={{ fontWeight: 500, color: "var(--color-text-primary)" }}>{pct}%</span>
        </div>
        <div style={{ height: 6, borderRadius: 3, background: "var(--color-border-tertiary)", overflow: "hidden" }}>
          <div style={{ width: `${pct}%`, height: "100%", background: p.color, borderRadius: 3, transition: "width 0.3s" }} />
        </div>
        {/* Une pastille par étape : pleine si finie */}
        {p.steps.length > 0 && (
          <div style={{ display: "flex", gap: 3, marginTop: 6 }}>
            {p.steps.map((s, i) => {
              const sp = progressOf([s]);
              return (
                <span key={s.id} title={`${s.name} : ${sp.done}/${sp.total}`}
                  style={{ flex: 1, height: 3, borderRadius: 2, background: sp.total && sp.done === sp.total ? p.color : i === cur?.index ? `${p.color}66` : "var(--color-border-tertiary)" }} />
              );
            })}
          </div>
        )}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12, flexWrap: "wrap" }}>
        <span style={{ color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}>
          <i className="ti ti-map-pin" style={{ fontSize: 13 }} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {p.status === "done" ? "Projet terminé" : cur ? `Étape ${cur.index + 1} : ${cur.step.name}` : p.steps.length ? "Toutes les étapes sont finies" : "Ajoute des étapes"}
          </span>
        </span>
        {deadline && (
          <span style={{ color: late ? "var(--color-text-danger)" : "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" }}>
            <i className="ti ti-calendar-due" style={{ fontSize: 13 }} />
            {deadline}
          </span>
        )}
      </div>
    </Link>
  );
}

export default function ProjectsPage() {
  const { projects, loaded, loadError, openModal } = useLongProjectsStore();
  const [filter, setFilter] = useState<Filter>("open");

  if (!loaded) return <div style={{ padding: 20, fontSize: 13, color: "var(--color-text-secondary)" }}>Chargement…</div>;

  const sorted = sortProjects(projects);
  const shown = sorted.filter((p) => filter === "all" || (filter === "open" ? p.status === "active" : p.status === filter));
  const active = projects.filter((p) => p.status === "active");
  const tasksLeft = active.reduce((n, p) => n + p.steps.reduce((m, s) => m + s.tasks.filter((t) => !t.done).length, 0), 0);

  return (
    <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: 18, fontWeight: 500, color: "var(--color-text-primary)" }}>Projets</h1>
          <p style={{ fontSize: 12, color: "var(--color-text-secondary)", marginTop: 2 }}>
            {active.length} en cours · {tasksLeft} tâche{tasksLeft > 1 ? "s" : ""} à faire
          </p>
        </div>
        <button onClick={() => openModal()}
          style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 12px", background: ACCENT, color: "#fff", border: "none", borderRadius: "var(--border-radius-md)", fontSize: 13, fontWeight: 500, cursor: "pointer" }}>
          <i className="ti ti-plus" style={{ fontSize: 14 }} />
          Nouveau projet
        </button>
      </div>

      {loadError ? (
        <div style={{ ...CARD, textAlign: "center", fontSize: 13, color: "var(--color-text-secondary)" }}>
          Impossible de charger tes projets. Vérifie ta connexion puis recharge la page.
        </div>
      ) : projects.length === 0 ? (
        <div style={{ ...CARD, padding: "40px 20px", display: "flex", flexDirection: "column", alignItems: "center", gap: 8, textAlign: "center" }}>
          <div style={{ width: 44, height: 44, borderRadius: "50%", background: `${ACCENT}22`, color: ACCENT, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22 }}>
            <i className="ti ti-flag-3" />
          </div>
          <div style={{ fontSize: 15, fontWeight: 500, color: "var(--color-text-primary)" }}>Aucun projet pour l&apos;instant</div>
          <div style={{ fontSize: 12, color: "var(--color-text-secondary)", maxWidth: 380, lineHeight: 1.6 }}>
            Crée un projet long terme, découpe-le en étapes puis en tâches, et suis ton avancement jusqu&apos;au bout.
          </div>
          <button onClick={() => openModal()} style={{ marginTop: 6, display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 12px", background: ACCENT, color: "#fff", border: "none", borderRadius: "var(--border-radius-md)", fontSize: 13, fontWeight: 500, cursor: "pointer" }}>
            <i className="ti ti-plus" style={{ fontSize: 14 }} />
            Créer mon premier projet
          </button>
        </div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {FILTERS.map(([f, label]) => {
              const on = filter === f;
              const count = f === "all" ? projects.length : projects.filter((p) => (f === "open" ? p.status === "active" : p.status === f)).length;
              return (
                <button key={f} onClick={() => setFilter(f)}
                  style={{ padding: "5px 11px", borderRadius: 20, fontSize: 12, cursor: "pointer", border: on ? `0.5px solid ${ACCENT}` : "0.5px solid var(--color-border-secondary)", background: on ? ACCENT : "transparent", color: on ? "#fff" : "var(--color-text-secondary)", fontWeight: on ? 500 : 400 }}>
                  {label} <span style={{ opacity: 0.75 }}>{count}</span>
                </button>
              );
            })}
          </div>
          {shown.length === 0 ? (
            <div style={{ fontSize: 13, color: "var(--color-text-tertiary)", padding: "10px 2px" }}>Aucun projet ici.</div>
          ) : (
            <div className="projects-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
              {shown.map((p) => <ProjectCard key={p.id} p={p} />)}
            </div>
          )}
        </>
      )}
    </div>
  );
}
