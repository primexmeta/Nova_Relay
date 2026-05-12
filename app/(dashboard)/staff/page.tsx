import { getStaffList } from "./actions";
import { StaffClient } from "@/components/staff-client";

export default async function StaffPage() {
  const listRes = await getStaffList();
  const staff = Array.isArray(listRes?.data) ? listRes.data : [];
  const currentUserRole =
    typeof listRes?.currentUserRole === "string" ? listRes.currentUserRole : null;

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Staff Management</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage your team members and their roles
        </p>
      </div>

      <StaffClient staff={staff} currentUserRole={currentUserRole} />
    </div>
  );
}
