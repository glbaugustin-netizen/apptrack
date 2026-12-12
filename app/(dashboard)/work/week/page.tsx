"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  pointerWithin,
  rectIntersection,
  type CollisionDetection,
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
} from "@dnd-kit/core";
import { useWorkStore } from "@/lib/store/work.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { Task } from "@/lib/types/task.types";
import { formatISO, addDaysISO, weekLabelFR } from "@/lib/utils/date";
import { TaskRow } from "@/components/work/TaskRow";
import { TaskModal } from "@/components/work/TaskModal";
import { DuplicateTaskModal } from "@/components/work/DuplicateTaskModal";

// Le jour sous le pointeur gagne ; sinon (clavier, pointeur entre deux jours) celui que la tâche recouvre le plus.
const dayCollision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length > 0 ? hits : rectIntersection(args);
};

const FULL_DAYS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const MONTHS    = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

function getWeekISOs(iso: string): string[] {
  const d = new Date(iso + "T12:00:00Z");
  const day = d.getUTCDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(d);
  mon.setUTCDate(d.getUTCDate() + diffToMon);
  return Array.from({ length: 7 }, (_, i) => {
    const dd = new Date(mon);
    dd.setUTCDate(mon.getUTCDate() + i);
    return dd.toISOString().slice(0, 10);
  });
}

