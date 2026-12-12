"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Task } from "@/lib/types/task.types";
import { useWorkStore } from "@/lib/store/work.store";
import { useAuthStore } from "@/lib/store/auth.store";

const SHORT_DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const MONTHS_FR  = ["jan", "fév", "mar", "avr", "mai", "juin", "juil", "août", "sep", "oct", "nov", "déc"];

function addDaysISO(iso: string, days: number): string {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

interface DuplicateTaskModalProps {
  task: Task | null;
  /** Lundi de la semaine affichée : on propose cette semaine et la suivante. */
  weekStart: string;
  todayISO: string;
  onClose: () => void;
}

export function DuplicateTaskModal({ task, weekStart, todayISO, onClose }: DuplicateTaskModalProps) {
  const duplicateTask = useWorkStore((s) => s.duplicateTask);
  const uid = useAuthStore((s) => s.user?.uid ?? "");
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => { setSelected([]); setSaving(false); }, [task?.id]);

  const weeks = [0, 1].map((w) => ({
    label: w === 0 ? "Cette semaine" : "Semaine prochaine",
    days: Array.from({ length: 7 }, (_, i) => addDaysISO(weekStart, w * 7 + i)),
  }));

  function toggle(iso: string) {
    setSelected((s) => (s.includes(iso) ? s.filter((d) => d !== iso) : [...s, iso].sort()));
  }

  async function handleSubmit() {
    if (!task || selected.length === 0) return;
    setSaving(true);
    await duplicateTask(uid, task.id, selected);
    onClose();
  }

  const n = selected.length;

  return (
    <Modal
      open={task !== null}
      onClose={onClose}
      title="Dupliquer la tâche"
      maxWidth={440}
      footer={
        <>
          <button onClick={onClose} style={{ padding: "6px 14px", border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", background: "transparent", fontSize: 13, cursor: "pointer", color: "var(--color-text-secondary)" }}>
            Annuler
          </button>
          <button
            onClick={handleSubmit} disabled={n === 0 || saving}
            style={{ padding: "6px 14px", background: n > 0 ? "#D85A30" : "var(--color-border-tertiary)", color: n > 0 ? "#fff" : "var(--color-text-tertiary)", border: "none", borderRadius: "var(--border-radius-md)", fontSize: 13, cursor: n > 0 && !saving ? "pointer" : "not-allowed", fontWeight: 500 }}
          >
            {n === 0 ? "Choisis des jours" : `Dupliquer sur ${n} jour${n > 1 ? "s" : ""}`}
          </button>
        </>
      }
    >
      {task && (
        <>
          <div style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>
            Copie de <span style={{ color: "var(--color-text-primary)", fontWeight: 500 }}>« {task.title} »</span> sur les jours choisis, en « À faire ».
          </div>

          {weeks.map((week) => (
            <div key={week.label}>
              <div style={{ fontSize: 12, fontWeight: 500, color: "var(--color-text-secondary)", marginBottom: 6 }}>{week.label}</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 5 }}>
                {week.days.map((iso, i) => {
                  const isSource = iso === task.dueDate;
                  const sel = selected.includes(iso);
                  const d = new Date(iso + "T12:00:00Z");
                  return (
                    <button
                      key={iso}
                      onClick={() => toggle(iso)}
                      disabled={isSource}
                      aria-pressed={sel}
                      title={isSource ? "Jour de la tâche" : `${SHORT_DAYS[i]} ${d.getUTCDate()} ${MONTHS_FR[d.getUTCMonth()]}`}
                      style={{
                        display: "flex", flexDirection: "column", alignItems: "center", gap: 1, padding: "6px 0",
                        border: sel ? "1px solid #D85A30" : `0.5px ${isSource ? "dashed" : "solid"} var(--color-border-secondary)`,
                        borderRadius: "var(--border-radius-md)",
                        background: sel ? "#D85A30" : "transparent",
                        color: sel ? "#fff" : isSource ? "var(--color-text-tertiary)" : "var(--color-text-primary)",
                        cursor: isSource ? "default" : "pointer",
                        fontSize: 11,
                      }}
                    >
                      <span style={{ opacity: sel ? 0.9 : 0.7 }}>{SHORT_DAYS[i]}</span>
                      <span style={{ fontSize: 14, fontWeight: 500, color: !sel && iso === todayISO ? "#D85A30" : undefined }}>{d.getUTCDate()}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>
            Le jour en pointillés est celui de la tâche d&apos;origine.
          </div>
        </>
      )}
    </Modal>
  );
}
