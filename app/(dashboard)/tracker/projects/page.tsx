"use client";

import { useState } from "react";
import { useTrackerStore, fmtDuration } from "@/lib/store/tracker.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { Project } from "@/lib/types/timeEntry.types";
import { Modal } from "@/components/ui/Modal";

function isoOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Lundi et dimanche de la semaine en cours (heure locale). */
function currentWeek(): { from: string; to: string } {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const sunday = new Date(d);
  sunday.setDate(d.getDate() + 6);
  return { from: isoOf(d), to: isoOf(sunday) };
}

/** « 5 », « 5,5 », « 5.5 », « 5h », « 5h30 » → heures ; null si illisible. */
function parseHours(raw: string): number | null {
  const s = raw.trim().toLowerCase().replace(/\s+/g, "");
  let m = s.match(/^(\d+)(?:[.,](\d+))?h?$/);
  if (m) return Number(`${m[1]}.${m[2] ?? 0}`);
  m = s.match(/^(\d+)h(\d{1,2})(?:min)?$/);
  if (m && Number(m[2]) < 60) return Number(m[1]) + Number(m[2]) / 60;
  return null;
}

/** Heures d'objectif → texte court (« 5h », « 1h 30min »). */
function fmtGoal(hours: number): string {
  return fmtDuration(Math.round(hours * 3600));
}

