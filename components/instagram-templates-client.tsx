"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import {
  FileText,
  Plus,
  ArrowRight,
  Search,
  X,
  Calendar,
  Image as ImageIcon,
  Video,
  Copy,
  Send,
  Clock,
} from "lucide-react";

type InstagramTemplate = {
  id: string;
  name: string;
  description: string | null;
  message_body: string;
  media_url: string | null;
  media_type?: string | null;
  category: string;
  created_at: string;
};

export function InstagramTemplatesClient({
  templates: initialTemplates,
}: {
  templates: InstagramTemplate[];
}) {
  const [templates] = useState(initialTemplates);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredTemplates = templates.filter(
    (template) =>
      template.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      template.message_body
        ?.toLowerCase()
        .includes(searchQuery.toLowerCase()) ||
      template.category?.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-pink-500/10 flex items-center justify-center">
            <FileText className="h-6 w-6 text-pink-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Templates
            </h1>
            <p className="text-muted-foreground text-sm mt-0.5">
              Manage your reusable Instagram message templates
            </p>
          </div>
        </div>

        <Link href="/instagram/templates/new">
          <Button
            size="sm"
            className="gap-2 font-medium bg-pink-600 hover:bg-pink-700"
          >
            <Plus className="h-4 w-4 text-white" />
            <span className="text-white font-medium">Create Template</span>
          </Button>
        </Link>
      </header>

      {/* Category Filters */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {["All", "Direct Message", "Auto-Reply", "Campaign"].map(
          (category, idx) => (
            <button
              key={idx}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap transition-colors ${
                idx === 0
                  ? "bg-pink-600 border-pink-600 text-white"
                  : "bg-white border-border/60 text-muted-foreground hover:border-pink-200 hover:text-pink-600"
              }`}
            >
              {category}
            </button>
          ),
        )}
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          type="text"
          placeholder="Search templates..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10 h-9 rounded-lg text-sm"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 h-5 w-5 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:bg-muted/80 transition-colors"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Templates Grid */}
      {templates.length === 0 ? (
        <div className="bg-white rounded-xl border border-dashed border-border p-16 text-center">
          <div className="h-16 w-16 rounded-xl bg-muted/50 flex items-center justify-center mx-auto mb-4">
            <FileText className="h-8 w-8 text-muted-foreground/30" />
          </div>
          <h3 className="text-base font-semibold text-foreground mb-1">
            No templates yet
          </h3>
          <p className="text-sm text-muted-foreground max-w-xs mx-auto mb-6">
            Design message templates with media previews to fuel your outreach
            campaigns.
          </p>
          <Link href="/instagram/templates/new">
            <Button size="sm" className="bg-pink-600 hover:bg-pink-700">
              Create First Template
            </Button>
          </Link>
        </div>
      ) : filteredTemplates.length === 0 ? (
        <div className="bg-white rounded-xl border border-border/60 p-12 text-center">
          <div className="h-14 w-14 rounded-full bg-muted/50 flex items-center justify-center mb-4 mx-auto">
            <Search className="h-6 w-6 text-muted-foreground/30" />
          </div>
          <h3 className="text-base font-semibold text-foreground">
            No templates match
          </h3>
          <p className="text-sm text-muted-foreground mt-1">
            Try adjusting your search terms
          </p>
        </div>
      ) : (
        <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          {filteredTemplates.map((template) => (
            <Link
              key={template.id}
              href={`/instagram/templates/${template.id}`}
              className="group block h-full"
            >
              <div className="bg-white rounded-xl border border-border/60 overflow-hidden h-full flex flex-col hover:shadow-md hover:border-pink-200/60 transition-all duration-200">
                {/* Media Preview */}
                <div className="relative h-44 w-full bg-muted/30 overflow-hidden">
                  {template.media_url ? (
                    <img
                      src={template.media_url}
                      alt={template.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <ImageIcon className="h-10 w-10 text-muted-foreground/20" />
                    </div>
                  )}

                  {/* Media Type Badge */}
                  <div className="absolute top-3 left-3">
                    <Badge
                      variant="secondary"
                      className="bg-white/90 backdrop-blur-sm text-foreground border-0 shadow-sm px-2 py-0.5 text-[10px] font-medium flex items-center gap-1.5"
                    >
                      {template.media_type?.includes("video") ? (
                        <>
                          <Video className="h-3 w-3 text-pink-600" /> Video
                        </>
                      ) : (
                        <>
                          <ImageIcon className="h-3 w-3 text-pink-600" /> Image
                        </>
                      )}
                    </Badge>
                  </div>
                </div>

                <div className="p-5 flex flex-col flex-1">
                  <div className="flex items-center justify-between mb-3">
                    <Badge
                      variant="secondary"
                      className="text-[10px] font-semibold px-2 py-0 uppercase tracking-widest text-muted-foreground bg-muted/50"
                    >
                      {template.category}
                    </Badge>
                    <button
                      className="h-7 w-7 rounded-lg bg-muted/30 flex items-center justify-center text-muted-foreground hover:text-pink-600 transition-colors"
                      onClick={(e) => e.preventDefault()}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <h3 className="text-base font-semibold text-foreground mb-3 group-hover:text-pink-600 transition-colors">
                    {template.name}
                  </h3>

                  <div className="bg-muted/30 rounded-lg p-3 border border-border/50 flex-1 min-h-[80px]">
                    <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">
                      {template.message_body}
                    </p>
                  </div>

                  <div className="flex items-center justify-between mt-4 pt-3 border-t border-border">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {new Date(template.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-3 rounded-lg text-[10px] font-bold uppercase text-muted-foreground hover:text-pink-600 group-hover:bg-pink-50"
                    >
                      Use <Send className="h-3 w-3 ml-1.5" />
                    </Button>
                  </div>
                </div>
              </div>
            </Link>
          ))}

          {/* Add Card */}
          <Link href="/instagram/templates/new" className="group block h-full">
            <div className="h-full min-h-[360px] rounded-xl border-2 border-dashed border-border hover:border-pink-300 transition-all duration-200 hover:bg-pink-50/30 flex flex-col items-center justify-center p-6 text-center">
              <div className="h-12 w-12 rounded-xl bg-muted/50 flex items-center justify-center mb-3 group-hover:bg-pink-100 transition-colors">
                <Plus className="h-6 w-6 text-muted-foreground group-hover:text-pink-600 transition-colors" />
              </div>
              <span className="text-sm font-semibold text-foreground group-hover:text-pink-600 transition-colors">
                Add Template
              </span>
              <p className="text-xs text-muted-foreground mt-1">
                Create a new message template with media
              </p>
            </div>
          </Link>
        </div>
      )}
    </div>
  );
}
