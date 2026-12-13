import { create } from "zustand";
import { collection, getDocs, doc, setDoc, deleteDoc, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Grade, Subject, SchoolYear, GradePeriod } from "@/lib/types/grade.types";
import { formatISO } from "@/lib/utils/date";

function makeId() { return Math.random().toString(36).slice(2, 10); }

export type SubjectInput = Pick<Subject, "name" | "color" | "coefficient">;
export type GradeInput = Pick<Grade, "title" | "value" | "outOf" | "rescale" | "optional" | "coefficient" | "date">;

/** Modifications à appliquer d'un coup (synchro avec le calcul Pronote). */
export interface GradeSync {
  update: { id: string; updates: Pick<Grade, "outOf" | "coefficient" | "rescale"> }[];
  create: GradeInput[];
  remove: string[];
}

interface GradesState {
  subjects: Subject[];
  grades: Grade[];
  loaded: boolean;
  loadError: boolean;
  subjectModal: { editing: Subject | null } | null;
  gradeModal: { subjectId: string; editing: Grade | null } | null;
  pronoteModal: { subjectId: string } | null;
  years: SchoolYear[];
  period: GradePeriod;
  /** Fenêtre des années : null = fermée, editing null = nouvelle année. */
  yearModal: { editing: SchoolYear | null } | null;

  load: (uid: string) => Promise<void>;
  openSubjectModal: (subject?: Subject) => void;
  closeSubjectModal: () => void;
  openGradeModal: (subjectId: string, grade?: Grade) => void;
  closeGradeModal: () => void;
  openPronoteModal: (subjectId: string) => void;
  closePronoteModal: () => void;
  syncGrades: (uid: string, subjectId: string, sync: GradeSync) => Promise<void>;
  addSubject: (uid: string, data: SubjectInput) => Promise<string>;
  updateSubject: (uid: string, id: string, updates: SubjectInput) => Promise<void>;
  deleteSubject: (uid: string, id: string) => Promise<void>;
  addGrade: (uid: string, subjectId: string, data: GradeInput) => Promise<void>;
  updateGrade: (uid: string, id: string, updates: Partial<Omit<Grade, "id" | "subjectId" | "createdAt">>) => Promise<void>;
  deleteGrade: (uid: string, id: string) => Promise<void>;
  setPeriod: (period: GradePeriod) => void;
  openYearModal: (year?: SchoolYear) => void;
  closeYearModal: () => void;
  saveYear: (uid: string, year: Omit<SchoolYear, "createdAt"> & { createdAt?: string }) => Promise<void>;
  deleteYear: (uid: string, id: string) => Promise<void>;
}

