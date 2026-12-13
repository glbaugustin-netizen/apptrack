"use client";

import { useState, useRef, useEffect } from "react";
import { useCalendarStore } from "@/lib/store/calendar.store";
import { CATEGORY_CONFIG } from "@/lib/types/event.types";
import { formatISO } from "@/lib/utils/date";
import { useAuthStore } from "@/lib/store/auth.store";
import { useEventDrag, canResizeEnd } from "./useEventDrag";

const TODAY = formatISO(new Date());
const MONTH_FR = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const MONTH_SHORT_FR = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const DAY_FR = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const HOUR_HEIGHT = 56;
// Toute la journée, de 0 h à 24 h ; la vue s'ouvre vers 7 h (ou l'heure actuelle aujourd'hui).
const START_HOUR = 0;
const END_HOUR = 23;
const SCROLL_TO_HOUR = 7;

function eventTopPx(startAt: string): number {
  const [h, m] = startAt.slice(11, 16).split(":").map(Number);
  return (h - START_HOUR + m / 60) * HOUR_HEIGHT;
}

const SLOT_MIN = 30;
const SLOT_HEIGHT = HOUR_HEIGHT * SLOT_MIN / 60;
const SLOT_COUNT = (END_HOUR - START_HOUR + 1) * 60 / SLOT_MIN;

// Créneau (index de demi-heure depuis START_HOUR) sous le pointeur.
function slotAt(e: React.MouseEvent<HTMLElement>): number {
  const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
  return Math.min(Math.max(Math.floor(y / SLOT_HEIGHT), 0), SLOT_COUNT - 1);
}

