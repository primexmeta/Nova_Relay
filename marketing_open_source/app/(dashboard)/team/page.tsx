import { getPageAccess, getTeam } from "@/app/workspace-actions";
import { TeamView } from "@/components/team-view";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const team = await getTeam();
  const access = team.canEditPageAccess ? await getPageAccess() : [];

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Team</h1>
        <p className="text-sm text-muted-foreground mt-1">
          People in <span className="font-medium text-foreground">{team.workspaceName}</span>, what they can do, and which pages they can open
        </p>
      </div>

      <TeamView team={team} pageAccess={access} />
    </div>
  );
}
