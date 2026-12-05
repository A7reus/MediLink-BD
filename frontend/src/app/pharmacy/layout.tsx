import { StaffShell } from "@/components/shell/StaffShell";

export default function PharmacyLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell portal="pharmacy">{children}</StaffShell>;
}
