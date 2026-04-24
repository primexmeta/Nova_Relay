"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Star,
  Inbox,
  Tag,
  Users,
  Bell,
  Square,
  MoreVertical,
  RotateCw,
  Archive,
  ChevronLeft,
  ChevronRight,
  CheckSquare,
} from "lucide-react";

type Email = {
  id: number;
  sender: string;
  senderCount?: number;
  subject: string;
  preview: string;
  time: string;
  read: boolean;
  starred: boolean;
//   category: "primary" | "promotions" | "social" | "updates";
};

const dummyEmails: Email[] = [
  {
    id: 1,
    sender: "NovaTech Systems",
    subject: "Your access key has been generated",
    preview: "Use this key to activate your dashboard and start configuring modules...",
    time: "15:42",
    read: false,
    starred: true,
    // category: "primary",
  },
  {
    id: 2,
    sender: "Orbit Academy",
    subject: "You're invited: Growth Hacking Masterclass",
    preview: "Join our upcoming session to learn advanced scaling strategies...",
    time: "13:10",
    read: false,
    starred: false,
    // category: "primary",
  },
  {
    id: 3,
    sender: "CloudSync",
    subject: "Backup completed successfully",
    preview: "All your files have been securely backed up to the cloud storage...",
    time: "09:55",
    read: false,
    starred: false,
    // category: "primary",
  },
  {
    id: 4,
    sender: "DevCore Labs",
    subject: "Project environment paused",
    preview: "Your current development environment has been temporarily paused...",
    time: "22 Apr",
    read: true,
    starred: false,
    // category: "primary",
  },
  {
    id: 5,
    sender: "Astra Finance",
    subject: "Monthly account summary is ready",
    preview: "Your latest financial overview is now available in your dashboard...",
    time: "22 Apr",
    read: true,
    starred: false,
    // category: "primary",
  },
  {
    id: 6,
    sender: "Zenith Careers",
    subject: "Application shortlisted for next round",
    preview: "Congratulations! Your profile has been selected for further evaluation...",
    time: "21 Apr",
    read: true,
    starred: true,
    // category: "primary",
  },
  {
    id: 7,
    sender: "SecureNet",
    subject: "Unusual login attempt detected",
    preview: "We noticed a login attempt from a new device. Please verify...",
    time: "21 Apr",
    read: false,
    starred: false,
    // category: "primary",
  },
  {
    id: 8,
    sender: "Alpha Insights",
    subject: "Weekly performance report",
    preview: "Here is a breakdown of your system analytics for this week...",
    time: "20 Apr",
    read: true,
    starred: false,
    // category: "primary",
  },

  // Promotions
  {
    id: 9,
    sender: "DealForge",
    subject: "Limited Offer: Upgrade at 70% OFF",
    preview: "Unlock premium features at an exclusive discounted price today...",
    time: "20 Apr",
    read: false,
    starred: false,
    // category: "promotions",
  },
  {
    id: 10,
    sender: "SkillNova",
    subject: "Top trending courses for you",
    preview: "Explore curated courses based on your recent activity...",
    time: "19 Apr",
    read: false,
    starred: false,
    // category: "promotions",
  },

  // Social
  {
    id: 11,
    sender: "ConnectHub",
    subject: "You have 5 new connection requests",
    preview: "Expand your network by connecting with professionals...",
    time: "18 Apr",
    read: false,
    starred: false,
    // category: "social",
  },
  {
    id: 12,
    sender: "ChatterBox",
    subject: "New messages waiting for you",
    preview: "You received new messages from your recent conversations...",
    time: "18 Apr",
    read: false,
    starred: false,
    // category: "social",
  },

  // Updates
  {
    id: 13,
    sender: "DeployHub",
    subject: "Deployment completed",
    preview: "Your latest build has been deployed successfully to production...",
    time: "17 Apr",
    read: true,
    starred: false,
    // category: "updates",
  },
  {
    id: 14,
    sender: "PackageFlow",
    subject: "Dependency update available",
    preview: "New version available with performance improvements and fixes...",
    time: "16 Apr",
    read: true,
    starred: false,
    // category: "updates",
  },
];

// const tabs = [
//   { id: "primary" as const, label: "Primary", icon: Inbox, color: "text-[#1a73e8] border-[#1a73e8]" },
//   { id: "promotions" as const, label: "Promotions", icon: Tag, color: "text-[#188038] border-[#188038]", badge: 19 },
//   { id: "social" as const, label: "Social", icon: Users, color: "text-[#1a73e8] border-[#1a73e8]", badge: 3 },
//   { id: "updates" as const, label: "Updates", icon: Bell, color: "text-[#e37400] border-[#e37400]" },
// ];

