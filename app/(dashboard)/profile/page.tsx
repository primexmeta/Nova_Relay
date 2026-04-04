import { ProfileForm } from "@/components/profile-form";
import { getUser } from "@/lib/auth.actions";
import { User } from "lucide-react";

export default async function ProfilePage() {
  const user = await getUser();

  if (!user) {
    return (
      <div className="w-full space-y-8">
        {/* Page Header */}
        <header className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
            <User className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Profile
            </h1>
            <p className="text-muted-foreground text-sm mt-0.5">
              Manage your account settings and preferences
            </p>
          </div>
        </header>
        <div className="bg-white rounded-xl border border-border overflow-hidden">
          <div className="px-6 py-5 border-b border-border">
            <h2 className="text-lg font-semibold text-foreground">
              Account Settings
            </h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              You must be logged in to view and update your profile information.
            </p>
          </div>
        </div>
      </div>
    );
  };
  
  return (
    <div className="w-full space-y-8">
      {/* Page Header */}
      <header className="flex items-center gap-4">
        <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
          <User className="h-6 w-6 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Profile
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Manage your account settings and preferences
          </p>
        </div>
      </header>

      {/* Profile Card */}
      <div className="bg-white rounded-xl border border-border overflow-hidden">
        <div className="px-6 py-5 border-b border-border">
          <h2 className="text-lg font-semibold text-foreground">
            Account Settings
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            View and update your profile information
          </p>
        </div>
        <div className="p-6">
          <ProfileForm userName={user?.full_name} userEmail={user?.email} />
        </div>
      </div>
    </div>
  );
}
