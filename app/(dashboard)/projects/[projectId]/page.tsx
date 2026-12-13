"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLongProjectsStore, makeId, progressOf, stepDone, currentStep, daysLeft, deadlineText, STATUS_LABEL } from "@/lib/store/longProjects.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { LongProject, ProjectStep, ProjectTask } from "@/lib/types/longProject.types";
import { formatISO } from "@/lib/utils/date";
import { ACCENT } from "@/components/projects/ProjectsSidebar";

const CARD: React.CSSProperties = {
  background: "var(--color-background-primary)",
  border: "0.5px solid var(--color-border-tertiary)",
  borderRadius: "var(--border-radius-lg)",
};

const ICON_BTN: React.CSSProperties = {
  width: 26, height: 26, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center",
  border: "none", borderRadius: "var(--border-radius-md)", background: "transparent",
  color: "var(--color-text-secondary)", cursor: "pointer", fontSize: 14, padding: 0,
};

function shortDate(iso: string): string {
  return new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

/** Texte qu'on modifie en cliquant dessus (Entrée ou clic ailleurs pour garder, Échap pour annuler). */
function InlineText({ value, onSave, style, title, grow = true }: { value: string; onSave: (v: string) => void; style?: React.CSSProperties; title?: string; grow?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  useEffect(() => { if (!editing) setDraft(value); }, [value, editing]);
  function commit() {
    setEditing(false);
    const v = draft.trim();
    if (v && v !== value) onSave(v);
  }
  if (editing) {
    return (
      <input
        autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") { setDraft(value); setEditing(false); } }}
        style={{ ...style, flex: grow ? 1 : "0 1 auto", minWidth: 0, padding: "3px 6px", margin: "-3px -6px", border: `0.5px solid ${ACCENT}`, borderRadius: "var(--border-radius-md)", background: "var(--color-background-primary)", color: "var(--color-text-primary)", outline: "none", fontFamily: "inherit" }}
      />
    );
  }
  return (
    <span onClick={() => setEditing(true)} title={title ?? "Clique pour renommer"} style={{ ...style, flex: grow ? 1 : "0 1 auto", minWidth: 0, cursor: "text", overflowWrap: "anywhere" }}>
      {value}
    </span>
  );
}

/** Champ « ajouter » : Entrée ajoute et vide le champ, qui reste prêt pour la suivante. */
function AddInput({ placeholder, onAdd, icon = "ti-plus" }: { placeholder: string; onAdd: (v: string) => void; icon?: string }) {
  const [v, setV] = useState("");
  function add() {
    const t = v.trim();
    if (!t) return;
    onAdd(t);
    setV("");
  }
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", borderRadius: "var(--border-radius-md)", border: "0.5px dashed var(--color-border-secondary)" }}>
      <i className={`ti ${icon}`} style={{ fontSize: 14, color: "var(--color-text-tertiary)" }} />
      <input
        value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder}
        onKeyDown={(e) => { if (e.key === "Enter") add(); }}
        style={{ flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent", color: "var(--color-text-primary)", fontSize: 13, fontFamily: "inherit" }}
      />
      {v.trim() && (
        <button onClick={add} style={{ padding: "3px 10px", borderRadius: "var(--border-radius-md)", border: "none", background: ACCENT, color: "#fff", fontSize: 12, cursor: "pointer" }}>
          Ajouter
        </button>
      )}
    </div>
  );
}

/** Bouton qui demande un second clic pour confirmer. */
function ConfirmButton({ label, confirm, onConfirm, icon = "ti-trash", text }: { label: string; confirm: string; onConfirm: () => void; icon?: string; text?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      onClick={() => (armed ? onConfirm() : setArmed(true))}
      title={label} aria-label={armed ? confirm : label}
      className={armed ? undefined : "row-action"}
      style={armed
        ? { ...ICON_BTN, width: "auto", padding: "0 8px", background: "#E24B4A", color: "#fff", fontSize: 12, fontWeight: 500, opacity: 1 }
        : { ...ICON_BTN, width: text ? "auto" : ICON_BTN.width, padding: text ? "0 8px" : 0, gap: 5, fontSize: text ? 13 : 14 }}
    >
      <i className={`ti ${icon}`} style={{ fontSize: 14 }} />
      {armed ? confirm : text}
    </button>
  );
}

function TaskRow({ task, color, onChange, onDelete }: { task: ProjectTask; color: string; onChange: (t: ProjectTask) => void; onDelete: () => void }) {
  const [dating, setDating] = useState(false);
  const today = formatISO(new Date());
  const late = !task.done && task.dueDate !== null && task.dueDate < today;
  return (
    <div className="lp-row" style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 10px", borderRadius: "var(--border-radius-md)" }}>
      <button
        onClick={() => onChange({ ...task, done: !task.done, doneAt: task.done ? null : today })}
        aria-label={task.done ? `Décocher « ${task.title} »` : `Cocher « ${task.title} »`}
        style={{ width: 20, height: 20, flexShrink: 0, borderRadius: "50%", padding: 0, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", border: task.done ? "none" : "1.5px solid var(--color-border-primary)", background: task.done ? color : "transparent", color: "#fff", fontSize: 13 }}
      >
        {task.done && <i className="ti ti-check" />}
      </button>
      <InlineText
        value={task.title} onSave={(title) => onChange({ ...task, title })} title="Clique pour modifier"
        style={{ fontSize: 13, color: task.done ? "var(--color-text-tertiary)" : "var(--color-text-primary)", textDecoration: task.done ? "line-through" : "none" }}
      />
      {dating ? (
        <input
          type="date" autoFocus defaultValue={task.dueDate ?? ""}
          onChange={(e) => { onChange({ ...task, dueDate: e.target.value || null }); setDating(false); }}
          onBlur={() => setDating(false)}
          onKeyDown={(e) => { if (e.key === "Escape") setDating(false); }}
          style={{ fontSize: 12, padding: "2px 4px", border: `0.5px solid ${ACCENT}`, borderRadius: "var(--border-radius-md)", background: "var(--color-background-primary)", color: "var(--color-text-primary)" }}
        />
      ) : task.dueDate ? (
        <button
          onClick={() => setDating(true)} title="Changer la date"
          style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0, padding: "2px 8px", borderRadius: 20, border: "none", cursor: "pointer", fontSize: 11, background: late ? "var(--color-background-danger)" : "var(--color-background-secondary)", color: late ? "var(--color-text-danger)" : "var(--color-text-secondary)" }}
        >
          <i className="ti ti-calendar" style={{ fontSize: 12 }} />
          {shortDate(task.dueDate)}
        </button>
      ) : task.done ? null : (
        <button onClick={() => setDating(true)} className="row-action" title="Ajouter une date" aria-label="Ajouter une date" style={ICON_BTN}>
          <i className="ti ti-calendar-plus" />
        </button>
      )}
      {task.dueDate && !dating && (
        <button onClick={() => onChange({ ...task, dueDate: null })} className="row-action" title="Retirer la date" aria-label="Retirer la date" style={ICON_BTN}>
          <i className="ti ti-calendar-off" />
        </button>
      )}
      <button onClick={onDelete} className="row-action" title="Supprimer la tâche" aria-label={`Supprimer « ${task.title} »`} style={ICON_BTN}>
        <i className="ti ti-x" />
      </button>
    </div>
  );
}

function StepCard({ project, step, index, isCurrent, onChange, onMove, onDelete }: {
  project: LongProject; step: ProjectStep; index: number; isCurrent: boolean;
  onChange: (s: ProjectStep) => void; onMove: (dir: -1 | 1) => void; onDelete: () => void;
}) {
  const { done, total, pct } = progressOf([step]);
  const finished = stepDone(step);
  const last = index === project.steps.length - 1;
  return (
    <div style={{ ...CARD, borderColor: isCurrent ? `${project.color}88` : "var(--color-border-tertiary)", overflow: "hidden" }}>
      <div className="lp-row" style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px" }}>
        <span style={{ width: 26, height: 26, flexShrink: 0, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 500, background: finished ? project.color : isCurrent ? `${project.color}22` : "var(--color-background-secondary)", color: finished ? "#fff" : isCurrent ? project.color : "var(--color-text-secondary)" }}>
          {finished ? <i className="ti ti-check" style={{ fontSize: 14 }} /> : index + 1}
        </span>
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <InlineText grow={false} value={step.name} onSave={(name) => onChange({ ...step, name })} style={{ fontSize: 14, fontWeight: 500, color: "var(--color-text-primary)" }} />
            {isCurrent && <span style={{ fontSize: 10, padding: "1px 7px", borderRadius: 20, background: `${project.color}22`, color: project.color, whiteSpace: "nowrap", flexShrink: 0 }}>en cours</span>}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ flex: 1, maxWidth: 160, height: 4, borderRadius: 2, background: "var(--color-border-tertiary)", overflow: "hidden" }}>
              <div style={{ width: `${pct}%`, height: "100%", background: project.color }} />
            </div>
            <span className="tabular-nums" style={{ fontSize: 11, color: "var(--color-text-secondary)" }}>{total ? `${done}/${total}` : "aucune tâche"}</span>
          </div>
        </div>
        <button onClick={() => onMove(-1)} disabled={index === 0} className="row-action" title="Monter l'étape" aria-label="Monter l'étape" style={{ ...ICON_BTN, visibility: index === 0 ? "hidden" : "visible" }}>
          <i className="ti ti-arrow-up" />
        </button>
        <button onClick={() => onMove(1)} disabled={last} className="row-action" title="Descendre l'étape" aria-label="Descendre l'étape" style={{ ...ICON_BTN, visibility: last ? "hidden" : "visible" }}>
          <i className="ti ti-arrow-down" />
        </button>
        {total > 0
          ? <ConfirmButton label="Supprimer l'étape et ses tâches" confirm="Supprimer ?" onConfirm={onDelete} />
          : <button onClick={onDelete} className="row-action" title="Supprimer l'étape" aria-label="Supprimer l'étape" style={ICON_BTN}><i className="ti ti-trash" /></button>}
      </div>
      <div style={{ padding: "0 8px 10px", display: "flex", flexDirection: "column", gap: 2 }}>
        {step.tasks.map((t) => (
          <TaskRow
            key={t.id} task={t} color={project.color}
            onChange={(nt) => onChange({ ...step, tasks: step.tasks.map((x) => (x.id === t.id ? nt : x)) })}
            onDelete={() => onChange({ ...step, tasks: step.tasks.filter((x) => x.id !== t.id) })}
          />
        ))}
        <div style={{ padding: "4px 2px 0" }}>
          <AddInput
            placeholder="Ajouter une tâche…"
            onAdd={(title) => onChange({ ...step, tasks: [...step.tasks, { id: makeId(), title, done: false, dueDate: null, doneAt: null }] })}
          />
        </div>
      </div>
    </div>
  );
}