function slotTime(slot: number): string {
  const min = START_HOUR * 60 + slot * SLOT_MIN;
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

function eventHeightPx(startAt: string, endAt: string): number {
  const [sh, sm] = startAt.slice(11, 16).split(":").map(Number);
  const [eh, em] = endAt.slice(11, 16).split(":").map(Number);
  // Fin un autre jour (après minuit) : on s'arrête en bas de la journée.
  if (endAt.slice(0, 10) > startAt.slice(0, 10)) return Math.max((24 - (sh + sm / 60)) * HOUR_HEIGHT, 20);
  return Math.max(((eh + em / 60) - (sh + sm / 60)) * HOUR_HEIGHT, 24);
}

function ViewToggle({ activeView, setView }: { activeView: string; setView: (v: "month" | "week" | "day") => void }) {
  return (
    <div style={{ display: "flex", border: "0.5px solid var(--color-border-tertiary)", borderRadius: "var(--border-radius-md)", overflow: "hidden" }}>
      {(["month", "week", "day"] as const).map((v, i) => {
        const labels = ["Mois", "Semaine", "Jour"];
        const active = activeView === v;
        return (
          <button
            key={v}
            onClick={() => setView(v)}
            style={{
              padding: "4px 12px", fontSize: 12, cursor: "pointer",
              background: active ? "var(--color-background-secondary)" : "transparent",
              color: active ? "var(--color-text-primary)" : "var(--color-text-secondary)",
              fontWeight: active ? 500 : 400,
              border: "none",
              borderRight: i < 2 ? "0.5px solid var(--color-border-tertiary)" : "none",
            }}
          >
            {labels[i]}
          </button>
        );
      })}
    </div>
  );
}

export function DayView() {
  const { events, displayedDate, activeView, navigate, goToToday, openModal, openEditModal, setView, moveEvents } = useCalendarStore();
  const uid = useAuthStore((s) => s.user?.uid ?? "");
  const [year, month, day] = displayedDate.split("-").map(Number);
  const dayName = DAY_FR[new Date(year, month - 1, day).getDay()];
  const isToday = displayedDate === TODAY;
  const hours = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => i + START_HOUR);
  const totalHeight = hours.length * HOUR_HEIGHT;
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const colRef = useRef<HTMLDivElement>(null);
  const drag = useEventDrag({
    events,
    hourHeight: HOUR_HEIGHT,
    scrollRef: gridRef,
    getColumns: () => colRef.current ? [{ date: displayedDate, rect: colRef.current.getBoundingClientRect() }] : [],
    onCommit: (changes) => moveEvents(uid, changes),
  });

  // À l'ouverture (et quand on change de jour/semaine) : défile jusqu'à 7 h, ou une heure avant maintenant si on regarde aujourd'hui.
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const hour = displayedDate === formatISO(new Date()) ? Math.max(new Date().getHours() - 1, 0) : SCROLL_TO_HOUR;
    el.scrollTop = (hour - START_HOUR) * HOUR_HEIGHT;
  }, [displayedDate]);

  // Pendant un glisser, les événements s'affichent à leurs horaires provisoires.
  const dayEvents = events.map(drag.shown).filter((ev) => {
    if (ev.startAt.slice(0, 10) !== displayedDate) return false;
    const h = parseInt(ev.startAt.slice(11, 13));
    return h >= START_HOUR && h <= END_HOUR;
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      {/* Header */}
      <div className="cal-header" style={{
        display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", rowGap: 10, columnGap: 8,
        padding: "14px 20px 12px",
        borderBottom: "0.5px solid var(--color-border-tertiary)",
        background: "var(--color-background-primary)",
        flexShrink: 0,
      }}>
        <div className="cal-header-nav" style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <button onClick={() => navigate("prev")} style={{ width: 28, height: 28, border: "0.5px solid var(--color-border-tertiary)", borderRadius: "var(--border-radius-md)", background: "transparent", cursor: "pointer", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>
            <i className="ti ti-chevron-left" />
          </button>
          <button onClick={() => navigate("next")} style={{ width: 28, height: 28, border: "0.5px solid var(--color-border-tertiary)", borderRadius: "var(--border-radius-md)", background: "transparent", cursor: "pointer", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>
            <i className="ti ti-chevron-right" />
          </button>
          <button onClick={goToToday} style={{ padding: "4px 10px", border: "0.5px solid var(--color-border-tertiary)", borderRadius: "var(--border-radius-md)", background: "transparent", cursor: "pointer", color: "var(--color-text-secondary)", fontSize: 12 }}>
            Aujourd&apos;hui
          </button>
          <span className="cal-header-title" style={{ fontSize: 16, fontWeight: 500, color: "var(--color-text-primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>
            <span className="label-desktop-only">{dayName} {day} {MONTH_FR[month - 1]} {year}</span>
            <span className="label-mobile-only">{dayName.slice(0, 3)}. {day} {MONTH_SHORT_FR[month - 1]} {year}</span>
          </span>
        </div>
        <div className="cal-header-actions" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <ViewToggle activeView={activeView} setView={setView} />
          <button onClick={() => openModal(displayedDate)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", background: "#378ADD", color: "#fff", border: "none", borderRadius: "var(--border-radius-md)", fontSize: 13, cursor: "pointer", fontWeight: 500 }}>
            <i className="ti ti-plus" style={{ fontSize: 14 }} />
            <span className="label-desktop-only">Nouvel événement</span>
          </button>
        </div>
      </div>

      {/* Day info bar */}
      <div style={{
        padding: "10px 20px", borderBottom: "0.5px solid var(--color-border-tertiary)",
        background: "var(--color-background-primary)", flexShrink: 0,
        display: "flex", alignItems: "center", gap: 10,
      }}>
        <span style={{
          width: 32, height: 32, borderRadius: "50%",
          background: isToday ? "#378ADD" : "transparent",
          color: isToday ? "#fff" : "var(--color-text-primary)",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 16, fontWeight: 500, flexShrink: 0,
        }}>
          {day}
        </span>
        <span style={{ fontSize: 14, color: "var(--color-text-secondary)" }}>{dayName}</span>
        {isToday && (
          <span style={{ fontSize: 11, fontWeight: 500, color: "#378ADD", background: "#E6F1FB", padding: "2px 8px", borderRadius: 10 }}>
            Aujourd&apos;hui
          </span>
        )}
        <span style={{ fontSize: 13, color: "var(--color-text-tertiary)", marginLeft: "auto" }}>
          {dayEvents.length} événement{dayEvents.length !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Time grid */}
      {/* Grille des heures : défile seule, l'en-tête reste visible */}
      <div ref={gridRef} style={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
        <div style={{ display: "grid", gridTemplateColumns: "48px 1fr" }}>
          {/* Hour labels */}
          <div>
            {hours.map((h) => (
              <div key={h} style={{ height: HOUR_HEIGHT, display: "flex", alignItems: "flex-start", paddingTop: 2, paddingRight: 8, justifyContent: "flex-end" }}>
                <span style={{ fontSize: 10, color: "var(--color-text-tertiary)" }}>{h}h</span>
              </div>
            ))}
          </div>

          {/* Single day column */}
          {/* Cliquer sur un créneau libre crée un événement à cette heure */}
          <div
            ref={colRef}
            onClick={(e) => openModal(displayedDate, slotTime(slotAt(e)))}
            onMouseMove={(e) => setHoverSlot(slotAt(e))}
            onMouseLeave={() => setHoverSlot(null)}
            title="Clique pour ajouter un événement à cette heure"
            style={{ position: "relative", borderLeft: "0.5px solid var(--color-border-tertiary)", height: totalHeight, cursor: "pointer" }}
          >
            {hours.map((h) => (
              <div key={h} style={{ position: "absolute", top: (h - START_HOUR) * HOUR_HEIGHT, left: 0, right: 0, height: "0.5px", background: "var(--color-border-tertiary)" }} />
            ))}
            {hoverSlot !== null && !drag.dragging && (
              <div style={{ position: "absolute", left: 8, right: 8, top: hoverSlot * SLOT_HEIGHT + 1, height: SLOT_HEIGHT - 2, borderRadius: 4, background: "#378ADD14", border: "1px dashed #378ADD88", display: "flex", alignItems: "center", gap: 5, padding: "0 8px", fontSize: 11, color: "#378ADD", pointerEvents: "none" }}>
                <i className="ti ti-plus" style={{ fontSize: 12 }} />
                {slotTime(hoverSlot)}
              </div>
            )}
            {dayEvents.map((shownEv) => {
              const ev = events.find((e) => e.id === shownEv.id) ?? shownEv;
              const cat = CATEGORY_CONFIG[ev.category];
              const h = eventHeightPx(shownEv.startAt, shownEv.endAt);
              const isDragged = drag.dragging?.id === ev.id;
              const pushed = !!drag.dragging && !isDragged && !!drag.preview?.has(ev.id);
              return (
                <div
                  key={ev.id}
                  className="ev-block"
                  onPointerDown={(e) => drag.onPointerDown(ev, "move", e)}
                  onClick={(e) => { e.stopPropagation(); openEditModal(ev); }}
                  onMouseMove={(e) => { e.stopPropagation(); setHoverSlot(null); }}
                  title={`« ${ev.title} » : clique pour modifier, glisse pour déplacer`}
                  style={{
                    position: "absolute", left: 8, right: 8, top: eventTopPx(shownEv.startAt), height: h,
                    background: cat.bg, color: cat.text, borderLeft: `3px solid ${ev.color}`, borderRadius: 4, padding: "4px 8px", overflow: "hidden",
                    cursor: isDragged ? (drag.dragging?.mode === "move" ? "grabbing" : "ns-resize") : "pointer",
                    zIndex: isDragged ? 3 : pushed ? 2 : 1,
                    outline: isDragged || pushed ? `1.5px solid ${ev.color}` : "none",
                    opacity: isDragged ? 0.92 : 1,
                    transition: drag.dragging && !isDragged ? "top 120ms ease, height 120ms ease" : "none",
                  }}
                >
                  {h >= 32 && <div className="ev-handle ev-handle-top" onPointerDown={(e) => drag.onPointerDown(ev, "start", e)} title="Tire pour changer l'heure de début" />}
                  {canResizeEnd(ev) && <div className="ev-handle ev-handle-bottom" onPointerDown={(e) => drag.onPointerDown(ev, "end", e)} title="Tire pour changer l'heure de fin" />}
                  <div style={{ fontSize: 12, fontWeight: 500, color: cat.text }}>{ev.title}</div>
                  <div style={{ fontSize: 10, color: cat.text, opacity: 0.8 }}>{shownEv.startAt.slice(11, 16)} – {shownEv.endAt.slice(11, 16)}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
