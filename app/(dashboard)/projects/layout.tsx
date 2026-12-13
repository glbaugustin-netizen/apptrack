import { LongProjectModal } from "@/components/projects/LongProjectModal";

export default function ProjectsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <LongProjectModal />
    </>
  );
}
