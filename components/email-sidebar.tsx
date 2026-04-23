"use client";

import {
  Inbox,
  Star,
  Clock,
  Send,
  FileEdit,
  ShoppingBag,
  ChevronDown,
  Plus,
  Pencil,
  Tag,
} from "lucide-react";

const folders = [
  { name: "Inbox", icon: Inbox, count: 251, active: true },
  { name: "Starred", icon: Star },
//   { name: "Snoozed", icon: Clock },
  { name: "Sent", icon: Send },
  { name: "Drafts", icon: FileEdit, count: 17 },
//   { name: "Purchases", icon: ShoppingBag, count: 5 },
];

export default function EmailSidebar({ setOpenCompose }: any) {
  return (
    <div className="w-[256px] min-w-[256px] bg-[#f6f8fc] h-full flex flex-col py-2 overflow-y-auto">
      {/* Compose Button */}
      <div className="px-4 mb-3">
        <button
          onClick={() => setOpenCompose(true)}
          className="flex items-center gap-3 bg-[#c2e7ff] hover:bg-[#a8d8f8] hover:shadow-md text-[#001d35] px-6 py-3.5 rounded-2xl transition-all font-medium text-sm shadow-sm"
        >
          <Pencil className="w-4 h-4" />
          Compose
        </button>
      </div>

      {/* Folder List */}
      <nav className="flex-1">
        {folders.map((folder) => (
          <button
            key={folder.name}
            className={`w-full flex items-center gap-4 px-6 py-1.5 text-sm transition-colors rounded-r-full ${
              folder.active
                ? "bg-[#d3e3fd] text-[#001d35] font-semibold"
                : "text-[#444746] hover:bg-[#e8eaed]"
            }`}
          >
            <folder.icon className="w-[18px] h-[18px]" />
            <span className="flex-1 text-left">{folder.name}</span>
            {folder.count && (
              <span className="text-xs font-medium">{folder.count}</span>
            )}
          </button>
        ))}

        {/* <button className="w-full flex items-center gap-4 px-6 py-1.5 text-sm text-[#444746] hover:bg-[#e8eaed] rounded-r-full">
          <ChevronDown className="w-[18px] h-[18px]" />
          <span>More</span>
        </button> */}

        {/* Labels */}
        {/* <div className="mt-4 border-t border-[#e0e0e0] pt-3">
          <div className="flex items-center justify-between px-6 mb-1">
            <span className="text-xs font-medium text-[#444746]">Labels</span>
            <Plus className="w-4 h-4 text-[#444746] cursor-pointer hover:text-[#1a1a1a]" />
          </div>
          <button className="w-full flex items-center gap-4 px-6 py-1.5 text-sm text-[#444746] hover:bg-[#e8eaed] rounded-r-full">
            <Tag className="w-[18px] h-[18px] text-green-600" />
            <span>Personal</span>
          </button>
          <button className="w-full flex items-center gap-4 px-6 py-1.5 text-sm text-[#444746] hover:bg-[#e8eaed] rounded-r-full">
            <Tag className="w-[18px] h-[18px] text-blue-600" />
            <span>Work</span>
          </button>
        </div> */}
      </nav>
    </div>
  );
}