export const useGradesStore = create<GradesState>((set, get) => ({
  subjects: [],
  grades: [],
  loaded: false,
  loadError: false,
  subjectModal: null,
  gradeModal: null,
  pronoteModal: null,
  years: [],
  period: { yearId: null, termId: null },
  yearModal: null,

  load: async (uid) => {
    // Années scolaires à part : si elles ne se chargent pas, les notes s'affichent quand même.
    getDocs(collection(db, "users", uid, "schoolYears"))
      .then((snap) => {
        const years = sortYears(snap.docs.map((d) => ({ terms: [], ...d.data() } as unknown as SchoolYear)));
        set({ years, period: currentPeriod(years) });
      })
      .catch((err) => console.error("Chargement des années scolaires impossible", err));
    try {
      const [subjectSnap, gradeSnap] = await Promise.all([
        getDocs(collection(db, "users", uid, "subjects")),
        getDocs(collection(db, "users", uid, "grades")),
      ]);
      set({
        subjects: subjectSnap.docs.map((d) => ({ coefficient: 1, ...d.data() } as Subject)),
        grades: gradeSnap.docs.map((d) => ({ title: "", outOf: 20, rescale: true, optional: false, coefficient: 1, review: "", notes: "", ...d.data() } as Grade)),
        loaded: true,
        loadError: false,
      });
    } catch (err) {
      console.error("Chargement des notes impossible", err);
      set({ loaded: true, loadError: true });
    }
  },

  openSubjectModal: (subject) => set({ subjectModal: { editing: subject ?? null } }),
  closeSubjectModal: () => set({ subjectModal: null }),
  openGradeModal: (subjectId, grade) => set({ gradeModal: { subjectId, editing: grade ?? null } }),
  closeGradeModal: () => set({ gradeModal: null }),
  openPronoteModal: (subjectId) => set({ pronoteModal: { subjectId } }),
  closePronoteModal: () => set({ pronoteModal: null }),

  // Tout part dans un seul lot Firestore : soit tout est enregistré, soit rien
  syncGrades: async (uid, subjectId, sync) => {
    const now = new Date().toISOString();
    const created: Grade[] = sync.create.map((data) => ({ id: makeId(), subjectId, ...data, review: "", notes: "", createdAt: now }));
    const batch = writeBatch(db);
    sync.update.forEach(({ id, updates }) => batch.update(doc(db, "users", uid, "grades", id), updates));
    created.forEach((g) => batch.set(doc(db, "users", uid, "grades", g.id), g));
    sync.remove.forEach((id) => batch.delete(doc(db, "users", uid, "grades", id)));
    await batch.commit();

    const updates = new Map(sync.update.map((u) => [u.id, u.updates]));
    const removed = new Set(sync.remove);
    set((s) => ({
      grades: [
        ...s.grades.filter((g) => !removed.has(g.id)).map((g) => ({ ...g, ...updates.get(g.id) })),
        ...created,
      ],
    }));
  },

  addSubject: async (uid, data) => {
    const id = makeId();
    const subject: Subject = { id, ...data, createdAt: new Date().toISOString() };
    await setDoc(doc(db, "users", uid, "subjects", id), subject);
    set((s) => ({ subjects: [...s.subjects, subject] }));
    return id;
  },

  updateSubject: async (uid, id, updates) => {
    await updateDoc(doc(db, "users", uid, "subjects", id), updates);
    set((s) => ({ subjects: s.subjects.map((x) => (x.id === id ? { ...x, ...updates } : x)) }));
  },

  // Supprime aussi toutes les notes de la matière
  deleteSubject: async (uid, id) => {
    const batch = writeBatch(db);
    batch.delete(doc(db, "users", uid, "subjects", id));
    get().grades.filter((g) => g.subjectId === id).forEach((g) => batch.delete(doc(db, "users", uid, "grades", g.id)));
    set((s) => ({ subjects: s.subjects.filter((x) => x.id !== id), grades: s.grades.filter((g) => g.subjectId !== id) }));
    await batch.commit();
  },

  addGrade: async (uid, subjectId, data) => {
    const id = makeId();
    const grade: Grade = { id, subjectId, ...data, review: "", notes: "", createdAt: new Date().toISOString() };
    await setDoc(doc(db, "users", uid, "grades", id), grade);
    set((s) => ({ grades: [...s.grades, grade] }));
  },

  updateGrade: async (uid, id, updates) => {
    if (!get().grades.some((g) => g.id === id)) return;
    set((s) => ({ grades: s.grades.map((g) => (g.id === id ? { ...g, ...updates } : g)) }));
    await updateDoc(doc(db, "users", uid, "grades", id), updates);
  },

  deleteGrade: async (uid, id) => {
    set((s) => ({ grades: s.grades.filter((g) => g.id !== id) }));
    await deleteDoc(doc(db, "users", uid, "grades", id));
  },

  setPeriod: (period) => set({ period }),
  openYearModal: (year) => set({ yearModal: { editing: year ?? null } }),
  closeYearModal: () => set({ yearModal: null }),

  // Crée ou remplace l'année (avec ses trimestres) ; une nouvelle année devient la période affichée.
  saveYear: async (uid, data) => {
    const isNew = !get().years.some((y) => y.id === data.id);
    const year: SchoolYear = {
      id: data.id,
      name: data.name,
      terms: data.terms.slice().sort((a, b) => a.start.localeCompare(b.start)),
      createdAt: data.createdAt ?? new Date().toISOString(),
    };
    await setDoc(doc(db, "users", uid, "schoolYears", year.id), year);
    set((s) => {
      const years = sortYears([...s.years.filter((y) => y.id !== year.id), year]);
      let period = s.period;
      if (isNew) period = currentPeriod([year]);
      else if (period.yearId === year.id && period.termId && !year.terms.some((t) => t.id === period.termId)) period = { yearId: year.id, termId: null };
      return { years, period };
    });
  },

  deleteYear: async (uid, id) => {
    await deleteDoc(doc(db, "users", uid, "schoolYears", id));
    set((s) => {
      const years = s.years.filter((y) => y.id !== id);
      return { years, period: s.period.yearId === id ? currentPeriod(years) : s.period };
    });
  },
}));

