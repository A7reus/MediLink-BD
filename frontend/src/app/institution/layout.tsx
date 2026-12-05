import { StaffShell } from "@/components/shell/StaffShell";

export default function InstitutionLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell portal="institution">{children}</StaffShell>;
}