export default function TrackerProjectsPage() {
  const { projects, entries, updateProject } = useTrackerStore();
  const uid = useAuthStore((s) => s.user?.uid ?? "");
  const TODAY = isoOf(new Date());
  const week = currentWeek();

  const projectStats = projects
    .filter((p) => !p.archived)
    .map((p) => {
      const projEntries = entries.filter((e) => e.projectId === p.id && e.endAt !== null);
      const totalSecs = projEntries.reduce((s, e) => s + (e.duration ?? 0), 0);
      const weekSecs = projEntries
        .filter((e) => e.startAt.slice(0, 10) >= week.from && e.startAt.slice(0, 10) <= week.to)
        .reduce((s, e) => s + (e.duration ?? 0), 0);
      const lastEntry = [...projEntries].sort((a, b) => b.startAt.localeCompare(a.startAt))[0];
      const lastDate = lastEntry?.startAt.slice(0, 10) ?? null;
      const isToday = lastDate === TODAY;
      return { ...p, totalSecs, weekSecs, lastDate, isToday, entryCount: projEntries.length };
    });

  const totalSecs = projectStats.reduce((s, p) => s + p.totalSecs, 0);

  // Fenêtre « Objectif »
  const [goalFor, setGoalFor] = useState<Project | null>(null);
  const [goalInput, setGoalInput] = useState("");
  const [goalPeriod, setGoalPeriod] = useState<"total" | "week">("total");
  const goalValue = parseHours(goalInput);
  const goalValid = goalValue !== null && goalValue > 0 && goalValue <= 100000;

  function openGoal(p: Project) {
    setGoalFor(p);
    setGoalInput(p.goalHours ? String(p.goalHours).replace(".", ",") : "");
    setGoalPeriod(p.goalPeriod ?? "total");
  }
  function saveGoal() {
    if (!goalFor || !goalValid) return;
    updateProject(uid, goalFor.id, { goalHours: Math.round(goalValue! * 100) / 100, goalPeriod });
    setGoalFor(null);
  }
  function removeGoal() {
    if (!goalFor) return;
    updateProject(uid, goalFor.id, { goalHours: null });
    setGoalFor(null);
  }

  return (
    <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <h1 style={{ fontSize: 18, fontWeight: 500, color: "var(--color-text-primary)" }}>Projets</h1>
        <p style={{ fontSize: 12, color: "var(--color-text-secondary)", marginTop: 2 }}>
          {projectStats.length} projets · {fmtDuration(totalSecs)} au total
        </p>
      </div>

      <div className="projects-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
        {projectStats.map((p) => {
          const goal = p.goalHours && p.goalHours > 0 ? p.goalHours : null;
          const byWeek = p.goalPeriod === "week";
          // Avec objectif : avancement vers l'objectif. Sans : part du temps de tous les projets.
          const doneSecs = byWeek ? p.weekSecs : p.totalSecs;
          const pct = goal
            ? Math.floor((doneSecs / (goal * 3600)) * 100)
            : totalSecs > 0 ? Math.round((p.totalSecs / totalSecs) * 100) : 0;
          const reached = goal !== null && pct >= 100;
          const leftSecs = goal ? Math.max(Math.round(goal * 3600) - doneSecs, 0) : 0;
          return (
            <div
              key={p.id}
              style={{
                background: "var(--color-background-primary)",
                border: "0.5px solid var(--color-border-tertiary)",
                borderRadius: "var(--border-radius-lg)",
                padding: 16,
                display: "flex", flexDirection: "column", gap: 10,
              }}
            >
              {/* Header */}
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 32, height: 32, borderRadius: "50%", background: p.color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <i className="ti ti-folder" style={{ fontSize: 16, color: "#fff" }} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 500, color: "var(--color-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</div>
                  <div style={{ fontSize: 11, color: "var(--color-text-secondary)" }}>{p.entryCount} session{p.entryCount !== 1 ? "s" : ""}</div>
                </div>
                <button
                  onClick={() => openGoal(p)}
                  title={goal ? "Modifier l'objectif" : "Fixer un objectif d'heures"}
                  style={{
                    display: "flex", alignItems: "center", gap: 4, flexShrink: 0,
                    padding: "4px 9px", borderRadius: 20, cursor: "pointer", fontSize: 11, fontWeight: 500,
                    border: goal ? "none" : "0.5px dashed var(--color-border-secondary)",
                    background: goal ? `${p.color}22` : "transparent",
                    color: goal ? p.color : "var(--color-text-secondary)",
                  }}
                >
                  <i className="ti ti-target" style={{ fontSize: 13 }} />
                  {goal ? `${fmtGoal(goal)}${byWeek ? " / sem." : ""}` : "Objectif"}
                </button>
              </div>

              {/* Progress bar */}
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
                  <span style={{ fontSize: 11, color: "var(--color-text-secondary)" }}>
                    {!goal ? "Part du temps de tous les projets" : byWeek ? `Cette semaine · objectif ${fmtGoal(goal)}` : `Objectif ${fmtGoal(goal)}`}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 500, color: reached ? "#1D9E75" : "var(--color-text-primary)", whiteSpace: "nowrap" }}>{pct}%</span>
                </div>
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${Math.min(pct, 100)}%`, background: p.color }} />
                </div>
                {goal && (
                  <div style={{ fontSize: 11, marginTop: 5, color: reached ? "#1D9E75" : "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 4 }}>
                    {reached ? (
                      <><i className="ti ti-circle-check" style={{ fontSize: 13 }} /> Objectif atteint{byWeek ? " cette semaine" : ""} ({fmtDuration(doneSecs)})</>
                    ) : (
                      <>{fmtDuration(doneSecs)} sur {fmtGoal(goal)} · reste {fmtDuration(leftSecs)}</>
                    )}
                  </div>
                )}
              </div>

              {/* Stats row */}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div>
                  <div style={{ fontSize: 20, fontWeight: 500, color: "var(--color-text-primary)" }}>{fmtDuration(p.totalSecs)}</div>
                  <div style={{ fontSize: 11, color: "var(--color-text-secondary)" }}>temps total</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 11, color: p.isToday ? "#1D9E75" : "var(--color-text-secondary)", fontWeight: p.isToday ? 500 : 400 }}>
                    {p.isToday ? "Aujourd'hui" : p.lastDate ?? "—"}
                  </div>
                  <div style={{ fontSize: 10, color: "var(--color-text-tertiary)" }}>dernière activité</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <Modal
        open={goalFor !== null}
        onClose={() => setGoalFor(null)}
        title={goalFor ? `Objectif · ${goalFor.name}` : "Objectif"}
        maxWidth={360}
        footer={
          <>
            {goalFor?.goalHours ? (
              <button onClick={removeGoal} style={{ marginRight: "auto", padding: "7px 12px", border: "none", background: "transparent", color: "#E24B4A", fontSize: 13, cursor: "pointer" }}>
                Retirer l&apos;objectif
              </button>
            ) : null}
            <button onClick={() => setGoalFor(null)} style={{ padding: "7px 14px", border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", background: "transparent", color: "var(--color-text-primary)", fontSize: 13, cursor: "pointer" }}>
              Annuler
            </button>
            <button
              onClick={saveGoal} disabled={!goalValid}
              style={{ padding: "7px 14px", border: "none", borderRadius: "var(--border-radius-md)", background: goalValid ? "#1D9E75" : "var(--color-border-tertiary)", color: goalValid ? "#fff" : "var(--color-text-tertiary)", fontSize: 13, fontWeight: 500, cursor: goalValid ? "pointer" : "not-allowed" }}
            >
              Enregistrer
            </button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <label style={{ display: "block", fontSize: 12, fontWeight: 500, color: "var(--color-text-secondary)", marginBottom: 6 }}>Période</label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", overflow: "hidden" }}>
              {([["total", "Au total"], ["week", "Par semaine"]] as const).map(([v, label], i) => (
                <button
                  key={v}
                  onClick={() => setGoalPeriod(v)}
                  style={{
                    padding: "7px 0", fontSize: 13, cursor: "pointer", border: "none",
                    borderLeft: i === 1 ? "0.5px solid var(--color-border-secondary)" : "none",
                    background: goalPeriod === v ? "#1D9E75" : "transparent",
                    color: goalPeriod === v ? "#fff" : "var(--color-text-secondary)",
                    fontWeight: goalPeriod === v ? 500 : 400,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label style={{ display: "block", fontSize: 12, fontWeight: 500, color: "var(--color-text-secondary)", marginBottom: 6 }}>
              {goalPeriod === "week" ? "Heures par semaine" : "Heures à atteindre en tout"}
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="text" inputMode="decimal" autoFocus
                value={goalInput} onChange={(e) => setGoalInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") saveGoal(); }}
                placeholder={goalPeriod === "week" ? "Ex : 5 ou 1h30" : "Ex : 200"}
                style={{ flex: 1, minWidth: 0, padding: "8px 10px", border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", fontSize: 14, background: "var(--color-background-primary)", color: "var(--color-text-primary)", outline: "none" }}
              />
              <span style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>{goalPeriod === "week" ? "h / semaine" : "h"}</span>
            </div>
            <div style={{ fontSize: 11, marginTop: 6, color: goalInput && !goalValid ? "#E24B4A" : "var(--color-text-tertiary)" }}>
              {goalInput && !goalValid
                ? "Écris un nombre d'heures, par exemple 5, 2,5 ou 1h30."
                : goalPeriod === "week"
                  ? "La barre repart de zéro chaque lundi."
                  : "La barre se remplit avec tout le temps passé sur le projet."}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