export function newId() { return makeId(); }

/** Années de la plus récente à la plus ancienne. */
function sortYears(years: SchoolYear[]): SchoolYear[] {
  return years.slice().sort((a, b) => (yearRange(b)?.from ?? "").localeCompare(yearRange(a)?.from ?? "") || b.createdAt.localeCompare(a.createdAt));
}

/** Du début du premier trimestre à la fin du dernier. */
export function yearRange(year: SchoolYear): { from: string; to: string } | null {
  if (year.terms.length === 0) return null;
  return {
    from: year.terms.reduce((m, t) => (t.start < m ? t.start : m), year.terms[0].start),
    to: year.terms.reduce((m, t) => (t.end > m ? t.end : m), year.terms[0].end),
  };
}

/** Période à afficher au chargement : le trimestre d'aujourd'hui, sinon son année, sinon la plus récente. */
export function currentPeriod(years: SchoolYear[]): GradePeriod {
  const today = formatISO(new Date());
  for (const y of years) {
    const t = y.terms.find((t) => t.start <= today && today <= t.end);
    if (t) return { yearId: y.id, termId: t.id };
  }
  const inYear = years.find((y) => { const r = yearRange(y); return r && r.from <= today && today <= r.to; });
  if (inYear) return { yearId: inYear.id, termId: null };
  return years.length > 0 ? { yearId: years[0].id, termId: null } : { yearId: null, termId: null };
}

/** Dates couvertes par la période (null = toutes les notes) et son nom. */
export function periodInfo(years: SchoolYear[], period: GradePeriod): { from: string; to: string; label: string; year: SchoolYear } | null {
  if (!period.yearId) return null;
  const year = years.find((y) => y.id === period.yearId);
  if (!year) return null;
  if (period.termId) {
    const t = year.terms.find((t) => t.id === period.termId);
    if (t) return { from: t.start, to: t.end, label: `${t.name} · ${year.name}`, year };
  }
  const r = yearRange(year);
  return r ? { ...r, label: `Année ${year.name}`, year } : null;
}

/** Notes de la période (toutes si aucune période). */
export function gradesInPeriod(grades: Grade[], info: { from: string; to: string } | null): Grade[] {
  return info ? grades.filter((g) => g.date >= info.from && g.date <= info.to) : grades;
}

/** Notes de la période choisie, à utiliser dans les pages du module. */
export function usePeriodGrades(): { grades: Grade[]; info: ReturnType<typeof periodInfo> } {
  const { grades, years, period } = useGradesStore();
  const info = periodInfo(years, period);
  return { grades: gradesInPeriod(grades, info), info };
}

export interface TermOption { key: string; label: string; start: string; end: string; current: boolean }

/**
 * Trimestres à proposer pour une note : celui d'aujourd'hui en premier, puis les autres
 * de la même année, puis ceux des autres années (les plus récentes d'abord).
 */
export function termOptions(years: SchoolYear[]): TermOption[] {
  const today = formatISO(new Date());
  const all = years.flatMap((y) => y.terms.map((t) => ({
    key: `${y.id}:${t.id}`, yearId: y.id, label: `${t.name} · ${y.name}`, start: t.start, end: t.end, current: t.start <= today && today <= t.end,
  })));
  const cur = all.find((o) => o.current);
  const yearOrder = (id: string) => (cur && id === cur.yearId ? -1 : years.findIndex((y) => y.id === id));
  return all
    .slice()
    .sort((a, b) => Number(b.current) - Number(a.current) || yearOrder(a.yearId) - yearOrder(b.yearId) || a.start.localeCompare(b.start))
    .map(({ key, label, start, end, current }) => ({ key, label: current ? `${label} (en cours)` : label, start, end, current }));
}

/** Date à garder ou proposer dans un trimestre : la date actuelle si elle y est, sinon aujourd'hui, sinon le bord le plus proche. */
export function dateInTerm(date: string, term: { start: string; end: string }): string {
  if (date && date >= term.start && date <= term.end) return date;
  return defaultGradeDate({ from: term.start, to: term.end });
}

