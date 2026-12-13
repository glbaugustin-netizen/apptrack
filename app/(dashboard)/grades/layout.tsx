import { SubjectModal } from "@/components/grades/SubjectModal";
import { GradeModal } from "@/components/grades/GradeModal";
import { PronoteModal } from "@/components/grades/PronoteModal";
import { YearModal } from "@/components/grades/YearModal";

export default function GradesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <SubjectModal />
      <GradeModal />
      <PronoteModal />
      <YearModal />
    </>
  );
}
