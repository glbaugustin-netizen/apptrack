export interface Subject {
  id: string;
  name: string;
  color: string;
  coefficient: number; // poids dans la moyenne générale
  createdAt: string;
}

export interface Grade {
  id: string;
  subjectId: string;
  title: string;
  value: number;
  outOf: number;       // barème (20 par défaut)
  rescale: boolean;    // ramenée sur 20 (option Pronote) ; sinon compte au prorata de son barème
  optional: boolean;   // facultative (option Pronote) : ne compte que si elle fait monter la moyenne
  coefficient: number;
  date: string;        // "YYYY-MM-DD"
  review: string;      // ce que je dois revoir
  notes: string;       // espace d'écriture libre
  createdAt: string;
}

/** Trimestre (ou toute période) d'une année scolaire : une note y est classée d'après sa date. */
export interface Term {
  id: string;
  name: string;   // « Trimestre 1 »
  start: string;  // "YYYY-MM-DD" inclus
  end: string;    // "YYYY-MM-DD" inclus
}

/** Année scolaire (collection `schoolYears`, ajoutée en décembre 2026). */
export interface SchoolYear {
  id: string;
  name: string;   // « 2026-2027 »
  terms: Term[];  // triés par date de début
  createdAt: string;
}

/** Période affichée : toutes les notes, une année entière ou un trimestre. */
export type GradePeriod = { yearId: null; termId: null } | { yearId: string; termId: string | null };
