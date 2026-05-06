"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowLeft,
  Star,
  Reply,
  ReplyAll,
  Forward,
  MoreVertical,
  Trash2,
  Archive,
  Mail,
  Printer,
  ExternalLink,
  Clock,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";

// Dummy data (same as email-list.tsx)
const dummyEmails = [
  {
    id: 1,
    sender: "NovaTech Systems",
    senderEmail: "team@novatech.io",
    subject: "Your access key has been generated",
    preview: "Use this key to activate your dashboard and start configuring modules...",
    body: `<p>Hi there,</p>
<p>Your new access key has been generated successfully. You can now use it to activate your dashboard and start configuring your project modules.</p>
<p><strong>Access Key:</strong> <code style="background:#f4f4f5;padding:2px 8px;border-radius:4px;font-size:14px;">NVT-2026-XXAB-93KF</code></p>
<p>Here's how to get started:</p>
<ol>
  <li>Navigate to your <a href="#">Dashboard Settings</a></li>
  <li>Enter the access key in the activation field</li>
  <li>Configure your preferred modules</li>
  <li>Start building!</li>
</ol>
<p>If you have any questions, feel free to reach out to our support team.</p>
<p>Best regards,<br/><strong>NovaTech Systems Team</strong></p>`,
    time: "15:42",
    fullDate: "Apr 23, 2026, 3:42 PM",
    read: false,
    starred: true,
  },
  {
    id: 2,
    sender: "Orbit Academy",
    senderEmail: "learn@orbitacademy.com",
    subject: "You're invited: Growth Hacking Masterclass",
    preview: "Join our upcoming session to learn advanced scaling strategies...",
    body: `<p>Hello,</p>
<p>We're excited to invite you to our exclusive <strong>Growth Hacking Masterclass</strong>!</p>
<p>📅 <strong>Date:</strong> May 5, 2026<br/>🕐 <strong>Time:</strong> 2:00 PM - 4:00 PM (EST)<br/>📍 <strong>Location:</strong> Online (Zoom)</p>
<p>In this session, you'll learn:</p>
<ul>
  <li>Advanced scaling strategies for SaaS products</li>
  <li>Data-driven growth techniques</li>
  <li>Retention optimization frameworks</li>
  <li>Real-world case studies from top startups</li>
</ul>
<p>Seats are limited! <a href="#">Register Now →</a></p>
<p>See you there,<br/><strong>Orbit Academy</strong></p>`,
    time: "13:10",
    fullDate: "Apr 23, 2026, 1:10 PM",
    read: false,
    starred: false,
  },
  {
    id: 3,
    sender: "CloudSync",
    senderEmail: "noreply@cloudsync.dev",
    subject: "Backup completed successfully",
    preview: "All your files have been securely backed up to the cloud storage...",
    body: `<p>Hi,</p>
<p>Great news! Your scheduled backup has been completed successfully.</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;">
  <tr style="border-bottom:1px solid #e5e7eb;">
    <td style="padding:8px 12px;font-weight:600;color:#374151;">Files backed up</td>
    <td style="padding:8px 12px;">2,847 files</td>
  </tr>
  <tr style="border-bottom:1px solid #e5e7eb;">
    <td style="padding:8px 12px;font-weight:600;color:#374151;">Total size</td>
    <td style="padding:8px 12px;">14.3 GB</td>
  </tr>
  <tr style="border-bottom:1px solid #e5e7eb;">
    <td style="padding:8px 12px;font-weight:600;color:#374151;">Duration</td>
    <td style="padding:8px 12px;">12 min 34 sec</td>
  </tr>
  <tr>
    <td style="padding:8px 12px;font-weight:600;color:#374151;">Status</td>
    <td style="padding:8px 12px;color:#16a34a;font-weight:600;">✅ Success</td>
  </tr>
</table>
<p>Your next backup is scheduled for tomorrow at 3:00 AM.</p>
<p>— CloudSync Team</p>`,
    time: "09:55",
    fullDate: "Apr 23, 2026, 9:55 AM",
    read: false,
    starred: false,
  },
  {
    id: 4,
    sender: "DevCore Labs",
    senderEmail: "alerts@devcorelabs.io",
    subject: "Project environment paused",
    preview: "Your current development environment has been temporarily paused...",
    body: `<p>Hi Developer,</p>
<p>Your development environment <strong>"marketing-app-staging"</strong> has been automatically paused due to inactivity.</p>
<p>Don't worry — all your work is saved. You can resume it anytime from your dashboard.</p>
<p><a href="#">Resume Environment →</a></p>
<p>— DevCore Labs</p>`,
    time: "22 Apr",
    fullDate: "Apr 22, 2026, 6:30 PM",
    read: true,
    starred: false,
  },
  {
    id: 5,
    sender: "Astra Finance",
    senderEmail: "reports@astrafinance.com",
    subject: "Monthly account summary is ready",
    preview: "Your latest financial overview is now available in your dashboard...",
    body: `<p>Hello,</p>
<p>Your monthly account summary for <strong>March 2026</strong> is now available.</p>
<p>Key highlights:</p>
<ul>
  <li>Total Revenue: <strong>$24,500</strong></li>
  <li>Expenses: <strong>$8,200</strong></li>
  <li>Net Profit: <strong style="color:#16a34a;">$16,300</strong></li>
</ul>
<p><a href="#">View Full Report →</a></p>
<p>— Astra Finance</p>`,
    time: "22 Apr",
    fullDate: "Apr 22, 2026, 10:00 AM",
    read: true,
    starred: false,
  },
  {
    id: 6,
    sender: "Zenith Careers",
    senderEmail: "hiring@zenithcareers.com",
    subject: "Application shortlisted for next round",
    preview: "Congratulations! Your profile has been selected for further evaluation...",
    body: `<p>Dear Candidate,</p>
<p>Congratulations! 🎉 Your application for the <strong>Senior Frontend Engineer</strong> position has been shortlisted for the next round.</p>
<p>Here's what to expect:</p>
<ol>
  <li><strong>Technical Interview</strong> — 60 min live coding session</li>
  <li><strong>System Design</strong> — 45 min architecture discussion</li>
  <li><strong>Culture Fit</strong> — 30 min conversation with the team lead</li>
</ol>
<p>Our team will reach out within the next 3 business days to schedule your interviews.</p>
<p>Best of luck!<br/><strong>Zenith Careers Team</strong></p>`,
    time: "21 Apr",
    fullDate: "Apr 21, 2026, 4:15 PM",
    read: true,
    starred: true,
  },
  {
    id: 7,
    sender: "SecureNet",
    senderEmail: "security@securenet.com",
    subject: "Unusual login attempt detected",
    preview: "We noticed a login attempt from a new device. Please verify...",
    body: `<p>Hi,</p>
<p>⚠️ We detected an unusual login attempt on your account from a new device.</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;">
  <tr style="border-bottom:1px solid #e5e7eb;">
    <td style="padding:8px 12px;font-weight:600;">Device</td>
    <td style="padding:8px 12px;">Chrome on Windows</td>
  </tr>
  <tr style="border-bottom:1px solid #e5e7eb;">
    <td style="padding:8px 12px;font-weight:600;">Location</td>
    <td style="padding:8px 12px;">Mumbai, India</td>
  </tr>
  <tr>
    <td style="padding:8px 12px;font-weight:600;">Time</td>
    <td style="padding:8px 12px;">Apr 21, 2026 at 2:33 AM</td>
  </tr>
</table>
<p>If this was you, no action is needed. If not, please <a href="#">secure your account immediately</a>.</p>
<p>— SecureNet Security Team</p>`,
    time: "21 Apr",
    fullDate: "Apr 21, 2026, 2:35 AM",
    read: false,
    starred: false,
  },
  {
    id: 8,
    sender: "Alpha Insights",
    senderEmail: "weekly@alphainsights.io",
    subject: "Weekly performance report",
    preview: "Here is a breakdown of your system analytics for this week...",
    body: `<p>Hi there,</p><p>Here's your weekly performance summary:</p><ul><li>Page Views: 12,400</li><li>Unique Visitors: 3,200</li><li>Avg. Session: 4m 12s</li><li>Bounce Rate: 32%</li></ul><p><a href="#">View Dashboard →</a></p><p>— Alpha Insights</p>`,
    time: "20 Apr",
    fullDate: "Apr 20, 2026, 8:00 AM",
    read: true,
    starred: false,
  },
  {
    id: 9,
    sender: "DealForge",
    senderEmail: "offers@dealforge.com",
    subject: "Limited Offer: Upgrade at 70% OFF",
    preview: "Unlock premium features at an exclusive discounted price today...",
    body: `<p>Hey!</p><p>For a limited time, upgrade to <strong>DealForge Pro</strong> at <span style="color:#dc2626;font-size:20px;font-weight:700;">70% OFF</span>!</p><p>Get access to:</p><ul><li>Unlimited deal tracking</li><li>Advanced analytics</li><li>Priority support</li><li>Custom integrations</li></ul><p><a href="#">Claim Your Discount →</a></p><p>Hurry, offer expires in 48 hours!</p><p>— DealForge</p>`,
    time: "20 Apr",
    fullDate: "Apr 20, 2026, 11:30 AM",
    read: false,
    starred: false,
  },
  {
    id: 10,
    sender: "SkillNova",
    senderEmail: "discover@skillnova.io",
    subject: "Top trending courses for you",
    preview: "Explore curated courses based on your recent activity...",
    body: `<p>Hi Learner,</p><p>Based on your interests, we've curated these courses for you:</p><ol><li><strong>Advanced TypeScript Patterns</strong> — 4.8★</li><li><strong>System Design for Scale</strong> — 4.9★</li><li><strong>AI-Powered Marketing</strong> — 4.7★</li></ol><p><a href="#">Browse All Courses →</a></p><p>— SkillNova Team</p>`,
    time: "19 Apr",
    fullDate: "Apr 19, 2026, 3:00 PM",
    read: false,
    starred: false,
  },
  {
    id: 11,
    sender: "ConnectHub",
    senderEmail: "notifications@connecthub.com",
    subject: "You have 5 new connection requests",
    preview: "Expand your network by connecting with professionals...",
    body: `<p>Hi,</p><p>You have <strong>5 new connection requests</strong> waiting for you!</p><p>Connect with professionals in your industry and grow your network.</p><p><a href="#">View Requests →</a></p><p>— ConnectHub</p>`,
    time: "18 Apr",
    fullDate: "Apr 18, 2026, 9:20 AM",
    read: false,
    starred: false,
  },
  {
    id: 12,
    sender: "ChatterBox",
    senderEmail: "alerts@chatterbox.app",
    subject: "New messages waiting for you",
    preview: "You received new messages from your recent conversations...",
    body: `<p>Hey!</p><p>You have unread messages in your conversations. Don't keep them waiting!</p><p><a href="#">Open ChatterBox →</a></p><p>— ChatterBox</p>`,
    time: "18 Apr",
    fullDate: "Apr 18, 2026, 2:45 PM",
    read: false,
    starred: false,
  },
  {
    id: 13,
    sender: "DeployHub",
    senderEmail: "ci@deployhub.dev",
    subject: "Deployment completed",
    preview: "Your latest build has been deployed successfully to production...",
    body: `<p>Hi,</p><p>Your deployment to <strong>production</strong> completed successfully!</p><p>Build: <code>#4821</code><br/>Branch: <code>main</code><br/>Commit: <code>a3f8c21</code></p><p><a href="#">View Deployment →</a></p><p>— DeployHub</p>`,
    time: "17 Apr",
    fullDate: "Apr 17, 2026, 5:10 PM",
    read: true,
    starred: false,
  },
  {
    id: 14,
    sender: "PackageFlow",
    senderEmail: "updates@packageflow.dev",
    subject: "Dependency update available",
    preview: "New version available with performance improvements and fixes...",
    body: `<p>Hi,</p><p>A new version of <strong>@packageflow/core</strong> is available: <code>v3.2.1</code></p><p>What's new:</p><ul><li>Performance improvements (up to 40% faster)</li><li>Bug fixes for edge cases</li><li>New API methods</li></ul><p><a href="#">Update Now →</a></p><p>— PackageFlow</p>`,
    time: "16 Apr",
    fullDate: "Apr 16, 2026, 10:00 AM",
    read: true,
    starred: false,
  },
];

