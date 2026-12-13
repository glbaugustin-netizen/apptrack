"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { useGradesStore, newId, yearRange } from "@/lib/store/grades.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { SchoolYear, Term } from "@/lib/types/grade.types";
import { ConfirmDeleteButton, INPUT, LABEL, PrimaryButton, SecondaryButton, focusRing } from "./ui";

const pad = (n: number) => String(n).padStart(2, "0");

function addDays(iso: string, days: number): string {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Année proposée : la rentrée en cours (ou la suivante si elle existe déjà), en 3 trimestres. */
function proposeYear(existing: SchoolYear[]): Omit<SchoolYear, "createdAt"> {
  const now = new Date();
  let y = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1; // à partir d'août : nouvelle rentrée
  const starts = existing.map((e) => yearRange(e)?.from).filter((f): f is string => !!f).map((f) => Number(f.slice(0, 4)));
  if (starts.includes(y)) y = Math.max(...starts) + 1;
  const febEnd = new Date(y + 1, 2, 0).getDate();
  return {
    id: newId(),
    name: `${y}-${y + 1}`,
    terms: [
      { id: newId(), name: "Trimestre 1", start: `${y}-09-01`, end: `${y}-11-30` },
      { id: newId(), name: "Trimestre 2", start: `${y}-12-01`, end: `${y + 1}-02-${pad(febEnd)}` },
      { id: newId(), name: "Trimestre 3", start: `${y + 1}-03-01`, end: `${y + 1}-07-05` },
    ],
  };
}

function problem(name: string, terms: Term[]): string | null {
  if (!name.trim()) return "Donne un nom à l'année (ex : 2026-2027).";
  if (terms.length === 0) return "Ajoute au moins un trimestre.";
  for (const t of terms) {
    if (!t.name.trim()) return "Chaque trimestre a besoin d'un nom.";
    if (!t.start || !t.end) return `Indique les dates de « ${t.name} ».`;
    if (t.start > t.end) return `« ${t.name} » finit avant de commencer.`;
  }
  const sorted = terms.slice().sort((a, b) => a.start.localeCompare(b.start));
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].start <= sorted[i - 1].end) return `« ${sorted[i - 1].name} » et « ${sorted[i].name} » se chevauchent.`;
  }
  return null;
}

