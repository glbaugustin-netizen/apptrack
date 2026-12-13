"use client";

// Glisser-déposer des événements dans les vues Jour et Semaine :
// - tirer le bord du haut ou du bas d'un événement change son début ou sa fin ;
// - glisser le milieu le déplace (heure, et jour en vue Semaine) ;
// - un événement qui arrive sur un autre le pousse : celui-ci garde sa durée et glisse
//   plus tard (ou plus tôt), en cascade sur les suivants.
// À la souris, le glisser démarre après quelques pixels (un simple clic ouvre toujours la
// modification) ; au doigt, après un appui long, pour ne pas gêner le défilement.

import { useEffect, useRef, useState } from "react";
import { CalendarEvent } from "@/lib/types/event.types";
import { addDaysISO } from "@/lib/utils/date";

export type DragMode = "move" | "start" | "end";
export interface TimeChange { id: string; startAt: string; endAt: string }

const DAY = 24 * 60;
const SNAP = 15;             // pas du glisser, en minutes
const MOUSE_THRESHOLD = 4;   // px avant que le glisser démarre à la souris
const TOUCH_HOLD_MS = 350;   // appui long au doigt
const TOUCH_SLOP = 8;        // px de bougé toléré pendant l'appui long
const EDGE = 40;             // px près du bord de la grille où elle défile toute seule

const pad = (n: number) => String(n).padStart(2, "0");
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
const snap = (min: number) => Math.round(min / SNAP) * SNAP;

/** Minutes depuis `day` à 0 h (plus de 1440 si `at` tombe un jour suivant). */
export function minutesFrom(day: string, at: string): number {
  const days = Math.round((Date.parse(at.slice(0, 10) + "T00:00:00Z") - Date.parse(day + "T00:00:00Z")) / 86400000);
  return days * DAY + Number(at.slice(11, 13)) * 60 + Number(at.slice(14, 16));
}

/** `YYYY-MM-DDTHH:MM` pour `min` minutes après `day` à 0 h. */
function atFrom(day: string, min: number): string {
  const days = Math.floor(min / DAY);
  const rest = min - days * DAY;
  return `${days === 0 ? day : addDaysISO(day, days)}T${pad(Math.floor(rest / 60))}:${pad(rest % 60)}`;
}

/** La fin peut se tirer si l'événement finit le jour même (ou pile à minuit). */
export function canResizeEnd(ev: CalendarEvent): boolean {
  return minutesFrom(ev.startAt.slice(0, 10), ev.endAt) <= DAY;
}

/**
 * Nouveaux horaires de l'événement glissé (posé le jour `day`, de `newStart` à `newEnd` minutes)
 * et des voisins qu'il pousse. Ceux qui commencent avant lui remontent, les autres descendent.
 * Un voisin qui le chevauchait déjà avant le glisser n'est pas touché.
 */
export function planDrag(events: CalendarEvent[], dragged: CalendarEvent, day: string, newStart: number, newEnd: number): TimeChange[] {
  const fromDay = dragged.startAt.slice(0, 10);
  const oldStart = minutesFrom(fromDay, dragged.startAt);
  const oldEnd = minutesFrom(fromDay, dragged.endAt);
  const others = events
    .filter((e) => e.id !== dragged.id && !e.allDay && e.startAt.slice(0, 10) === day)
    .map((e) => ({ id: e.id, s: minutesFrom(day, e.startAt), e: minutesFrom(day, e.endAt) }))
    .filter((o) => !(day === fromDay && o.s < oldEnd && o.e > oldStart));

  const changes: TimeChange[] = [{ id: dragged.id, startAt: atFrom(day, newStart), endAt: atFrom(day, newEnd) }];

  // Vers le bas : chaque voisin recouvert repart juste après le précédent.
  let cursor = newEnd;
  for (const o of others.filter((o) => o.s >= newStart).sort((a, b) => a.s - b.s || a.e - b.e)) {
    if (o.s >= cursor) break;
    const dur = o.e - o.s;
    const s = Math.min(cursor, Math.max(DAY - dur, o.s));
    changes.push({ id: o.id, startAt: atFrom(day, s), endAt: atFrom(day, s + dur) });
    cursor = s + dur;
  }

  // Vers le haut : chaque voisin recouvert finit juste avant le suivant.
  cursor = newStart;
  for (const o of others.filter((o) => o.s < newStart).sort((a, b) => b.e - a.e || b.s - a.s)) {
    if (o.e <= cursor) break;
    const dur = o.e - o.s;
    const s = Math.max(cursor - dur, 0);
    changes.push({ id: o.id, startAt: atFrom(day, s), endAt: atFrom(day, s + dur) });
    cursor = s;
  }
  return changes;
}

