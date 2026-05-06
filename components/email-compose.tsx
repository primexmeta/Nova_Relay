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
import { sendEmail } from "@/lib/email/sendEmail";

export default function ComposeModal({ open, setOpen }: any) {
  const [minimized, setMinimized] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [attachments, setAttachments] = useState<UploadedFile[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function handleSend() {
    const recipients = to
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (!recipients.length) return;
    if (!subject.trim() && !body.trim() && !attachments.length) return;

    setSendError(null);
    setIsSending(true);

    try {
      const result = await sendEmail({
        to: recipients,
        subject: subject.trim(),
        text: body.trim(),
        files: attachments.map((a) => ({ url: a.url, name: a.name })),
      });

      if (result.error) throw new Error(result.error.message);

      setOpen(false);
    } catch (error) {
      setSendError(error instanceof Error ? error.message : "Failed to send.");
    } finally {
      setIsSending(false);
    }
  }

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
      console.log("Uploaded files:", uploaded);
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
            accept=".csv,.doc,.docx,.gif,.jpeg,.jpg,.mp4,.mov,.pdf,.png,.txt,.webp,.webm,.avi,.xls,.xlsx"
            onChange={handleFileChange}
          />

          {/* Fields */}
          <div className="flex flex-col">
            <div className="px-3 py-2 border-b border-[#eceff1]">
              <div className="flex items-center gap-2">
                <span className="text-sm text-[#5f6368]">To</span>
                <input
                  className="flex-1 outline-none text-sm"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  placeholder="recipient@example.com"
                />
              </div>
            </div>

            <div className="px-3 py-2 border-b border-[#eceff1]">
              <input
                placeholder="Subject"
                className="w-full outline-none text-sm text-[#1f1f1f] placeholder:text-[#80868b]"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 min-h-[250px] p-3">
            <textarea
              className="w-full h-full min-h-[230px] outline-none text-sm text-[#1f1f1f] resize-none"
              placeholder=""
              value={body}
              onChange={(e) => setBody(e.target.value)}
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
                {sendError && (
                  <p className="text-xs text-red-600">{sendError}</p>
                )}
              </div>
            )}
          </div>

          {/* Bottom Bar */}
          <div className="flex items-center gap-1 px-3 py-2 border-t border-[#eceff1]">
            <button
              onClick={handleSend}
              disabled={isSending || isUploading}
              className="bg-[#0b57d0] hover:bg-[#0842a0] disabled:opacity-50 disabled:cursor-not-allowed text-white px-5 py-1.5 rounded-full text-sm font-medium transition-colors"
            >
              {isSending ? "Sending..." : "Send"}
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
              {(isUploading || isSending) && (
                <span className="text-xs text-[#5f6368]">
                  {isUploading ? "Uploading..." : "Sending..."}
                </span>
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