export default function EmailList() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"primary" | "promotions" | "social" | "updates">("primary");
  const [emails, setEmails] = useState(dummyEmails);
  const [selectedEmails, setSelectedEmails] = useState<Set<number>>(new Set());

  const filteredEmails = emails.filter((e) => true);
  const unreadCount = filteredEmails.filter((e) => !e.read).length;

  const toggleStar = (id: number) => {
    setEmails((prev) =>
      prev.map((e) => (e.id === id ? { ...e, starred: !e.starred } : e))
    );
  };

  const toggleSelect = (id: number) => {
    setSelectedEmails((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden">
      {/* Action Bar */}
      <div className="flex items-center px-2 py-1 border-b border-[#e0e0e0]">
        <button className="p-2 rounded hover:bg-[#e8eaed] transition-colors">
          <Square className="w-4 h-4 text-[#444746]" />
        </button>
        <button className="p-2 rounded hover:bg-[#e8eaed] transition-colors ml-1">
          <RotateCw className="w-4 h-4 text-[#444746]" />
        </button>
        <button className="p-2 rounded hover:bg-[#e8eaed] transition-colors">
          <Archive className="w-4 h-4 text-[#444746]" />
        </button>
        <button className="p-2 rounded hover:bg-[#e8eaed] transition-colors">
          <MoreVertical className="w-4 h-4 text-[#444746]" />
        </button>

        <div className="ml-auto flex items-center gap-1 text-xs text-[#444746]">
          <span>1–50 of 12,955</span>
          <button className="p-1.5 rounded hover:bg-[#e8eaed] transition-colors">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button className="p-1.5 rounded hover:bg-[#e8eaed] transition-colors">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Category Tabs */}
      {/* <div className="flex border-b border-[#e0e0e0]">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-medium transition-colors relative ${
                isActive
                  ? tab.color
                  : "text-[#444746] hover:bg-[#f2f2f2]"
              }`}
            >
              <tab.icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={`text-[11px] px-1.5 py-0.5 rounded-full font-medium ${
                    isActive
                      ? "bg-current/10"
                      : "bg-[#e8eaed] text-[#444746]"
                  }`}
                  style={
                    isActive
                      ? {
                          backgroundColor:
                            tab.id === "promotions"
                              ? "#e6f4ea"
                              : tab.id === "social"
                              ? "#e8f0fe"
                              : "#fef7e0",
                        }
                      : undefined
                  }
                >
                  {tab.badge} new
                </span>
              )}
              {isActive && (
                <span className={`absolute bottom-0 left-0 right-0 h-[3px] rounded-t-full bg-current`} />
              )}
            </button>
          );
        })}
      </div> */}

      {/* Promotions sub-label */}
      {activeTab === "promotions" && (
        <div className="px-4 py-1.5 text-xs text-[#444746] bg-[#fafafa] border-b border-[#e0e0e0]">
          3Sigma CRM – What Happens A...
        </div>
      )}
      {activeTab === "social" && (
        <div className="px-4 py-1.5 text-xs text-[#444746] bg-[#fafafa] border-b border-[#e0e0e0]">
          LinkedIn – Yash, add Aachal Atl...
        </div>
      )}

      {/* Email List */}
      <div className="flex-1 overflow-y-auto">
        {filteredEmails.map((email) => (
          <div
            key={email.id}
            onClick={() => router.push(`/email/inboxx/${email.id}`)}
            className={`flex items-center group cursor-pointer border-b border-[#f0f0f0] transition-colors ${
              !email.read
                ? "bg-[#f2f6fc] hover:shadow-[inset_0_-1px_0_#dadce0,inset_0_1px_0_#dadce0]"
                : "bg-white hover:shadow-[inset_0_-1px_0_#dadce0,inset_0_1px_0_#dadce0]"
            } ${selectedEmails.has(email.id) ? "bg-[#c2dbff]" : ""}`}
          >
            {/* Checkbox */}
            <div className="pl-2 pr-0 py-2">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleSelect(email.id);
                }}
                className="p-1.5 rounded hover:bg-[#d3d3d3]/40"
              >
                {selectedEmails.has(email.id) ? (
                  <CheckSquare className="w-4 h-4 text-[#444746]" />
                ) : (
                  <Square className="w-4 h-4 text-[#444746]" />
                )}
              </button>
            </div>

            {/* Star */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleStar(email.id);
              }}
              className="p-1.5 rounded hover:bg-[#d3d3d3]/40"
            >
              <Star
                className={`w-4 h-4 ${
                  email.starred
                    ? "fill-[#f4b400] text-[#f4b400]"
                    : "text-[#444746] opacity-60 group-hover:opacity-100"
                }`}
              />
            </button>

            {/* Email Content */}
            <div className="flex-1 flex items-center min-w-0 px-2 py-3 gap-1">
              {/* Sender */}
              <div className={`w-[200px] min-w-[200px] truncate text-sm ${!email.read ? "font-bold text-[#1f1f1f]" : "text-[#1f1f1f]"}`}>
                {email.sender}
                {email.senderCount && (
                  <span className="text-[#444746] font-normal text-xs ml-1">{email.senderCount}</span>
                )}
              </div>

              {/* Subject + Preview */}
              <div className="flex-1 min-w-0 flex items-center gap-1">
                <span className={`truncate text-sm ${!email.read ? "font-bold text-[#1f1f1f]" : "text-[#1f1f1f]"}`}>
                  {email.subject}
                </span>
                {email.preview && (
                  <>
                    <span className="text-[#5f6368] text-sm flex-shrink-0"> - </span>
                    <span className="truncate text-sm text-[#5f6368]">{email.preview}</span>
                  </>
                )}
              </div>

              {/* Time */}
              <div className={`ml-4 text-xs whitespace-nowrap flex-shrink-0 ${!email.read ? "font-bold text-[#1f1f1f]" : "text-[#5f6368]"}`}>
                {email.time}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}