/** Date proposée pour une nouvelle note : aujourd'hui, ou la fin de la période choisie si aujourd'hui n'en fait pas partie. */
export function defaultGradeDate(info: { from: string; to: string } | null): string {
  const today = formatISO(new Date());
  if (!info || (today >= info.from && today <= info.to)) return today;
  return today < info.from ? info.from : info.to;
}

/** Note ramenée sur 20. */
export function onTwenty(g: Pick<Grade, "value" | "outOf">): number {
  return (g.value / g.outOf) * 20;
}

/**
 * Moyenne /20 calculée comme Pronote, null s'il n'y a aucune note :
 * somme(coef × note) / somme(coef × barème) × 20, où une note « ramenée sur 20 »
 * compte comme une note sur 20 et les autres au prorata de leur barème.
 */
function weightedAverage(grades: Grade[]): number | null {
  let points = 0, max = 0;
  for (const g of grades) {
    const scaled = g.rescale || g.outOf === 20;
    points += g.coefficient * (scaled ? onTwenty(g) : g.value);
    max += g.coefficient * (scaled ? 20 : g.outOf);
  }
  return max > 0 ? (points / max) * 20 : null;
}

/**
 * Notes qui comptent dans la moyenne, comme Pronote : une note facultative ne compte
 * que si elle fait monter la moyenne. Sans note obligatoire, le réglage ne s'applique
 * pas et tout compte (le « (nf) » de Pronote).
 */
export function countedGrades(grades: Grade[]): Grade[] {
  const required = grades.filter((g) => !g.optional);
  const optional = grades.filter((g) => g.optional);
  if (required.length === 0 || optional.length === 0) return grades;
  let counted = required;
  let average = weightedAverage(counted) ?? 0;
  // Les meilleures d'abord : chacune n'est gardée que si elle améliore la moyenne obtenue
  for (const g of optional.slice().sort((a, b) => onTwenty(b) - onTwenty(a))) {
    const next = weightedAverage([...counted, g]) ?? 0;
    if (next > average) { counted = [...counted, g]; average = next; }
  }
  return counted;
}

export function subjectAverage(grades: Grade[]): number | null {
  return weightedAverage(countedGrades(grades));
}

/** Moyenne générale /20 pondérée par les coefficients des matières qui ont au moins une note. */
export function generalAverage(subjects: Subject[], grades: Grade[]): number | null {
  let sum = 0, weight = 0;
  for (const s of subjects) {
    const avg = subjectAverage(grades.filter((g) => g.subjectId === s.id));
    if (avg === null) continue;
    sum += avg * s.coefficient;
    weight += s.coefficient;
  }
  return weight > 0 ? sum / weight : null;
}

/** Ordre chronologique (date de l'éval, puis ordre de saisie). */
export function sortGrades(grades: Grade[]): Grade[] {
  return grades.slice().sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

export function sortSubjects(subjects: Subject[]): Subject[] {
  return subjects.slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function gradeTitle(g: Pick<Grade, "title" | "date">): string {
  return g.title.trim() || `Évaluation du ${fmtDate(g.date)}`;
}

/** Moyenne affichée comme sur un bulletin : 14,50 */
export function fmtAvg(n: number): string {
  return n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Nombre sans zéros inutiles : 15,5 */
export function fmtNum(n: number): string {
  return n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
}

export function fmtDelta(n: number): string {
  const r = Math.round(n * 100) / 100;
  if (r === 0) return "0";
  return `${r > 0 ? "+" : "−"}${fmtNum(Math.abs(r))}`;
}

export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }): string {
  return new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", opts);
}

/** Note tapée comme sur Pronote : « 15,50/17 » → 15,5 sur 17, « 15,5 » → sur 20. null si illisible. */
export function parseGradeInput(s: string): { value: number; outOf: number } | null {
  const [left, right, ...rest] = s.split("/");
  if (rest.length) return null;
  const value = parseNum(left ?? "");
  const outOf = right === undefined ? 20 : parseNum(right);
  return value === null || outOf === null ? null : { value, outOf };
}

/** Accepte "15,5" comme "15.5" ; null si la saisie n'est pas un nombre. */
export function parseNum(s: string): number | null {
  const t = s.trim().replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