function formatDayHeader(iso: string): string {
  const d = new Date(iso + "T12:00:00Z");
  return `${FULL_DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

interface DragData { taskId: string; copy: boolean }

/** Tâche à glisser vers un autre jour : par sa poignée pour la déplacer, par son bouton « Dupliquer » pour la copier. */
function DraggableTaskRow({ task, copying, onToggle, onEdit, onDuplicate }: { task: Task; copying: boolean; onToggle: () => void; onEdit: () => void; onDuplicate: () => void }) {
  const move = useDraggable({ id: `move:${task.id}`, data: { taskId: task.id, copy: false } satisfies DragData });
  const copy = useDraggable({ id: `copy:${task.id}`, data: { taskId: task.id, copy: true } satisfies DragData });
  return (
    // Les deux glisser partent de la ligne entière (pour que l'aperçu ait sa taille) ; seules les poignées diffèrent.
    <div ref={(el) => { move.setNodeRef(el); copy.setNodeRef(el); }} style={{ opacity: move.isDragging && !copying ? 0.35 : 1 }}>
      <TaskRow
        task={task}
        onToggle={onToggle}
        onEdit={onEdit}
        onDuplicate={onDuplicate}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        dragHandleListeners={move.listeners as any}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        dragHandleAttributes={move.attributes as any}
        duplicateHandleRef={copy.setActivatorNodeRef}
        // Seulement la souris / le doigt : au clavier, Entrée sur le bouton doit ouvrir la fenêtre « Dupliquer ».
        duplicateHandleListeners={{ onPointerDown: copy.listeners?.onPointerDown as React.PointerEventHandler<HTMLElement> | undefined }}
      />
    </div>
  );
}

/** Un jour de la semaine : zone où déposer une tâche glissée. */
function DayDropZone({ iso, highlight, children }: { iso: string; highlight: boolean; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: iso });
  const active = isOver && highlight;
  return (
    <div
      ref={setNodeRef}
      style={{ margin: -6, padding: 6, borderRadius: "var(--border-radius-lg)", outline: active ? "1.5px dashed #D85A30" : "1.5px dashed transparent", background: active ? "#D85A3010" : "transparent", transition: "background 0.12s, outline-color 0.12s" }}
    >
      {children}
    </div>
  );
}

/** Flèche semaine précédente / suivante. Pendant un glisser, y garder la tâche fait défiler les semaines. */
function WeekArrow({ id, icon, label, dragging, onClick }: { id: string; icon: string; label: string; dragging: boolean; onClick: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  const hot = dragging && isOver;
  return (
    <button
      ref={setNodeRef}
      onClick={onClick}
      title={label}
      aria-label={label}
      style={{ width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, padding: 0, border: `0.5px solid ${hot ? "#D85A30" : "var(--color-border-secondary)"}`, borderRadius: "var(--border-radius-md)", background: hot ? "#D85A3018" : "var(--color-background-primary)", color: hot ? "#D85A30" : "var(--color-text-secondary)", fontSize: 15, cursor: "pointer", transition: "background 0.12s, color 0.12s, border-color 0.12s" }}
    >
      <i className={`ti ${icon}`} />
    </button>
  );
}

const WEEK_ARROWS = ["week-prev", "week-next"];

export default function WorkWeekPage() {
  const { tasks, toggleDone, openModal, openEditModal, closeModal, moveTask, duplicateTask } = useWorkStore();
  const uid = useAuthStore((s) => s.user?.uid ?? "");
  const [drag, setDrag] = useState<DragData | null>(null);
  // Ctrl (ou Alt) enfoncé pendant le glisser : la poignée copie au lieu de déplacer.
  const [copyKey, setCopyKey] = useState(false);
  const [duplicating, setDuplicating] = useState<Task | null>(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const flipTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Date locale (pas UTC) : sinon « aujourd'hui » est faux entre minuit et 1-2 h.
  const TODAY_ISO = useMemo(() => formatISO(new Date()), []);
  const weekISOs = useMemo(() => getWeekISOs(addDaysISO(TODAY_ISO, weekOffset * 7)), [TODAY_ISO, weekOffset]);

  const weekGroups = useMemo(
    () =>
      weekISOs.map((iso) => ({
        iso,
        label: formatDayHeader(iso),
        isToday: iso === TODAY_ISO,
        tasks: tasks.filter((t) => t.dueDate === iso).sort((a, b) => a.order - b.order),
      })),
    [tasks, weekISOs, TODAY_ISO]
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor)
  );

  const draggedTask = drag ? tasks.find((t) => t.id === drag.taskId) ?? null : null;
  const copying = drag !== null && (drag.copy || copyKey);

  useEffect(() => {
    if (!drag) return;
    const onKey = (e: KeyboardEvent) => setCopyKey(e.ctrlKey || e.altKey);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKey); };
  }, [drag]);

  function stopFlipping() {
    if (flipTimer.current) clearInterval(flipTimer.current);
    flipTimer.current = null;
  }
  useEffect(() => stopFlipping, []);

  function handleDragStart(event: DragStartEvent) {
    const e = event.activatorEvent as PointerEvent;
    // Aucune fenêtre ne doit rester ouverte (même cachée) pendant un glisser.
    if (useWorkStore.getState().isModalOpen) closeModal();
    setDuplicating(null);
    setCopyKey(Boolean(e.ctrlKey || e.altKey));
    setDrag(event.active.data.current as DragData);
  }

  // Tâche gardée sur une flèche : la semaine change toutes les 0,7 s jusqu'à ce qu'on la sorte de la flèche.
  function handleDragOver(event: DragOverEvent) {
    stopFlipping();
    const overId = event.over ? String(event.over.id) : null;
    if (overId && WEEK_ARROWS.includes(overId)) {
      const step = overId === "week-prev" ? -1 : 1;
      flipTimer.current = setInterval(() => setWeekOffset((o) => o + step), 700);
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    stopFlipping();
    setDrag(null);
    const { over } = event;
    if (!drag || !over || WEEK_ARROWS.includes(String(over.id))) return;
    const day = String(over.id);
    if (copying) {
      if (draggedTask?.dueDate !== day) duplicateTask(uid, drag.taskId, [day]);
    } else {
      moveTask(uid, drag.taskId, day);
    }
  }

  const totalTasks = weekGroups.reduce((sum, g) => sum + g.tasks.length, 0);
  const doneTasks  = weekGroups.reduce((sum, g) => sum + g.tasks.filter((t) => t.status === "done").length, 0);

  const weekStart = new Date(weekISOs[0] + "T12:00:00Z");
  const weekEnd = new Date(weekISOs[6] + "T12:00:00Z");
  const MONTHS_FR = ["jan","fév","mar","avr","mai","juin","juil","août","sep","oct","nov","déc"];
  const startMonth = weekStart.getUTCMonth() !== weekEnd.getUTCMonth() ? ` ${MONTHS_FR[weekStart.getUTCMonth()]}` : "";
  const weekRange = `${weekStart.getUTCDate()}${startMonth} – ${weekEnd.getUTCDate()} ${MONTHS_FR[weekEnd.getUTCMonth()]}`;

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        gap: 14,
        padding: 20,
        overflowY: "auto",
        background: "var(--color-background-tertiary)",
      }}
    >
      <DndContext
        sensors={sensors}
        collisionDetection={dayCollision}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={() => { stopFlipping(); setDrag(null); }}
      >
      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <WeekArrow id="week-prev" icon="ti-chevron-left" label="Semaine précédente" dragging={draggedTask !== null} onClick={() => setWeekOffset((o) => o - 1)} />
            <h1 style={{ fontSize: 18, fontWeight: 500, color: "var(--color-text-primary)", whiteSpace: "nowrap" }}>
              {weekLabelFR(weekISOs[0], TODAY_ISO)}
            </h1>
            <WeekArrow id="week-next" icon="ti-chevron-right" label="Semaine suivante" dragging={draggedTask !== null} onClick={() => setWeekOffset((o) => o + 1)} />
            {weekOffset !== 0 && (
              <button
                onClick={() => setWeekOffset(0)}
                style={{ padding: "3px 10px", border: "0.5px solid var(--color-border-secondary)", borderRadius: 20, background: "transparent", color: "var(--color-text-secondary)", fontSize: 11, cursor: "pointer", whiteSpace: "nowrap" }}
              >
                Aujourd&apos;hui
              </button>
            )}
          </div>
          <p style={{ fontSize: 12, color: "var(--color-text-secondary)", marginTop: 2 }}>
            {weekRange} · {doneTasks}/{totalTasks} terminées
          </p>
          <p style={{ fontSize: 11, color: "var(--color-text-tertiary)", marginTop: 4 }}>
            Glisse <i className="ti ti-grip-vertical" style={{ fontSize: 12, verticalAlign: -2 }} /> pour déplacer une tâche,{" "}
            <i className="ti ti-copy" style={{ fontSize: 12, verticalAlign: -2 }} /> (ou Ctrl + <i className="ti ti-grip-vertical" style={{ fontSize: 12, verticalAlign: -2 }} />) pour la copier ·
            garde-la sur ‹ › pour changer de semaine
          </p>
        </div>
        <button
          onClick={() => openModal(weekOffset === 0 ? TODAY_ISO : weekISOs[0])}
          title="Nouvelle tâche"
          aria-label="Nouvelle tâche"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "6px 12px",
            background: "#D85A30",
            color: "#fff",
            border: "none",
            borderRadius: "var(--border-radius-md)",
            fontSize: 13,
            cursor: "pointer",
            fontWeight: 500,
            flexShrink: 0,
          }}
        >
          <i className="ti ti-plus" style={{ fontSize: 14 }} />
          <span className="label-desktop-only">Nouvelle tâche</span>
        </button>
      </div>

      {/* Tous les jours de la semaine : un clic sur un jour ajoute une tâche à cette date,
          et on peut y déposer une tâche glissée depuis un autre jour */}
      {weekGroups.map(({ iso, label, isToday, tasks: dayTasks }) => {
        const dayDone = dayTasks.filter((t) => t.status === "done").length;
        return (
          <DayDropZone key={iso} iso={iso} highlight={draggedTask !== null && draggedTask.dueDate !== iso}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 8,
              }}
            >
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 500,
                  color: isToday ? "#D85A30" : "var(--color-text-secondary)",
                }}
              >
                {label}
              </span>
              {isToday && (
                <span
                  style={{
                    fontSize: 10,
                    padding: "1px 7px",
                    borderRadius: 20,
                    background: "#FAECE7",
                    color: "#993C1D",
                    fontWeight: 500,
                  }}
                >
                  Aujourd&apos;hui
                </span>
              )}
              {dayTasks.length > 0 && (
                <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>
                  {dayDone}/{dayTasks.length}
                </span>
              )}
              <button
                onClick={() => openModal(iso)}
                aria-label={`Ajouter une tâche le ${label}`}
                style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 4, padding: "2px 8px", border: "0.5px solid var(--color-border-tertiary)", borderRadius: 20, background: "transparent", color: "var(--color-text-secondary)", fontSize: 11, cursor: "pointer" }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = "#D85A30"; e.currentTarget.style.color = "#D85A30"; }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = "var(--color-border-tertiary)"; e.currentTarget.style.color = "var(--color-text-secondary)"; }}
              >
                <i className="ti ti-plus" style={{ fontSize: 12 }} />
                Ajouter
              </button>
            </div>
            {dayTasks.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {dayTasks.map((task) => (
                  <DraggableTaskRow
                    key={task.id}
                    task={task}
                    copying={copying}
                    onToggle={() => toggleDone(uid, task.id)}
                    onEdit={() => openEditModal(task)}
                    onDuplicate={() => setDuplicating(task)}
                  />
                ))}
              </div>
            ) : (
              <button
                onClick={() => openModal(iso)}
                style={{ width: "100%", padding: "9px 12px", textAlign: "left", border: "0.5px solid var(--color-border-tertiary)", borderRadius: "var(--border-radius-md)", background: "var(--color-background-primary)", color: "var(--color-text-tertiary)", fontSize: 12, cursor: "pointer" }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = "#D85A30"; e.currentTarget.style.color = "var(--color-text-secondary)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = "var(--color-border-tertiary)"; e.currentTarget.style.color = "var(--color-text-tertiary)"; }}
              >
                {draggedTask ? (copying ? "Dépose la copie ici" : "Dépose la tâche ici") : "Rien de prévu · clique pour ajouter une tâche"}
              </button>
            )}
          </DayDropZone>
        );
      })}
        <DragOverlay dropAnimation={null}>
          {draggedTask && (
            <div style={{ position: "relative", boxShadow: "0 8px 24px rgba(0,0,0,0.18)", borderRadius: "var(--border-radius-md)", cursor: copying ? "copy" : "grabbing" }}>
              <TaskRow task={draggedTask} onToggle={() => {}} />
              {copying && (
                <span style={{ position: "absolute", top: -9, left: -6, display: "flex", alignItems: "center", gap: 3, padding: "1px 8px", borderRadius: 20, background: "#D85A30", color: "#fff", fontSize: 11, fontWeight: 500 }}>
                  <i className="ti ti-copy" style={{ fontSize: 11 }} /> Copie
                </span>
              )}
            </div>
          )}
        </DragOverlay>
      </DndContext>

      <TaskModal />
      <DuplicateTaskModal
        task={duplicating}
        weekStart={weekISOs[0]}
        todayISO={TODAY_ISO}
        onClose={() => setDuplicating(null)}
      />
    </div>
  );
}
