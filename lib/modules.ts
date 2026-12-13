export type ModuleId = "habits" | "work" | "projects" | "calendar" | "tracker" | "grades" | "skills";

export interface Module {
  id: ModuleId;
  label: string;
  /** Libellé court de la barre du bas sur téléphone (sinon label). */
  shortLabel?: string;
  icon: string;
  accent: string;
  accentPastel: string;
  accentDark: string;
  path: string;
}

export const MODULES: Module[] = [
  {
    id: "habits",
    label: "Habitudes",
    icon: "ti-repeat",
    accent: "#7F77DD",
    accentPastel: "#EEEDFE",
    accentDark: "#534AB7",
    path: "/habits",
  },
  {
    id: "work",
    label: "Travail",
    icon: "ti-briefcase",
    accent: "#D85A30",
    accentPastel: "#FAECE7",
    accentDark: "#993C1D",
    path: "/work",
  },
  {
    id: "projects",
    label: "Projets",
    icon: "ti-flag-3",
    accent: "#0E9AA7",
    accentPastel: "#DFF3F4",
    accentDark: "#0A6E77",
    path: "/projects",
  },
  {
    id: "calendar",
    label: "Calendrier",
    icon: "ti-calendar",
    accent: "#378ADD",
    accentPastel: "#E6F1FB",
    accentDark: "#185FA5",
    path: "/calendar",
  },
  {
    id: "tracker",
    label: "Time Tracker",
    shortLabel: "Tracker",
    icon: "ti-clock",
    accent: "#1D9E75",
    accentPastel: "#E1F5EE",
    accentDark: "#0F6E56",
    path: "/tracker",
  },
  {
    id: "grades",
    label: "Tracking",
    icon: "ti-school",
    accent: "#D4537E",
    accentPastel: "#FBEAF0",
    accentDark: "#993556",
    path: "/grades",
  },
  {
    id: "skills",
    label: "Compétences",
    icon: "ti-hierarchy",
    accent: "#BA7517",
    accentPastel: "#FAEEDA",
    accentDark: "#854F0B",
    path: "/skills",
  },
];

export function getModuleFromPath(pathname: string): Module {
  const found = MODULES.find((m) => pathname.startsWith(m.path));
  return found ?? MODULES[0];
}
