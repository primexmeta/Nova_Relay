"use client";

import { Search, SlidersHorizontal, HelpCircle, Settings, LayoutGrid } from "lucide-react";
import { useState } from "react";

export default function Topbar() {
  const [query, setQuery] = useState("");

  return (
    <div className="flex items-center gap-2 px-2 py-2 bg-[#f6f8fc]">
      {/* Search Bar */}
      <div className="flex-1 flex items-center bg-[#eaf1fb] rounded-full px-4 py-2.5 max-w-[720px] hover:bg-[#dce5f2] hover:shadow-sm transition-all group focus-within:bg-white focus-within:shadow-md">
        <Search className="w-5 h-5 text-[#444746] mr-3" />
        <input
          type="text"
          placeholder="Search mail"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="flex-1 bg-transparent outline-none text-sm text-[#1f1f1f] placeholder:text-[#444746]"
        />
        <SlidersHorizontal className="w-5 h-5 text-[#444746] cursor-pointer hover:text-[#1a1a1a]" />
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-1 ml-auto">
        <button className="p-2.5 rounded-full hover:bg-[#e8eaed] transition-colors">
          <HelpCircle className="w-5 h-5 text-[#444746]" />
        </button>
        <button className="p-2.5 rounded-full hover:bg-[#e8eaed] transition-colors">
          <Settings className="w-5 h-5 text-[#444746]" />
        </button>
        <button className="p-2.5 rounded-full hover:bg-[#e8eaed] transition-colors">
          <LayoutGrid className="w-5 h-5 text-[#444746]" />
        </button>
      </div>
    </div>
  );
}