export default function LongProjectPage({ params }: { params: { projectId: string } }) {
  const router = useRouter();
  const uid = useAuthStore((s) => s.user?.uid ?? "");
  const { projects, loaded, openModal, setSteps, updateProject, deleteProject } = useLongProjectsStore();
  const [leaving, setLeaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const stepsEnd = useRef<HTMLDivElement>(null);
  const project = projects.find((p) => p.id === params.projectId);

  if (!loaded) return <div style={{ padding: 20, fontSize: 13, color: "var(--color-text-secondary)" }}>Chargement…</div>;
  if (!project) {
    if (leaving) return null;
    return (
      <div style={{ padding: 20, fontSize: 13, color: "var(--color-text-secondary)" }}>
        Projet introuvable. <Link href="/projects" style={{ color: "var(--color-text-primary)" }}>Retour aux projets</Link>
      </div>
    );
  }

  const p = project;
  const { done, total, pct } = progressOf(p.steps);
  const stepsDone = p.steps.filter(stepDone).length;
  const cur = currentStep(p);
  const left = daysLeft(p.deadline);
  const deadline = deadlineText(p.deadline);
  const allDone = total > 0 && done === total;

  function save(steps: ProjectStep[]) {
    setSaveError(false);
    setSteps(uid, p.id, steps).catch((err) => { console.error(err); setSaveError(true); });
  }
  function moveStep(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= p.steps.length) return;
    const steps = p.steps.slice();
    [steps[i], steps[j]] = [steps[j], steps[i]];
    save(steps);
  }
  function handleDelete() {
    setLeaving(true);
    router.push("/projects");
    deleteProject(uid, p.id).catch((err) => console.error(err));
  }

  return (
    <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16, maxWidth: 900 }}>
      <Link href="/projects" style={{ display: "inline-flex", alignItems: "center", gap: 6, alignSelf: "flex-start", fontSize: 12, color: "var(--color-text-secondary)", textDecoration: "none" }}>
        <i className="ti ti-arrow-left" style={{ fontSize: 14 }} />
        Projets
      </Link>

      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, minWidth: 0, flex: "1 1 260px" }}>
          <div style={{ width: 40, height: 40, borderRadius: "50%", background: p.color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <i className={`ti ${p.status === "done" ? "ti-trophy" : "ti-flag-3"}`} style={{ fontSize: 20, color: "#fff" }} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <h1 style={{ fontSize: 20, fontWeight: 500, color: "var(--color-text-primary)", overflowWrap: "anywhere" }}>{p.name}</h1>
              <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, background: p.status === "active" ? `${p.color}22` : "var(--color-background-secondary)", color: p.status === "active" ? p.color : "var(--color-text-secondary)" }}>
                {STATUS_LABEL[p.status]}
              </span>
            </div>
            {p.description && <p style={{ fontSize: 13, color: "var(--color-text-secondary)", marginTop: 4, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{p.description}</p>}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button onClick={() => openModal(p)} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", background: "transparent", color: "var(--color-text-secondary)", fontSize: 13, cursor: "pointer" }}>
            <i className="ti ti-edit" style={{ fontSize: 14 }} />
            Modifier
          </button>
          <div className="lp-row" style={{ display: "flex" }}>
            <ConfirmButton label="Supprimer le projet" confirm="Supprimer le projet" onConfirm={handleDelete} />
          </div>
        </div>
      </div>

      {/* Avancement global */}
      <div style={{ ...CARD, padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontSize: 34, fontWeight: 500, lineHeight: 1, color: "var(--color-text-primary)" }}>{pct}%</span>
            <span style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>{done}/{total} tâche{total > 1 ? "s" : ""} · {stepsDone}/{p.steps.length} étape{p.steps.length > 1 ? "s" : ""}</span>
          </div>
          {deadline && (
            <span style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 5, color: left !== null && left < 0 && p.status !== "done" ? "var(--color-text-danger)" : "var(--color-text-secondary)" }}>
              <i className="ti ti-calendar-due" style={{ fontSize: 14 }} />
              {deadline}
            </span>
          )}
        </div>
        <div style={{ height: 8, borderRadius: 4, background: "var(--color-border-tertiary)", overflow: "hidden" }}>
          <div style={{ width: `${pct}%`, height: "100%", background: p.color, borderRadius: 4, transition: "width 0.3s" }} />
        </div>
        {p.status !== "done" && cur && (
          <div style={{ fontSize: 12, color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 5 }}>
            <i className="ti ti-map-pin" style={{ fontSize: 13 }} />
            Étape en cours : <span style={{ color: "var(--color-text-primary)" }}>{cur.step.name}</span>
          </div>
        )}
        {allDone && p.status !== "done" && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "10px 12px", borderRadius: "var(--border-radius-md)", background: `${p.color}18` }}>
            <span style={{ fontSize: 13, color: "var(--color-text-primary)", display: "flex", alignItems: "center", gap: 6 }}>
              <i className="ti ti-confetti" style={{ fontSize: 16, color: p.color }} />
              Toutes les tâches sont faites !
            </span>
            <button onClick={() => updateProject(uid, p.id, { status: "done" }).catch(console.error)}
              style={{ padding: "5px 12px", border: "none", borderRadius: "var(--border-radius-md)", background: p.color, color: "#fff", fontSize: 12, fontWeight: 500, cursor: "pointer" }}>
              Marquer le projet comme terminé
            </button>
          </div>
        )}
      </div>

      {saveError && (
        <div style={{ padding: "8px 12px", borderRadius: "var(--border-radius-md)", background: "var(--color-background-danger)", color: "var(--color-text-danger)", fontSize: 12 }}>
          La dernière modification n&apos;a pas pu être enregistrée. Vérifie ta connexion et réessaie.
        </div>
      )}

      {/* Étapes */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {p.steps.map((s, i) => (
          <StepCard
            key={s.id} project={p} step={s} index={i} isCurrent={p.status !== "done" && cur?.step.id === s.id}
            onChange={(ns) => save(p.steps.map((x) => (x.id === s.id ? ns : x)))}
            onMove={(dir) => moveStep(i, dir)}
            onDelete={() => save(p.steps.filter((x) => x.id !== s.id))}
          />
        ))}
        <div ref={stepsEnd}>
          <AddInput
            icon="ti-stack-push"
            placeholder={p.steps.length ? "Ajouter une étape…" : "Ajoute ta première étape (ex : Recherche)…"}
            onAdd={(name) => save([...p.steps, { id: makeId(), name, tasks: [] }])}
          />
        </div>
      </div>
    </div>
  );
}
