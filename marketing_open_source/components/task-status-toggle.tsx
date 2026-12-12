"use client"

import { useState } from "react";
import { Play, Pause, Loader2 } from "lucide-react";
import { updateLeadsTask } from "@/lib/leads/leads.action";
import { toast } from "sonner";

export function TaskStatusToggle({ 
  taskId, 
  status 
}: { 
  taskId: string; 
  status: "active" | "inactive" 
}) {
  const [isUpdating, setIsUpdating] = useState(false);

  const toggleStatus = async () => {
    setIsUpdating(true);
    const newStatus = status === "active" ? "inactive" : "active";
    
    const result = await updateLeadsTask(taskId, { status: newStatus });
    
    setIsUpdating(false);

    if (result.success) {
      toast.success(`Task ${newStatus === "active" ? "Resumed" : "Paused"}!`);
    } else {
      toast.error(typeof result.error === "string" ? result.error : "Failed to update status");
    }
  };

  return (
    <button 
      onClick={toggleStatus}
      disabled={isUpdating}
      className={`p-1.5 rounded-md transition-colors flex items-center justify-center disabled:opacity-50 ${
        status === "active" 
          ? "text-amber-500 hover:bg-amber-500/10" 
          : "text-emerald-500 hover:bg-emerald-500/10"
      }`} 
      title={status === "active" ? "Pause Task" : "Resume Task"}
    >
      {isUpdating ? (
        <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
      ) : status === "active" ? (
        <Pause className="w-4 h-4" />
      ) : (
        <Play className="w-4 h-4 ml-0.5" />
      )}
    </button>
  );
}
