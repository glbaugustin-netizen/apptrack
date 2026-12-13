// Projets long terme (module « Projets »), collection Firestore `longProjects` (ajoutée en décembre 2026).
// À ne pas confondre avec `projects`, les projets du Time Tracker.
// Un projet garde ses étapes et leurs tâches dans un seul document.

export interface ProjectTask {
  id: string;
  title: string;
  done: boolean;
  dueDate: string | null; // "YYYY-MM-DD"
  doneAt: string | null;  // "YYYY-MM-DD"
}

export interface ProjectStep {
  id: string;
  name: string;
  tasks: ProjectTask[];
}

export type LongProjectStatus = "active" | "paused" | "done";

export interface LongProject {
  id: string;
  name: string;
  description: string;
  color: string;
  status: LongProjectStatus;
  deadline: string | null; // "YYYY-MM-DD"
  steps: ProjectStep[];
  createdAt: string;
}

export const LONG_PROJECT_COLORS = [
  "#0E9AA7", "#7F77DD", "#D85A30", "#378ADD", "#1D9E75", "#D4537E", "#BA7517", "#E24B4A",
] as const;
