import { create } from "zustand";
import { collection, getDocs, doc, setDoc, deleteDoc, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { CalendarEvent } from "@/lib/types/event.types";

function makeId() { return Math.random().toString(36).slice(2, 10); }
function toISO(d: Date) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }

type CalendarView = "month" | "week" | "day";

interface CalendarState {
  events: CalendarEvent[];
  activeView: CalendarView;
  displayedDate: string;
  isModalOpen: boolean;
  modalInitialDate: string | null;
  /** Heure de début proposée (« HH:MM ») quand on clique sur un créneau. */
  modalInitialTime: string | null;
  editingEvent: CalendarEvent | null;
  loaded: boolean;

  load: (uid: string) => Promise<void>;
  setView: (view: CalendarView) => void;
  navigate: (direction: "prev" | "next") => void;
  navigateMonth: (direction: "prev" | "next") => void;
  goToToday: () => void;
  openModal: (date?: string, time?: string) => void;
  closeModal: () => void;
  openEditModal: (event: CalendarEvent) => void;
  addEvent: (uid: string, data: Omit<CalendarEvent, "id" | "createdAt">) => Promise<void>;
  updateEvent: (uid: string, id: string, updates: Partial<Omit<CalendarEvent, "id" | "createdAt">>) => Promise<void>;
  deleteEvent: (uid: string, id: string) => Promise<void>;
  /** Nouveaux horaires de plusieurs événements d'un coup (glisser-déposer dans le calendrier). */
  moveEvents: (uid: string, changes: { id: string; startAt: string; endAt: string }[]) => Promise<void>;
}

export const useCalendarStore = create<CalendarState>((set, get) => ({
  events: [],
  activeView: "month",
  displayedDate: toISO(new Date()),
  isModalOpen: false,
  modalInitialDate: null,
  modalInitialTime: null,
  editingEvent: null,
  loaded: false,

  load: async (uid) => {
    const snap = await getDocs(collection(db, "users", uid, "events"));
    set({ events: snap.docs.map((d) => d.data() as CalendarEvent), loaded: true });
  },

  setView: (view) => set({ activeView: view }),

  navigate: (direction) => {
    const { activeView, displayedDate } = get();
    const d = new Date(displayedDate + "T12:00:00");
    const delta = direction === "next" ? 1 : -1;
    if (activeView === "month") { d.setDate(1); d.setMonth(d.getMonth() + delta); }
    else if (activeView === "week") d.setDate(d.getDate() + delta * 7);
    else d.setDate(d.getDate() + delta);
    set({ displayedDate: toISO(d) });
  },

  navigateMonth: (direction) => {
    const d = new Date(get().displayedDate + "T12:00:00");
    d.setDate(1); d.setMonth(d.getMonth() + (direction === "next" ? 1 : -1));
    set({ displayedDate: toISO(d) });
  },

  goToToday: () => set({ displayedDate: toISO(new Date()) }),

  openModal: (date, time) => set({ isModalOpen: true, modalInitialDate: date ?? null, modalInitialTime: time ?? null, editingEvent: null }),
  closeModal: () => set({ isModalOpen: false, modalInitialDate: null, modalInitialTime: null, editingEvent: null }),
  openEditModal: (event) => set({ isModalOpen: true, editingEvent: event, modalInitialDate: null, modalInitialTime: null }),

  addEvent: async (uid, data) => {
    const id = makeId();
    const event: CalendarEvent = { ...data, id, createdAt: toISO(new Date()) };
    await setDoc(doc(db, "users", uid, "events", id), event);
    set((s) => ({ events: [...s.events, event] }));
  },

  updateEvent: async (uid, id, updates) => {
    set((s) => ({ events: s.events.map((e) => e.id === id ? { ...e, ...updates } : e), isModalOpen: false, editingEvent: null }));
    await updateDoc(doc(db, "users", uid, "events", id), updates as Record<string, unknown>);
  },

  deleteEvent: async (uid, id) => {
    await deleteDoc(doc(db, "users", uid, "events", id));
    set((s) => ({ events: s.events.filter((e) => e.id !== id) }));
  },

  moveEvents: async (uid, changes) => {
    const byId = new Map(changes.map((c) => [c.id, c]));
    set((s) => ({ events: s.events.map((e) => {
      const c = byId.get(e.id);
      return c ? { ...e, startAt: c.startAt, endAt: c.endAt } : e;
    }) }));
    const batch = writeBatch(db);
    for (const c of changes) batch.update(doc(db, "users", uid, "events", c.id), { startAt: c.startAt, endAt: c.endAt });
    await batch.commit();
  },
}));