/** Créer ou modifier une année scolaire et ses trimestres. */
export function YearModal() {
  const { yearModal, years, grades, closeYearModal, saveYear, deleteYear } = useGradesStore();
  const uid = useAuthStore((s) => s.user?.uid ?? "");
  const editing = yearModal?.editing ?? null;

  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [terms, setTerms] = useState<Term[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!yearModal) return;
    const base = yearModal.editing ?? proposeYear(years);
    setId(base.id);
    setName(base.name);
    setTerms(base.terms.map((t) => ({ ...t })));
    setSaving(false);
    setError(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yearModal]);

  const message = problem(name, terms);

  function patch(termId: string, updates: Partial<Term>) {
    setTerms((ts) => ts.map((t) => (t.id === termId ? { ...t, ...updates } : t)));
  }

  function addTerm() {
    setTerms((ts) => {
      const last = ts.slice().sort((a, b) => a.end.localeCompare(b.end))[ts.length - 1];
      const start = last?.end ? addDays(last.end, 1) : `${new Date().getFullYear()}-09-01`;
      return [...ts, { id: newId(), name: `Trimestre ${ts.length + 1}`, start, end: addDays(start, 90) }];
    });
  }

  async function save() {
    if (message || saving) return;
    setSaving(true);
    setError(false);
    try {
      await saveYear(uid, { id, name: name.trim(), terms: terms.map((t) => ({ ...t, name: t.name.trim() })), createdAt: editing?.createdAt });
      closeYearModal();
    } catch (err) {
      console.error(err);
      setError(true);
      setSaving(false);
    }
  }

  async function remove() {
    if (!editing) return;
    try {
      await deleteYear(uid, editing.id);
      closeYearModal();
    } catch (err) {
      console.error(err);
      setError(true);
    }
  }

  return (
    <Modal
      open={yearModal !== null}
      onClose={closeYearModal}
      title={editing ? "Modifier l'année scolaire" : "Nouvelle année scolaire"}
      maxWidth={460}
      footer={
        <>
          {editing && (
            <div style={{ marginRight: "auto" }}>
              <ConfirmDeleteButton iconOnly label="Supprimer l'année (tes notes sont gardées)" confirmLabel="Supprimer l'année" onConfirm={remove} />
            </div>
          )}
          <SecondaryButton onClick={closeYearModal}>Annuler</SecondaryButton>
          <PrimaryButton onClick={save} disabled={!!message || saving}>{saving ? "Enregistrement…" : editing ? "Enregistrer" : "Créer l'année"}</PrimaryButton>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div>
          <label htmlFor="year-name" style={LABEL}>Nom de l&apos;année</label>
          <input id="year-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex : 2026-2027" style={INPUT} {...focusRing} />
        </div>

        <div>
          <div style={{ ...LABEL, marginBottom: 8 }}>Trimestres</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {terms.map((t) => {
              const count = t.start && t.end ? grades.filter((g) => g.date >= t.start && g.date <= t.end).length : 0;
              return (
                <div key={t.id} style={{ padding: 10, borderRadius: "var(--border-radius-md)", background: "var(--color-background-secondary)", display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input aria-label="Nom du trimestre" value={t.name} onChange={(e) => patch(t.id, { name: e.target.value })} style={{ ...INPUT, padding: "6px 9px", fontSize: 13, flex: 1, minWidth: 0 }} {...focusRing} />
                    <span style={{ fontSize: 11, color: "var(--color-text-secondary)", whiteSpace: "nowrap" }}>{count} note{count > 1 ? "s" : ""}</span>
                    <button
                      onClick={() => setTerms((ts) => ts.filter((x) => x.id !== t.id))}
                      title="Retirer ce trimestre (ses notes sont gardées)"
                      aria-label={`Retirer ${t.name}`}
                      style={{ width: 26, height: 26, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", border: "none", borderRadius: "50%", background: "transparent", color: "var(--color-text-secondary)", cursor: "pointer", fontSize: 14 }}
                    >
                      <i className="ti ti-x" />
                    </button>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                    <label style={{ fontSize: 11, color: "var(--color-text-secondary)", minWidth: 0 }}>
                      Du
                      <input type="date" value={t.start} onChange={(e) => patch(t.id, { start: e.target.value })} style={{ ...INPUT, padding: "5px 8px", fontSize: 13, marginTop: 3, minWidth: 0 }} {...focusRing} />
                    </label>
                    <label style={{ fontSize: 11, color: "var(--color-text-secondary)", minWidth: 0 }}>
                      Au
                      <input type="date" value={t.end} onChange={(e) => patch(t.id, { end: e.target.value })} style={{ ...INPUT, padding: "5px 8px", fontSize: 13, marginTop: 3, minWidth: 0 }} {...focusRing} />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
          <button
            onClick={addTerm}
            style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 6, padding: "6px 10px", border: "0.5px dashed var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", background: "transparent", color: "var(--color-text-secondary)", fontSize: 12, cursor: "pointer" }}
          >
            <i className="ti ti-plus" style={{ fontSize: 13 }} />
            Ajouter un trimestre
          </button>
        </div>

        <div style={{ fontSize: 11, lineHeight: 1.5, color: message || error ? "var(--color-text-danger)" : "var(--color-text-secondary)" }}>
          {error
            ? "L'enregistrement a échoué. Vérifie ta connexion et réessaie."
            : message ?? "Chaque note est rangée dans le trimestre qui contient sa date. Retirer un trimestre ou une année ne supprime aucune note."}
        </div>
      </div>
    </Modal>
  );
}