interface Column { date: string; rect: DOMRect }

interface Options {
  events: CalendarEvent[];
  hourHeight: number;
  /** Grille qui défile (pour le défilement automatique près des bords). */
  scrollRef: React.RefObject<HTMLDivElement>;
  /** Colonnes de jours affichées, avec leur position à l'écran. */
  getColumns: () => Column[];
  onCommit: (changes: TimeChange[]) => void;
}

interface Session {
  ev: CalendarEvent;
  mode: DragMode;
  pointerId: number;
  touch: boolean;
  x0: number; y0: number;
  x: number; y: number;
  active: boolean;
  grab: number;      // minutes entre le début de l'événement et le point saisi
  start: number;     // horaires d'origine, en minutes depuis son jour
  end: number;
  day: string;
  changes: TimeChange[];
  timer: ReturnType<typeof setTimeout> | null;
}

export function useEventDrag({ events, hourHeight, scrollRef, getColumns, onCommit }: Options) {
  const [preview, setPreview] = useState<Map<string, TimeChange> | null>(null);
  const [dragging, setDragging] = useState<{ id: string; mode: DragMode } | null>(null);
  const session = useRef<Session | null>(null);
  // Les écouteurs posés sur window lisent toujours les dernières valeurs.
  const latest = useRef({ events, hourHeight, scrollRef, getColumns, onCommit });
  latest.current = { events, hourHeight, scrollRef, getColumns, onCommit };

  const minuteAt = (col: Column, y: number) => (y - col.rect.top) / latest.current.hourHeight * 60;

  function update() {
    const s = session.current;
    if (!s || !s.active) return;
    const cols = latest.current.getColumns();
    if (cols.length === 0) return;
    let col = cols.find((c) => c.date === s.day) ?? cols[0];
    if (s.mode === "move") {
      // Le jour sous le pointeur (le plus proche s'il sort de la grille).
      col = cols.reduce((best, c) => {
        const d = s.x < c.rect.left ? c.rect.left - s.x : s.x > c.rect.right ? s.x - c.rect.right : 0;
        const bd = s.x < best.rect.left ? best.rect.left - s.x : s.x > best.rect.right ? s.x - best.rect.right : 0;
        return d < bd ? c : best;
      });
    }
    const m = minuteAt(col, s.y);
    const dur = s.end - s.start;
    let start = s.start;
    let end = s.end;
    if (s.mode === "move") {
      start = clamp(snap(m - s.grab), 0, DAY - Math.min(dur, 60));
      end = start + dur;
    } else if (s.mode === "start") {
      start = clamp(snap(m), 0, s.end - SNAP);
    } else {
      end = clamp(snap(m), s.start + SNAP, DAY);
    }
    const day = s.mode === "move" ? col.date : s.day;
    const changes = planDrag(latest.current.events, s.ev, day, start, end);
    if (JSON.stringify(changes) !== JSON.stringify(s.changes)) {
      s.changes = changes;
      setPreview(new Map(changes.map((c) => [c.id, c])));
    }
  }

  function activate() {
    const s = session.current;
    if (!s || s.active) return;
    s.active = true;
    if (s.timer) clearTimeout(s.timer);
    s.timer = null;
    const col = latest.current.getColumns().find((c) => c.date === s.day);
    s.grab = col ? minuteAt(col, s.y0) - s.start : 0;
    document.body.style.cursor = s.mode === "move" ? "grabbing" : "ns-resize";
    if (s.touch && typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(10);
    setDragging({ id: s.ev.id, mode: s.mode });
    update();
    stopAutoScroll();
    scrollTimer.current = setInterval(autoScroll, 16);
  }

  function finish(commit: boolean) {
    const s = session.current;
    if (!s) return;
    if (s.timer) clearTimeout(s.timer);
    session.current = null;
    listeners.current?.remove();
    stopAutoScroll();
    if (s.active) {
      document.body.style.cursor = "";
      // Le clic qui suit un glisser ne doit pas ouvrir la modification ni créer un événement.
      const swallow = (e: MouseEvent) => { e.stopPropagation(); e.preventDefault(); };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 300);
      const byId = new Map(latest.current.events.map((e) => [e.id, e]));
      const changed = s.changes.filter((c) => {
        const e = byId.get(c.id);
        return e && (e.startAt !== c.startAt || e.endAt !== c.endAt);
      });
      if (commit && changed.length > 0) latest.current.onCommit(changed);
    }
    setPreview(null);
    setDragging(null);
  }

  // Écouteurs posés dès l'appui (pas au rendu suivant, sinon un geste très rapide serait raté).
  const listeners = useRef<{ add: () => void; remove: () => void } | null>(null);
  if (!listeners.current) {
    const onMove = (e: PointerEvent) => {
      const s = session.current;
      if (!s || e.pointerId !== s.pointerId) return;
      s.x = e.clientX;
      s.y = e.clientY;
      const moved = Math.hypot(s.x - s.x0, s.y - s.y0);
      if (!s.active) {
        if (s.touch) { if (moved > TOUCH_SLOP) finish(false); }   // c'est un défilement
        else if (moved > MOUSE_THRESHOLD) activate();
        return;
      }
      update();
    };
    const onUp = (e: PointerEvent) => { if (session.current?.pointerId === e.pointerId) finish(true); };
    const onCancel = (e: PointerEvent) => { if (session.current?.pointerId === e.pointerId) finish(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && session.current?.active) finish(false); };
    // Au doigt, une fois le glisser lancé, la page ne doit plus défiler.
    const onTouchMove = (e: TouchEvent) => { if (session.current?.active) e.preventDefault(); };
    const onContextMenu = (e: Event) => { if (session.current) e.preventDefault(); };
    listeners.current = {
      add: () => {
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onCancel);
        window.addEventListener("keydown", onKey);
        window.addEventListener("touchmove", onTouchMove, { passive: false });
        window.addEventListener("contextmenu", onContextMenu);
      },
      remove: () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        window.removeEventListener("keydown", onKey);
        window.removeEventListener("touchmove", onTouchMove);
        window.removeEventListener("contextmenu", onContextMenu);
      },
    };
  }

  // Défilement automatique quand on tient l'événement près du haut ou du bas de la grille.
  const scrollTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  function autoScroll() {
    const s = session.current;
    const el = latest.current.scrollRef.current;
    if (s?.active && el) {
      const r = el.getBoundingClientRect();
      const dy = s.y < r.top + EDGE ? -Math.ceil((r.top + EDGE - s.y) / 4) : s.y > r.bottom - EDGE ? Math.ceil((s.y - (r.bottom - EDGE)) / 4) : 0;
      if (dy !== 0) {
        const before = el.scrollTop;
        el.scrollTop = before + clamp(dy, -12, 12);
        if (el.scrollTop !== before) update();
      }
    }
  }
  function stopAutoScroll() {
    if (scrollTimer.current) clearInterval(scrollTimer.current);
    scrollTimer.current = null;
  }

  // Si la vue disparaît en plein glisser, on remet le curseur.
  useEffect(() => () => {
    listeners.current?.remove();
    stopAutoScroll();
    document.body.style.cursor = "";
  }, []);

  function onPointerDown(ev: CalendarEvent, mode: DragMode, e: React.PointerEvent) {
    if (e.button !== 0 || ev.allDay || session.current) return;
    e.stopPropagation();
    const day = ev.startAt.slice(0, 10);
    const touch = e.pointerType !== "mouse";
    session.current = {
      ev, mode, pointerId: e.pointerId, touch,
      x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY,
      active: false, grab: 0,
      start: minutesFrom(day, ev.startAt), end: minutesFrom(day, ev.endAt), day,
      changes: [], timer: null,
    };
    if (touch) session.current.timer = setTimeout(activate, TOUCH_HOLD_MS);
    listeners.current?.add();
  }

  /** L'événement tel qu'il faut l'afficher (avec ses horaires provisoires pendant un glisser). */
  function shown<T extends CalendarEvent>(ev: T): T {
    const c = preview?.get(ev.id);
    return c ? { ...ev, startAt: c.startAt, endAt: c.endAt } : ev;
  }

  return { dragging, preview, shown, onPointerDown };
}
