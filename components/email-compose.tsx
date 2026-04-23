"use client";

import { useState } from "react";
import {
  X,
  Minus,
  Maximize2,
  Paperclip,
  Link,
  Smile,
  MoreVertical,
  Trash2,
} from "lucide-react";

export default function ComposeModal({ open, setOpen }: any) {
  const [minimized, setMinimized] = useState(false);
  const [maximized, setMaximized] = useState(false);

  if (!open) return null;

  return (
    <div
      className={`fixed bg-white shadow-2xl border border-[#d3d3d3] z-50 flex flex-col transition-all duration-300
      ${
        maximized
          ? "top-0 left-0 w-full h-full rounded-none"
          : minimized
          ? "bottom-0 right-5 w-[250px] h-[50px] rounded-t-lg"
          : "bottom-0 right-20 w-[500px] rounded-t-lg"
      }`}
    >
      {/* Header */}
      <div
        onClick={() => minimized && setMinimized(false)}
        className="flex items-center justify-between bg-[#404040] text-white px-3 py-2 rounded-t-lg cursor-pointer"
      >
        <span className="text-sm font-medium">New Message</span>

        <div
          className="flex items-center gap-1"
          onClick={(e) => e.stopPropagation()} // prevent restore on button click
        >
          {/* Minimize */}
          <button
            onClick={() => {
              setMinimized(true);
              setMaximized(false);
            }}
            className="p-1 hover:bg-white/10 rounded transition-colors"
          >
            <Minus className="w-4 h-4" />
          </button>

          {/* Maximize */}
          <button
            onClick={() => {
              setMaximized((prev) => !prev);
              setMinimized(false);
            }}
            className="p-1 hover:bg-white/10 rounded transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          {/* Close */}
          <button
            onClick={() => setOpen(false)}
            className="p-1 hover:bg-white/10 rounded transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Hide everything when minimized */}
      {!minimized && (
        <>
          {/* Fields */}
          <div className="flex flex-col">
            <div className="px-3 py-2 border-b border-[#eceff1]">
              <div className="flex items-center gap-2">
                <span className="text-sm text-[#5f6368]">To</span>
                <input className="flex-1 outline-none text-sm" />
              </div>
            </div>

            <div className="px-3 py-2 border-b border-[#eceff1]">
              <input
                placeholder="Subject"
                className="w-full outline-none text-sm text-[#1f1f1f] placeholder:text-[#80868b]"
              />
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 min-h-[250px] p-3">
            <textarea
              className="w-full h-full min-h-[230px] outline-none text-sm text-[#1f1f1f] resize-none"
              placeholder=""
            />
          </div>

          {/* Bottom Bar */}
          <div className="flex items-center gap-1 px-3 py-2 border-t border-[#eceff1]">
            <button className="bg-[#0b57d0] hover:bg-[#0842a0] text-white px-5 py-1.5 rounded-full text-sm font-medium transition-colors">
              Send
            </button>

            <div className="flex items-center gap-0.5 ml-2">
              <button className="p-2 rounded-full hover:bg-[#e8eaed] transition-colors">
                <Paperclip className="w-4 h-4 text-[#444746]" />
              </button>
              <button className="p-2 rounded-full hover:bg-[#e8eaed] transition-colors">
                <Link className="w-4 h-4 text-[#444746]" />
              </button>
              <button className="p-2 rounded-full hover:bg-[#e8eaed] transition-colors">
                <Smile className="w-4 h-4 text-[#444746]" />
              </button>
            </div>

            <div className="ml-auto flex items-center gap-0.5">
              <button className="p-2 rounded-full hover:bg-[#e8eaed] transition-colors">
                <MoreVertical className="w-4 h-4 text-[#444746]" />
              </button>

              <button
                onClick={() => setOpen(false)}
                className="p-2 rounded-full hover:bg-[#e8eaed] transition-colors"
              >
                <Trash2 className="w-4 h-4 text-[#444746]" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}