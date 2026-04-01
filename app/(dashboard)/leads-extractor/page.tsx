import { 
  Plus, 
  Search, 
  Play, 
  Pause, 
  Trash2, 
  Clock, 
  Filter, 
  MoreVertical,
  Bot
} from "lucide-react";
import { getLeadsTasks } from "@/lib/leads/leads.action";
import { CreateTaskModal } from "../../../components/create-task-modal";
import { TaskStatusToggle } from "../../../components/task-status-toggle";

export default async function LeadsExtractorPage() {
  const result = await getLeadsTasks();
  const dbTasks = result.success && result.data ? result.data : [];

  const dummyTasks = [
    {
      id: "1",
      prompt: "Find B2B SAAS founders in New York",
      platform: "LinkedIn / Email",
      status: "active",
      startTime: "Today, 10:00 AM",
      nextRunTime: "In 2 hours",
      runs: 12,
    },
    {
      id: "2",
      prompt: "Extract real estate agents from Miami",
      platform: "WhatsApp",
      status: "inactive",
      startTime: "Yesterday",
      nextRunTime: "-",
      runs: 45,
    },
    {
      id: "3",
      prompt: "Fitness influencers with >10k followers",
      platform: "Instagram",
      status: "active",
      startTime: "Today, 09:30 AM",
      nextRunTime: "In 30 mins",
      runs: 3,
    }
  ];

  // Merge dummy tasks for visual demonstration or use real ones if they exist
  const tasksToDisplay = dbTasks.length > 0 ? dbTasks.map(t => ({
      id: t.id.toString(),
      prompt: t.prompt,
      platform: t.audience_type,
      status: t.status,
      startTime: new Date(t.start_time).toLocaleString(),
      nextRunTime: t.next_run_time ? new Date(t.next_run_time).toLocaleString() : "-",
      runs: t.run_count || 0,
  })) : dummyTasks;

  return (
    <div className="flex-1 w-full bg-slate-50/50 min-h-screen">
      {/* Header */}
      <div className="bg-white border-b px-8 py-6">
        <div className="flex items-center justify-between max-w-6xl mx-auto">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
              <span className="p-2 bg-primary/10 text-primary rounded-lg">
                <Bot className="w-6 h-6" />
              </span>
              Leads Extractor
            </h1>
            <p className="text-slate-500 mt-1">Automate your lead generation across multiple platforms.</p>
          </div>
          <CreateTaskModal />
        </div>
      </div>

      {/* Main Content */}
      <div className="p-8 max-w-6xl mx-auto space-y-6">
        {/* Filters Bar */}
        <div className="flex items-center justify-between bg-white p-2 rounded-xl border shadow-sm">
          <div className="flex items-center gap-1">
            {['All Tasks', 'WhatsApp', 'Instagram', 'Email', 'SMS'].map((tab, i) => (
              <button 
                key={tab} 
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                  i === 0 ? 'bg-slate-100 text-slate-900' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        <div className="flex items-center gap-3 pr-2 border-l pl-4">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input 
                type="text" 
                placeholder="Search prompts..." 
                className="pl-9 pr-4 py-2 text-sm border rounded-lg w-[250px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all bg-slate-50/50"
              />
            </div>
            <button className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg border bg-white transition-colors">
              <Filter className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Data Table */}
        <div className="bg-white border rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-slate-50/80 border-b uppercase text-[11px] font-semibold text-slate-500 tracking-wider">
                <tr>
                  <th className="px-6 py-4">Prompt / Target</th>
                  <th className="px-6 py-4">Platform</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4">Timing</th>
                  <th className="px-6 py-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tasksToDisplay.map((task) => (
                  <tr key={task.id} className="hover:bg-slate-50/50 transition-colors group">
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-900 max-w-[300px] truncate">{task.prompt}</div>
                      <div className="text-slate-500 text-[13px] mt-0.5">ID: #{task.id} • {task.runs} Runs</div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-700 border">
                        {task.platform}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <span className={`relative flex h-2.5 w-2.5 ${task.status === 'active' ? 'text-emerald-500' : 'text-slate-400'}`}>
                          {task.status === 'active' && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>}
                          <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${task.status === 'active' ? 'bg-emerald-500' : 'bg-slate-400'}`}></span>
                        </span>
                        <span className="capitalize font-medium text-slate-700">{task.status}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 text-slate-600">
                        <Clock className="w-4 h-4 text-slate-400" />
                        <div>
                          <div className="text-slate-900">{task.nextRunTime}</div>
                          <div className="text-[12px] text-slate-500">Started: {task.startTime}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <TaskStatusToggle taskId={task.id} status={task.status as "active" | "inactive"} />
                        <button className="p-1.5 text-slate-400 hover:text-destructive hover:bg-destructive/10 rounded-md transition-colors" title="Delete">
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors">
                          <MoreVertical className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-6 py-4 border-t bg-slate-50/50 flex items-center justify-between text-sm text-slate-500">
            <span>Showing 3 of 3 tasks</span>
            <div className="flex items-center gap-2">
              <button className="px-3 py-1.5 border rounded-lg bg-white hover:bg-slate-50 disabled:opacity-50">Previous</button>
              <button className="px-3 py-1.5 border rounded-lg bg-white hover:bg-slate-50 disabled:opacity-50">Next</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
