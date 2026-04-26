"use client";

import { useRef, useState } from "react";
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
import { uploadFiles, type UploadedFile } from "@/lib/media/upload";

export default function ComposeModal({ open, setOpen }: any) {
  const [minimized, setMinimized] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [attachments, setAttachments] = useState<UploadedFile[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (!files.length) return;

    setUploadError(null);
    setIsUploading(true);

    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("files", file));

      const uploaded = await uploadFiles(formData); 
      setAttachments((current) => [...current, ...uploaded]);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  }

  function removeAttachment(url: string) {
    setAttachments((current) => current.filter((file) => file.url !== url));
  }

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
          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            accept=".csv,.doc,.docx,.gif,.jpeg,.jpg,.pdf,.png,.txt,.webp,.xls,.xlsx"
            onChange={handleFileChange}
          />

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

            {(attachments.length > 0 || uploadError) && (
              <div className="mt-3 space-y-2">
                {attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {attachments.map((attachment) => (
                      <div
                        key={attachment.url}
                        className="flex items-center gap-2 rounded-full border border-[#d3d3d3] bg-[#f8f9fa] px-3 py-1 text-xs text-[#3c4043]"
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                        <a
                          href={attachment.url}
                          target="_blank"
                          rel="noreferrer"
                          className="max-w-[180px] truncate"
                        >
                          {attachment.name}
                        </a>
                        <button
                          type="button"
                          onClick={() => removeAttachment(attachment.url)}
                          className="rounded-full p-0.5 hover:bg-black/5"
                          aria-label={`Remove ${attachment.name}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {uploadError && (
                  <p className="text-xs text-red-600">{uploadError}</p>
                )}
              </div>
            )}
          </div>

          {/* Bottom Bar */}
          <div className="flex items-center gap-1 px-3 py-2 border-t border-[#eceff1]">
            <button className="bg-[#0b57d0] hover:bg-[#0842a0] text-white px-5 py-1.5 rounded-full text-sm font-medium transition-colors">
              Send
            </button>

            <div className="flex items-center gap-0.5 ml-2">
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="p-2 rounded-full hover:bg-[#e8eaed] transition-colors"
              >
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
              {isUploading && (
                <span className="text-xs text-[#5f6368]">Uploading...</span>
              )}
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
