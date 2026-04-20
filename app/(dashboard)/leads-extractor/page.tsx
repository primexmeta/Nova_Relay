import {
  Plus,
  Search,
  Play,
  Pause,
  Trash2,
  Clock,
  Filter,
  MoreVertical,
  Bot,
  Calendar,
  Zap,
} from "lucide-react";
import { getLeadsTasks } from "@/lib/leads/leads.action";
import { CreateTaskModal } from "../../../components/create-task-modal";
import { TaskStatusToggle } from "../../../components/task-status-toggle";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

export default async function LeadsExtractorPage() {
  const result = await getLeadsTasks();
  const dbTasks = result.success && result.data ? result.data : [];

  // Calculate stats
  const stats = {
    total: dbTasks.length,
    active: dbTasks.filter((t) => t.status === "active").length,
    inactive: dbTasks.filter((t) => t.status === "inactive").length,
  };

  // Format tasks for display
  const tasksToDisplay = dbTasks.map((t) => ({
    id: t.id.toString(),
    prompt: t.prompt,
    platform: t.audience_type,
    status: t.status,
    startTime: new Date(t.start_time).toLocaleString(),
    endTime: t.end_time ? new Date(t.end_time).toLocaleString() : "No end time",
    gapInterval: t.gap_interval || "Not set",
    ignorePreviousRuns: t.ignore_previous_runs,
    createdAt: new Date(t.created_at).toLocaleString(),
  }));

  const platformColors: Record<string, string> = {
    whatsapp: "bg-emerald-100 text-emerald-700 border-emerald-200",
    instagram: "bg-pink-100 text-pink-700 border-pink-200",
    email: "bg-blue-100 text-blue-700 border-blue-200",
    sms: "bg-violet-100 text-violet-700 border-violet-200",
  };

  return (
    <div className="flex-1 w-full bg-gradient-to-br from-slate-50 to-slate-100/50 min-h-screen">
      {/* Header */}
      <div className="bg-white border-b shadow-sm">
        <div className="px-4 sm:px-6 lg:px-8 py-6 max-w-7xl mx-auto">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-gradient-to-br from-primary to-primary/80 text-black rounded-xl shadow-sm">
                  <Bot className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    Leads Extractor
                  </h1>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Automate your lead generation across multiple platforms
                  </p>
                </div>
              </div>
            </div>
            <CreateTaskModal />
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="px-4 sm:px-6 lg:px-8 py-6 max-w-7xl mx-auto space-y-6">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="border-0 shadow-sm bg-gradient-to-br from-blue-50 to-white">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Total Tasks
                  </p>
                  <p className="text-3xl font-bold mt-1">{stats.total}</p>
                </div>
                <div className="h-12 w-12 rounded-xl bg-blue-100 flex items-center justify-center">
                  <Zap className="h-6 w-6 text-blue-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-sm bg-gradient-to-br from-emerald-50 to-white">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Active
                  </p>
                  <p className="text-3xl font-bold mt-1 text-emerald-600">
                    {stats.active}
                  </p>
                </div>
                <div className="h-12 w-12 rounded-xl bg-emerald-100 flex items-center justify-center">
                  <Play className="h-6 w-6 text-emerald-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-sm bg-gradient-to-br from-slate-50 to-white">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Inactive
                  </p>
                  <p className="text-3xl font-bold mt-1 text-slate-600">
                    {stats.inactive}
                  </p>
                </div>
                <div className="h-12 w-12 rounded-xl bg-slate-100 flex items-center justify-center">
                  <Pause className="h-6 w-6 text-slate-600" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Tasks Table */}
        <Card className="border-0 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 border-b">
                <tr>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Task Details
                  </th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Platform
                  </th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Schedule
                  </th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-600 uppercase tracking-wider text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {tasksToDisplay.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-16 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <div className="h-16 w-16 rounded-full bg-slate-100 flex items-center justify-center">
                          <Bot className="h-8 w-8 text-slate-400" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-slate-900">
                            No tasks yet
                          </p>
                          <p className="text-xs text-slate-500 mt-1">
                            Create your first lead extraction task to get
                            started
                          </p>
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  tasksToDisplay.map((task) => (
                    <tr
                      key={task.id}
                      className="hover:bg-slate-50/50 transition-colors group"
                    >
                      <td className="px-6 py-4">
                        <div className="max-w-sm">
                          <p className="font-medium text-slate-900 truncate">
                            {task.prompt}
                          </p>
                          <div className="flex items-center gap-3 mt-1">
                            <span className="text-xs text-slate-500">
                              ID: {task.id.slice(0, 8)}...
                            </span>
                            {task.ignorePreviousRuns && (
                              <Badge variant="outline" className="text-xs">
                                Skip previous
                              </Badge>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <Badge
                          variant="outline"
                          className={`capitalize font-medium ${platformColors[task.platform] || "bg-slate-100 text-slate-700 border-slate-200"}`}
                        >
                          {task.platform}
                        </Badge>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <span
                            className={`relative flex h-2.5 w-2.5 ${task.status === "active" ? "text-emerald-500" : "text-slate-400"}`}
                          >
                            {task.status === "active" && (
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            )}
                            <span
                              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${task.status === "active" ? "bg-emerald-500" : "bg-slate-400"}`}
                            ></span>
                          </span>
                          <span className="capitalize font-medium text-sm text-slate-700">
                            {task.status}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-xs text-slate-600">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span>Start: {task.startTime}</span>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>Interval: {task.gapInterval}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <TaskStatusToggle
                            taskId={task.id}
                            status={task.status as "active" | "inactive"}
                          />
                          <button
                            className="p-1.5 text-slate-400 hover:text-destructive hover:bg-destructive/10 rounded-md transition-colors"
                            title="Delete task"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Footer */}
          {tasksToDisplay.length > 0 && (
            <div className="px-6 py-3 border-t bg-slate-50/50 flex items-center justify-between">
              <p className="text-xs text-slate-500">
                Showing {tasksToDisplay.length} of {stats.total} task
                {stats.total !== 1 ? "s" : ""}
              </p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
