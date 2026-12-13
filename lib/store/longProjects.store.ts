import { create } from "zustand";
import { collection, getDocs, doc, setDoc, deleteDoc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { LongProject, LongProjectStatus, ProjectStep } from "@/lib/types/longProject.types";
import { formatISO } from "@/lib/utils/date";

export function makeId() { return Math.random().toString(36).slice(2, 10); }

export type LongProjectInput = Pick<LongProject, "name" | "description" | "color" | "deadline" | "status">;

interface LongProjectsState {
  projects: LongProject[];
  loaded: boolean;
  loadError: boolean;
  /** Fenêtre de création / modification : editing null = nouveau projet. */
  modal: { editing: LongProject | null } | null;

  load: (uid: string) => Promise<void>;
  openModal: (project?: LongProject) => void;
  closeModal: () => void;
  addProject: (uid: string, data: LongProjectInput, stepNames: string[]) => Promise<string>;
  updateProject: (uid: string, id: string, updates: Partial<Omit<LongProject, "id" | "createdAt">>) => Promise<void>;
  /** Remplace les étapes (et leurs tâches) du projet. */
  setSteps: (uid: string, id: string, steps: ProjectStep[]) => Promise<void>;
  deleteProject: (uid: string, id: string) => Promise<void>;
}

export const useLongProjectsStore = create<LongProjectsState>((set, get) => ({
  projects: [],
  loaded: false,
  loadError: false,
  modal: null,

  load: async (uid) => {
    try {
      const snap = await getDocs(collection(db, "users", uid, "longProjects"));
      set({
        projects: snap.docs.map((d) => ({ description: "", deadline: null, status: "active", steps: [], ...d.data() } as unknown as LongProject)),
        loaded: true,
        loadError: false,
      });
    } catch (err) {
      console.error("Chargement des projets impossible", err);
      set({ loaded: true, loadError: true });
    }
  },

  openModal: (project) => set({ modal: { editing: project ?? null } }),
  closeModal: () => set({ modal: null }),

  addProject: async (uid, data, stepNames) => {
    const id = makeId();
    const project: LongProject = {
      id,
      ...data,
      steps: stepNames.map((name) => ({ id: makeId(), name, tasks: [] })),
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, "users", uid, "longProjects", id), project);
    set((s) => ({ projects: [...s.projects, project] }));
    return id;
  },

  updateProject: async (uid, id, updates) => {
    const before = get().projects.find((p) => p.id === id);
    set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, ...updates } : p)) }));
    try {
      await updateDoc(doc(db, "users", uid, "longProjects", id), updates as Record<string, unknown>);
    } catch (err) {
      if (before) set((s) => ({ projects: s.projects.map((p) => (p.id === id ? before : p)) }));
      throw err;
    }
  },

  setSteps: (uid, id, steps) => get().updateProject(uid, id, { steps }),

  deleteProject: async (uid, id) => {
    set((s) => ({ projects: s.projects.filter((p) => p.id !== id) }));
    await deleteDoc(doc(db, "users", uid, "longProjects", id));
  },
}));

/** Avancement : tâches faites / total. */
export function progressOf(steps: ProjectStep[]): { done: number; total: number; pct: number } {
  const tasks = steps.flatMap((s) => s.tasks);
  const done = tasks.filter((t) => t.done).length;
  return { done, total: tasks.length, pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0 };
}

/** Une étape est finie quand elle a des tâches et qu'elles sont toutes faites. */
export function stepDone(step: ProjectStep): boolean {
  return step.tasks.length > 0 && step.tasks.every((t) => t.done);
}

/** Étape en cours : la première qui n'est pas finie. */
export function currentStep(project: LongProject): { step: ProjectStep; index: number } | null {
  const index = project.steps.findIndex((s) => !stepDone(s));
  return index >= 0 ? { step: project.steps[index], index } : null;
}

/** Jours avant l'échéance (négatif = dépassée), null sans échéance. */
export function daysLeft(deadline: string | null): number | null {
  if (!deadline) return null;
  const today = new Date(formatISO(new Date()) + "T12:00:00");
  return Math.round((new Date(deadline + "T12:00:00").getTime() - today.getTime()) / 86400000);
}

export function deadlineText(deadline: string | null): string | null {
  const d = daysLeft(deadline);
  if (d === null || !deadline) return null;
  const date = new Date(deadline + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  if (d === 0) return `Échéance aujourd'hui (${date})`;
  if (d < 0) return `En retard de ${-d} j (${date})`;
  return `${date} · dans ${d} j`;
}

const STATUS_ORDER: Record<LongProjectStatus, number> = { active: 0, paused: 1, done: 2 };

/** En cours d'abord, puis en pause, puis terminés ; l'échéance la plus proche d'abord. */
export function sortProjects(projects: LongProject[]): LongProject[] {
  return projects.slice().sort((a, b) =>
    STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
    || (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999")
    || a.createdAt.localeCompare(b.createdAt));
}

export const STATUS_LABEL: Record<LongProjectStatus, string> = { active: "En cours", paused: "En pause", done: "Terminé" };
