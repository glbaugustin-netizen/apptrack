import { create } from "zustand";
import { collection, getDocs, doc, setDoc, deleteDoc, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Task } from "@/lib/types/task.types";

function makeId() { return Math.random().toString(36).slice(2, 10); }

interface WorkState {
  tasks: Task[];
  isModalOpen: boolean;
  modalInitialDate: string | null;
  editingTask: Task | null;
  loaded: boolean;

  load: (uid: string) => Promise<void>;
  openModal: (date?: string) => void;
  closeModal: () => void;
  openEditModal: (task: Task) => void;
  addTask: (uid: string, data: Pick<Task, "title" | "priority" | "status" | "dueDate">) => Promise<void>;
  updateTask: (uid: string, id: string, updates: Partial<Omit<Task, "id" | "createdAt">>) => Promise<void>;
  deleteTask: (uid: string, id: string) => Promise<void>;
  toggleDone: (uid: string, id: string) => Promise<void>;
  moveTask: (uid: string, id: string, dueDate: string) => Promise<void>;
  duplicateTask: (uid: string, id: string, dates: string[]) => Promise<void>;
  reorderTasks: (tasks: Task[]) => void;
}

export const useWorkStore = create<WorkState>((set, get) => ({
  tasks: [],
  isModalOpen: false,
  modalInitialDate: null,
  editingTask: null,
  loaded: false,

  load: async (uid) => {
    const snap = await getDocs(collection(db, "users", uid, "tasks"));
    set({ tasks: snap.docs.map((d) => d.data() as Task), loaded: true });
  },

  openModal: (date) => set({ isModalOpen: true, modalInitialDate: date ?? null, editingTask: null }),
  closeModal: () => set({ isModalOpen: false, modalInitialDate: null, editingTask: null }),
  openEditModal: (task) => set({ isModalOpen: true, editingTask: task, modalInitialDate: null }),

  addTask: async (uid, data) => {
    const id = makeId();
    const task: Task = { id, title: data.title, status: data.status, priority: data.priority, dueDate: data.dueDate, order: get().tasks.filter((t) => t.dueDate === data.dueDate).length, createdAt: new Date().toISOString().slice(0, 10) };
    await setDoc(doc(db, "users", uid, "tasks", id), task);
    set((s) => ({ tasks: [...s.tasks, task] }));
  },

  updateTask: async (uid, id, updates) => {
    set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...updates } : t)), isModalOpen: false, editingTask: null }));
    await updateDoc(doc(db, "users", uid, "tasks", id), updates as Record<string, unknown>);
  },

  deleteTask: async (uid, id) => {
    await deleteDoc(doc(db, "users", uid, "tasks", id));
    set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }));
  },

  toggleDone: async (uid, id) => {
    const task = get().tasks.find((t) => t.id === id);
    if (!task) return;
    const newStatus = task.status === "done" ? "todo" : "done";
    set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, status: newStatus } : t)) }));
    await updateDoc(doc(db, "users", uid, "tasks", id), { status: newStatus });
  },

  // Déplace une tâche à un autre jour : elle passe en dernier dans ce jour.
  moveTask: async (uid, id, dueDate) => {
    const task = get().tasks.find((t) => t.id === id);
    if (!task || task.dueDate === dueDate) return;
    const order = get().tasks.filter((t) => t.dueDate === dueDate).length;
    set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, dueDate, order } : t)) }));
    await updateDoc(doc(db, "users", uid, "tasks", id), { dueDate, order });
  },

  // Copie une tâche (remise « à faire ») sur chacun des jours donnés, en un seul lot Firestore.
  duplicateTask: async (uid, id, dates) => {
    const task = get().tasks.find((t) => t.id === id);
    if (!task || dates.length === 0) return;
    const createdAt = new Date().toISOString().slice(0, 10);
    const copies: Task[] = dates.map((dueDate) => ({
      id: makeId(),
      title: task.title,
      status: "todo",
      priority: task.priority,
      dueDate,
      order: get().tasks.filter((t) => t.dueDate === dueDate).length,
      createdAt,
    }));
    const batch = writeBatch(db);
    copies.forEach((c) => batch.set(doc(db, "users", uid, "tasks", c.id), c));
    await batch.commit();
    set((s) => ({ tasks: [...s.tasks, ...copies] }));
  },

  reorderTasks: (tasks) => set({ tasks }),
}));
