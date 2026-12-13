"use client";

import { useGradesStore, periodInfo, currentPeriod, fmtDate } from "@/lib/store/grades.store";
import { ACCENT } from "./ui";

/** « Trimestre 2 » → « T2 » ; les autres noms restent tels quels. */
export function shortTermName(name: string): string {
  const m = name.trim().match(/^(trimestre|semestre)\s*(\d+)$/i);
  return m ? `${m[1][0].toUpperCase()}${m[2]}` : name;
}

const CHIP = (active: boolean): React.CSSProperties => ({
  padding: "5px 11px",
  borderRadius: 20,
  fontSize: 12,
  cursor: "pointer",
  whiteSpace: "nowrap",
  border: active ? `0.5px solid ${ACCENT}` : "0.5px solid var(--color-border-secondary)",
  background: active ? ACCENT : "transparent",
  color: active ? "#fff" : "var(--color-text-secondary)",
  fontWeight: active ? 500 : 400,
});

/** Choix de la période des notes : année scolaire, puis trimestre ou année entière. */
export function PeriodBar() {
  const { years, period, setPeriod, openYearModal } = useGradesStore();
  const info = periodInfo(years, period);
  const year = years.find((y) => y.id === period.yearId) ?? null;

  if (years.length === 0) {
    return (
      <button
        onClick={() => openYearModal()}
        style={{ display: "flex", alignItems: "center", gap: 8, alignSelf: "flex-start", padding: "7px 12px", borderRadius: "var(--border-radius-md)", border: "0.5px dashed var(--color-border-secondary)", background: "transparent", color: "var(--color-text-secondary)", fontSize: 12, cursor: "pointer" }}
      >
        <i className="ti ti-calendar-plus" style={{ fontSize: 15 }} />
        Créer une année scolaire et ses trimestres
      </button>
    );
  }

  function chooseYear(value: string) {
    if (value === "__new") return openYearModal();
    if (value === "__all") return setPeriod({ yearId: null, termId: null });
    const y = years.find((y) => y.id === value);
    if (!y) return;
    // Le trimestre en cours s'il fait partie de cette année, sinon l'année entière
    const now = currentPeriod([y]);
    setPeriod({ yearId: y.id, termId: now.termId });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
          <i className="ti ti-calendar" style={{ position: "absolute", left: 9, fontSize: 14, color: "var(--color-text-secondary)", pointerEvents: "none" }} />
          <select
            aria-label="Année scolaire"
            value={period.yearId ?? "__all"}
            onChange={(e) => chooseYear(e.target.value)}
            style={{ appearance: "none", WebkitAppearance: "none", padding: "5px 26px 5px 28px", borderRadius: "var(--border-radius-md)", border: "0.5px solid var(--color-border-secondary)", background: "var(--color-background-primary)", color: "var(--color-text-primary)", fontSize: 12, fontWeight: 500, cursor: "pointer" }}
          >
            {years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
            <option value="__all">Toutes les notes</option>
            <option value="__new">+ Nouvelle année…</option>
          </select>
          <i className="ti ti-chevron-down" style={{ position: "absolute", right: 8, fontSize: 12, color: "var(--color-text-secondary)", pointerEvents: "none" }} />
        </div>

        {year && (
          <>
            {year.terms.map((t) => (
              <button key={t.id} onClick={() => setPeriod({ yearId: year.id, termId: t.id })} title={`${t.name} : du ${fmtDate(t.start)} au ${fmtDate(t.end)}`} style={CHIP(period.termId === t.id)}>
                {shortTermName(t.name)}
              </button>
            ))}
            <button onClick={() => setPeriod({ yearId: year.id, termId: null })} title="Toute l'année" style={CHIP(period.termId === null)}>
              Année
            </button>
            <button
              onClick={() => openYearModal(year)}
              title="Modifier l'année et ses trimestres"
              aria-label="Modifier l'année et ses trimestres"
              style={{ width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "50%", border: "none", background: "transparent", color: "var(--color-text-secondary)", cursor: "pointer", fontSize: 15 }}
            >
              <i className="ti ti-settings" />
            </button>
          </>
        )}
      </div>
      <div style={{ fontSize: 11, color: "var(--color-text-secondary)" }}>
        {info
          ? `${info.label} · du ${fmtDate(info.from, { day: "numeric", month: "short", year: "numeric" })} au ${fmtDate(info.to, { day: "numeric", month: "short", year: "numeric" })}`
          : "Toutes tes notes, toutes années confondues"}
      </div>
    </div>
  );
}
