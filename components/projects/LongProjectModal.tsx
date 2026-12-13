"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { useLongProjectsStore, STATUS_LABEL } from "@/lib/store/longProjects.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { LONG_PROJECT_COLORS, LongProjectStatus } from "@/lib/types/longProject.types";
import { ACCENT } from "./ProjectsSidebar";

const LABEL: React.CSSProperties = { display: "block", fontSize: 12, fontWeight: 500, color: "var(--color-text-secondary)", marginBottom: 5 };
const INPUT: React.CSSProperties = { width: "100%", padding: "8px 10px", border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", fontSize: 14, background: "var(--color-background-primary)", color: "var(--color-text-primary)", outline: "none", fontFamily: "inherit" };

/** Créer ou modifier un projet long terme. */
export function LongProjectModal() {
  const router = useRouter();
  const { modal, closeModal, addProject, updateProject } = useLongProjectsStore();
  const uid = useAuthStore((s) => s.user?.uid ?? "");
  const editing = modal?.editing ?? null;

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState<string>(LONG_PROJECT_COLORS[0]);
  const [deadline, setDeadline] = useState("");
  const [status, setStatus] = useState<LongProjectStatus>("active");
  const [stepsText, setStepsText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!modal) return;
    const p = modal.editing;
    setName(p?.name ?? "");
    setDescription(p?.description ?? "");
    setColor(p?.color ?? LONG_PROJECT_COLORS[0]);
    setDeadline(p?.deadline ?? "");
    setStatus(p?.status ?? "active");
    setStepsText("");
    setSaving(false);
    setError(false);
  }, [modal]);

  const valid = name.trim().length > 0;

  async function save() {
    if (!valid || saving) return;
    setSaving(true);
    setError(false);
    const data = { name: name.trim(), description: description.trim(), color, deadline: deadline || null, status };
    try {
      if (editing) {
        await updateProject(uid, editing.id, data);
        closeModal();
      } else {
        const steps = stepsText.split("\n").map((l) => l.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, "").trim()).filter(Boolean);
        const id = await addProject(uid, data, steps);
        closeModal();
        router.push(`/projects/${id}`);
      }
    } catch (err) {
      console.error(err);
      setError(true);
      setSaving(false);
    }
  }

  return (
    <Modal
      open={modal !== null}
      onClose={closeModal}
      title={editing ? "Modifier le projet" : "Nouveau projet"}
      maxWidth={440}
      footer={
        <>
          <button onClick={closeModal} style={{ padding: "7px 14px", border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", background: "transparent", color: "var(--color-text-primary)", fontSize: 13, cursor: "pointer" }}>
            Annuler
          </button>
          <button
            onClick={save} disabled={!valid || saving}
            style={{ padding: "7px 14px", border: "none", borderRadius: "var(--border-radius-md)", background: valid ? ACCENT : "var(--color-border-tertiary)", color: valid ? "#fff" : "var(--color-text-tertiary)", fontSize: 13, fontWeight: 500, cursor: valid ? "pointer" : "not-allowed" }}
          >
            {saving ? "Enregistrement…" : editing ? "Enregistrer" : "Créer le projet"}
          </button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div>
          <label htmlFor="lp-name" style={LABEL}>Nom du projet</label>
          <input id="lp-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex : Créer mon site, Préparer le bac…" style={INPUT}
            onKeyDown={(e) => { if (e.key === "Enter") save(); }} />
        </div>
        <div>
          <label htmlFor="lp-desc" style={LABEL}>Objectif (facultatif)</label>
          <textarea id="lp-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Ce que tu veux atteindre à la fin" style={{ ...INPUT, resize: "vertical" }} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
          <div>
            <label htmlFor="lp-deadline" style={LABEL}>Échéance (facultatif)</label>
            <input id="lp-deadline" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} style={{ ...INPUT, minWidth: 0 }} />
          </div>
          <div>
            <div style={LABEL}>Couleur</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, paddingTop: 4 }}>
              {LONG_PROJECT_COLORS.map((c) => (
                <button key={c} onClick={() => setColor(c)} aria-label={`Couleur ${c}`}
                  style={{ width: 22, height: 22, borderRadius: "50%", background: c, padding: 0, cursor: "pointer", border: c === color ? "2px solid var(--color-text-primary)" : "2px solid transparent" }} />
              ))}
            </div>
          </div>
        </div>

        {editing ? (
          <div>
            <div style={LABEL}>Statut</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", overflow: "hidden" }}>
              {(["active", "paused", "done"] as const).map((s, i) => (
                <button key={s} onClick={() => setStatus(s)}
                  style={{ padding: "7px 0", fontSize: 13, border: "none", borderLeft: i ? "0.5px solid var(--color-border-secondary)" : "none", cursor: "pointer", background: status === s ? ACCENT : "transparent", color: status === s ? "#fff" : "var(--color-text-secondary)", fontWeight: status === s ? 500 : 400 }}>
                  {STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <label htmlFor="lp-steps" style={LABEL}>Étapes (facultatif, une par ligne)</label>
            <textarea id="lp-steps" value={stepsText} onChange={(e) => setStepsText(e.target.value)} rows={4}
              placeholder={"Recherche\nMaquette\nDéveloppement\nLancement"} style={{ ...INPUT, resize: "vertical" }} />
            <div style={{ fontSize: 11, color: "var(--color-text-tertiary)", marginTop: 5 }}>Tu pourras en ajouter, les renommer et y mettre des tâches ensuite.</div>
          </div>
        )}

        {error && <div style={{ fontSize: 12, color: "var(--color-text-danger)" }}>Impossible d&apos;enregistrer. Vérifie ta connexion et réessaie.</div>}
      </div>
    </Modal>
  );
}
