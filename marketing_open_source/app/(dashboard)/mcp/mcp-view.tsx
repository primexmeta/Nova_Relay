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
import { Input } from "@/components/ui/input";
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
import { MCP_SERVERS, getMcpBaseUrl, type McpServerInfo } from "@/lib/mcp-catalog";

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

function ServerCard({
  server,
  baseUrl,
  apiKey,
}: {
  server: McpServerInfo;
  baseUrl: string;
  apiKey: string;
}) {
  const Icon = ICONS[server.icon] ?? Sparkles;
  const endpoint = `${baseUrl}/mcp/${server.name}`;
  const keyVal = apiKey.trim() || "<MCP_API_KEY>";

  const groups = useMemo(() => {
    const map = new Map<string, typeof server.tools>();
    for (const tool of server.tools) {
      const key = tool.group ?? "Tools";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(tool);
    }
    return Array.from(map.entries());
  }, [server.tools]);

  const httpClaude = `claude mcp add --transport http marketing-${server.name} ${endpoint} --header "x-api-key: ${keyVal}"`;
  const httpJson = JSON.stringify(
    {
      mcpServers: {
        [`marketing-${server.name}`]: {
          type: "http",
          url: endpoint,
          headers: { "x-api-key": keyVal },
        },
      },
    },
    null,
    2
  );
  const stdioClaude = `claude mcp add marketing-${server.name} --env MCP_BACKEND_URL=${baseUrl} --env MCP_API_KEY=${keyVal} -- npx tsx server/mcp/stdio.ts ${server.name}`;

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
                <Snippet title="Claude Code — HTTP" value={httpClaude} />
                <Snippet title="Claude Code — stdio bridge (run in the app folder)" value={stdioClaude} />
                <Snippet title="mcp.json (Cursor / Claude Desktop) — HTTP" value={httpJson} />
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  );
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
  const [baseUrl, setBaseUrl] = useState(getMcpBaseUrl());
  // With no NEXT_PUBLIC_APP_URL set, show the origin this page is actually served from.
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_APP_URL) setBaseUrl(window.location.origin);
  }, []);
  const [apiKey, setApiKey] = useState("");
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const totalTools = MCP_SERVERS.reduce((n, s) => n + s.tools.length, 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#128C7E]" />
          <h1 className="text-xl font-semibold">MCP Servers</h1>
        </div>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Model Context Protocol servers exposed by the backend — one per channel. Plug any of them
          into Claude Code, Cursor or Claude Desktop over HTTP or the stdio bridge, the same way you
          add the Supabase MCP. {MCP_SERVERS.length} servers · {totalTools} tools.
        </p>
      </div>

      {/* Config card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Connection</CardTitle>
          <CardDescription>
            Each server is reachable at <code>{cleanBase}/mcp/&lt;name&gt;</code>. Discover them all
            at <code>{cleanBase}/mcp</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[240px] flex-1">
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Backend base URL
              </label>
              <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
            </div>
            <div className="min-w-[240px] flex-1">
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                MCP API key (fills into the snippets below)
              </label>
              <Input
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="<MCP_API_KEY>"
                type="password"
                autoComplete="off"
              />
            </div>
            <CopyButton value={`${cleanBase}/mcp`} label="Copy discovery URL" />
          </div>
          <div className="flex items-start gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Auth: send <code>x-api-key: &lt;MCP_API_KEY&gt;</code> or a Bearer JWT (same token as the
              REST API). Set <code>MCP_API_KEY</code> in the backend <code>.env</code>. The key you type
              here is only used to build the snippets below — it is never stored or sent anywhere.
            </span>
          </div>
        </CardContent>
      </Card>

      {/* How to connect */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">How to connect</CardTitle>
          <CardDescription>
            Add any server to Claude Code, Cursor or Claude Desktop — the same way you add the Supabase
            MCP.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
            <li>
              Make sure the backend is running and <code>MCP_API_KEY</code> is set in its{" "}
              <code>.env</code>.
            </li>
            <li>Enter your backend URL and key above — the snippets below fill in automatically.</li>
            <li>
              Pick a server below, open <strong>Integration</strong>, and copy a snippet (Claude Code
              HTTP, the stdio bridge, or an <code>mcp.json</code> entry).
            </li>
            <li>
              Run the command (or paste the JSON into your client config) and approve / authenticate if
              prompted.
            </li>
            <li>
              That server&apos;s tools — listed under <strong>Features &amp; functions</strong> — become
              available to the assistant.
            </li>
          </ol>
        </CardContent>
      </Card>

      {/* Server cards */}
      <div className="space-y-4">
        {MCP_SERVERS.map((server) => (
          <ServerCard key={server.name} server={server} baseUrl={cleanBase} apiKey={apiKey} />
        ))}
      </div>
    </div>
  );
}