function getEmailById(id: number) {
  return dummyEmails.find((e) => e.id === id) ?? null;
}

function getInitials(name: string) {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function getAvatarColor(name: string) {
  const colors = [
    "from-blue-500 to-blue-600",
    "from-purple-500 to-purple-600",
    "from-emerald-500 to-emerald-600",
    "from-orange-500 to-orange-600",
    "from-pink-500 to-pink-600",
    "from-cyan-500 to-cyan-600",
    "from-indigo-500 to-indigo-600",
    "from-rose-500 to-rose-600",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

export default function EmailDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const [resolvedParams, setResolvedParams] = useState<{ id: string } | null>(null);
  const [starred, setStarred] = useState(false);

  // Resolve params
  useState(() => {
    params.then((p) => {
      setResolvedParams(p);
      const email = getEmailById(parseInt(p.id));
      if (email) setStarred(email.starred);
    });
  });

  if (!resolvedParams) {
    return (
      <div className="flex items-center justify-center h-full bg-[#f6f8fc]">
        <div className="animate-pulse flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-muted" />
          <div className="h-3 w-32 bg-muted rounded" />
        </div>
      </div>
    );
  }

  const email = getEmailById(parseInt(resolvedParams.id));

  if (!email) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-[#f6f8fc] gap-4">
        <div className="w-16 h-16 rounded-full bg-red-50 flex items-center justify-center">
          <Mail className="w-7 h-7 text-red-400" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">Email not found</h2>
        <p className="text-sm text-muted-foreground">This email doesn&apos;t exist or has been deleted.</p>
        <Button variant="outline" onClick={() => router.push("/email/inboxx")} className="gap-2">
          <ArrowLeft className="w-4 h-4" />
          Back to Inbox
        </Button>
      </div>
    );
  }

  const initials = getInitials(email.sender);
  const avatarColor = getAvatarColor(email.sender);

  return (
    <div className="flex flex-col h-full bg-[#f6f8fc]">
      {/* Toolbar */}
      <div className="flex items-center gap-1 px-3 py-2 bg-white border-b border-[#e0e0e0]">
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 text-[#444746] hover:bg-[#e8eaed]"
          onClick={() => router.push("/email/inboxx")}
        >
          <ArrowLeft className="w-4 h-4" />
        </Button>

        <div className="w-px h-5 bg-[#e0e0e0] mx-1" />

        <Button variant="ghost" size="icon" className="h-9 w-9 text-[#444746] hover:bg-[#e8eaed]">
          <Archive className="w-4 h-4" />
        </Button>
        <Button variant="ghost" size="icon" className="h-9 w-9 text-[#444746] hover:bg-[#e8eaed]">
          <Trash2 className="w-4 h-4" />
        </Button>
        <Button variant="ghost" size="icon" className="h-9 w-9 text-[#444746] hover:bg-[#e8eaed]">
          <Printer className="w-4 h-4" />
        </Button>
        <Button variant="ghost" size="icon" className="h-9 w-9 text-[#444746] hover:bg-[#e8eaed]">
          <ExternalLink className="w-4 h-4" />
        </Button>

        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="icon" className="h-9 w-9 text-[#444746] hover:bg-[#e8eaed]">
            <MoreVertical className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Email Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-4 sm:px-8 py-6">
          {/* Subject */}
          <div className="flex items-start gap-3 mb-6">
            <h1 className="text-xl sm:text-2xl font-normal text-[#1f1f1f] flex-1 leading-snug">
              {email.subject}
            </h1>
            <button
              onClick={() => setStarred(!starred)}
              className="p-1 mt-0.5 shrink-0"
            >
              <Star
                className={`w-5 h-5 ${
                  starred
                    ? "fill-[#f4b400] text-[#f4b400]"
                    : "text-[#c4c7c5] hover:text-[#444746]"
                } transition-colors`}
              />
            </button>
          </div>

          {/* Email Card */}
          <div className="bg-white rounded-xl border border-[#e0e0e0] shadow-sm overflow-hidden">
            {/* Sender Header */}
            <div className="flex items-start gap-3 px-5 py-4">
              {/* Avatar */}
              <div
                className={`w-10 h-10 rounded-full bg-gradient-to-br ${avatarColor} flex items-center justify-center shrink-0 text-white text-sm font-semibold`}
              >
                {initials}
              </div>

              {/* Sender Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-sm text-[#1f1f1f]">{email.sender}</span>
                  <span className="text-xs text-[#5f6368]">&lt;{email.senderEmail}&gt;</span>
                </div>
                <div className="flex items-center gap-1 mt-0.5">
                  <span className="text-xs text-[#5f6368]">to me</span>
                  <svg className="w-3 h-3 text-[#5f6368]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>

              {/* Time + Actions */}
              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center gap-1.5 text-xs text-[#5f6368]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{email.fullDate}</span>
                </div>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-[#444746] hover:bg-[#e8eaed]">
                  <Reply className="w-4 h-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-[#444746] hover:bg-[#e8eaed]">
                  <MoreVertical className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Email Body */}
            <div className="px-5 pb-6 pt-2">
              <div
                className="prose prose-sm max-w-none text-[#1f1f1f] prose-a:text-[#1a73e8] prose-a:no-underline hover:prose-a:underline prose-strong:text-[#1f1f1f] prose-code:text-[#1f1f1f] prose-code:bg-[#f4f4f5] prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:text-sm prose-li:text-[#1f1f1f] prose-td:text-[#1f1f1f] leading-relaxed"
                dangerouslySetInnerHTML={{ __html: email.body }}
              />
            </div>
          </div>

          {/* Reply Actions */}
          <div className="flex items-center gap-3 mt-6">
            <Button
              variant="outline"
              className="gap-2 rounded-full border-[#dadce0] text-[#1f1f1f] hover:bg-[#f6f8fc] hover:shadow-sm px-5"
            >
              <Reply className="w-4 h-4" />
              Reply
            </Button>
            <Button
              variant="outline"
              className="gap-2 rounded-full border-[#dadce0] text-[#1f1f1f] hover:bg-[#f6f8fc] hover:shadow-sm px-5"
            >
              <ReplyAll className="w-4 h-4" />
              Reply All
            </Button>
            <Button
              variant="outline"
              className="gap-2 rounded-full border-[#dadce0] text-[#1f1f1f] hover:bg-[#f6f8fc] hover:shadow-sm px-5"
            >
              <Forward className="w-4 h-4" />
              Forward
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
