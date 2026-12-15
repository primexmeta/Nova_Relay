"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Check,
  Copy,
  KeyRound,
  MessageCircle,
  TrendingUp,
  Users,
  Bot,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { MCP_SERVERS, type McpServerInfo } from "@/lib/mcp-catalog";
import { getMcpConnectInfo, type McpConnectInfo } from "./actions";
import { ConnectedAppsPanel } from "@/components/connected-apps-panel";

const ICONS: Record<string, LucideIcon> = {
  MessageCircle,
  TrendingUp,
  Users,
  Bot,
};

function CopyButton({ value, label }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="h-7 gap-1.5 px-2 text-xs"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          /* clipboard unavailable */
        }
      }}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {label ?? (copied ? "Copied" : "Copy")}
    </Button>
  );
}

function ServerCard({ server, baseUrl }: { server: McpServerInfo; baseUrl: string }) {
  const Icon = ICONS[server.icon] ?? Sparkles;
  const endpoint = `${baseUrl}/mcp/${server.name}`;

  const groups = useMemo(() => {
    const map = new Map<string, typeof server.tools>();
    for (const tool of server.tools) {
      const key = tool.group ?? "Tools";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(tool);
    }
    return Array.from(map.entries());
  }, [server.tools]);

  const snippets = connectSnippets(server.name, endpoint);

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
              style={{ backgroundColor: `${server.accent}18`, color: server.accent }}
            >
              <Icon className="h-5 w-5" />
            </span>
            <div>
              <CardTitle className="text-base">{server.title}</CardTitle>
              <CardDescription className="mt-1 max-w-2xl">{server.description}</CardDescription>
            </div>
          </div>
          <Badge variant="secondary" className="shrink-0">
            {server.tools.length} tools
          </Badge>
        </div>

        {/* Endpoint URL */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-md bg-muted px-3 py-2 text-sm">
            {endpoint}
          </code>
          <CopyButton value={endpoint} label="Copy URL" />
        </div>

        <p className="mt-2 text-xs text-muted-foreground">Backed by {server.backedBy}.</p>

        {server.requiresEnv && (
          <p className="mt-1 flex items-center gap-1.5 text-xs text-amber-600">
            <KeyRound className="h-3.5 w-3.5" />
            Requires env: {server.requiresEnv.join(", ")}
          </p>
        )}
      </CardHeader>

      <CardContent>
        <Accordion type="single" collapsible className="w-full">
          <AccordionItem value="tools">
            <AccordionTrigger className="text-sm">
              Features &amp; functions ({server.tools.length})
            </AccordionTrigger>
            <AccordionContent>
              <div className="space-y-4">
                {groups.map(([group, tools]) => (
                  <div key={group}>
                    {groups.length > 1 && (
                      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {group}
                      </p>
                    )}
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {tools.map((tool) => (
                        <div
                          key={tool.name}
                          className="flex items-start gap-2 rounded-md border bg-card px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <code className="truncate text-xs font-medium">{tool.name}</code>
                              {tool.write && (
                                <span className="rounded bg-amber-100 px-1 text-[10px] font-medium text-amber-700">
                                  write
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">{tool.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="integration">
            <AccordionTrigger className="text-sm">Integration</AccordionTrigger>
            <AccordionContent>
              <div className="space-y-3">
                {snippets.map((sn) => (
                  <Snippet key={sn.title} title={sn.title} value={sn.value} />
                ))}
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  );
}

/** How to add one MCP server. No keys: the client signs in with OAuth on first use. */
function connectSnippets(name: string, endpoint: string): { title: string; value: string }[] {
  return [
    { title: "Claude Code (then run /mcp and choose Authenticate)", value: `claude mcp add --transport http marketing-${name} ${endpoint}` },
    {
      title: "mcp.json (Cursor, Claude Desktop): the app opens the sign-in page",
      value: JSON.stringify({ mcpServers: { [`marketing-${name}`]: { type: "http", url: endpoint } } }, null, 2),
    },
    { title: "claude.ai: Settings > Connectors > Add custom connector, paste this URL", value: endpoint },
    { title: "Local stdio on the app's own machine (run in the app folder; no sign-in)", value: `claude mcp add marketing-${name}-local -- npx tsx server/mcp/stdio.ts ${name}` },
  ];
}

function Snippet({ title, value }: { title: string; value: string }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{title}</span>
        <CopyButton value={value} />
      </div>
      <pre className="overflow-x-auto rounded-md bg-muted px-3 py-2 text-xs leading-relaxed">
        <code>{value}</code>
      </pre>
    </div>
  );
}

export default function McpPage() {
  const [info, setInfo] = useState<McpConnectInfo | null>(null);
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    getMcpConnectInfo()
      .then(setInfo)
      .catch(() => setLoadError("Could not load the server address."));
  }, []);
  // OAuth tokens are bound to this exact origin (APP_PUBLIC_URL), so the page shows it rather than the browser's address
  const cleanBase = (info?.issuer ?? "").replace(/\/+$/, "");
  const totalTools = MCP_SERVERS.reduce((n, s) => n + s.tools.length, 0);
  const allCommand = `claude mcp add --transport http marketing-all ${cleanBase}/mcp/all`;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#128C7E]" />
          <h1 className="text-xl font-semibold">MCP Servers</h1>
        </div>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Model Context Protocol servers for Claude Code, Cursor, Claude Desktop and claude.ai: one per area, plus one
          with every tool. Apps connect by signing in with OAuth, so there is no key to copy. {MCP_SERVERS.length} servers
          plus /mcp/all · {totalTools} tools.
        </p>
      </div>

      {/* How to connect */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">How to connect</CardTitle>
          <CardDescription>
            Paste a server URL into your MCP app. The app opens a sign-in page here; you approve it and pick its
            permissions. Revoke it any time under Connected apps.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loadError && <p className="text-xs text-destructive">{loadError}</p>}
          {info && !info.enabled && (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              OAuth sign-in is off, so no app can connect to MCP: {info.reason}
            </p>
          )}
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">Server address</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="w-full min-w-0 break-all rounded-md bg-muted px-3 py-2 text-sm sm:w-auto sm:flex-1">
                {cleanBase || "Loading…"}
              </code>
              <CopyButton value={`${cleanBase}/mcp`} label="Copy discovery URL" />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Set by <code>APP_PUBLIC_URL</code>. Use this host exactly: a sign-in made for it does not work on another
              address for the same app.
            </p>
          </div>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
            <li>Pick a server below (or All tools) and copy its URL or a snippet under <strong>Integration</strong>.</li>
            <li>Add it in your app. In Claude Code run <code>/mcp</code> and choose <strong>Authenticate</strong>; other apps open the sign-in page on their own.</li>
            <li>Sign in to this dashboard if asked, then approve the app and choose read, write or admin.</li>
            <li>The server&apos;s tools, listed under <strong>Features &amp; functions</strong>, are now available to the assistant.</li>
          </ol>
          <div className="rounded-md border bg-muted/40 px-3 py-2.5">
            <p className="text-sm font-medium">All tools on one connection</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              <code>{cleanBase}/mcp/all</code> serves all {totalTools} tools from the four servers, so one connection
              is one sign-in. The servers below stay available for a smaller set.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="w-full min-w-0 [overflow-wrap:anywhere] rounded bg-background px-2 py-1 text-xs sm:w-auto sm:flex-1">{allCommand}</code>
              <CopyButton value={allCommand} label="Copy command" />
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              MCP accepts only OAuth sign-ins. API keys and <code>/v1/auth</code> tokens are refused here; they are for
              the REST API (see the REST API key on the WhatsApp API settings page).
            </span>
          </div>
        </CardContent>
      </Card>

      <ConnectedAppsPanel />

      {/* Server cards */}
      <div className="space-y-4">
        {MCP_SERVERS.map((server) => (
          <ServerCard key={server.name} server={server} baseUrl={cleanBase} />
        ))}
      </div>
    </div>
  );
}
