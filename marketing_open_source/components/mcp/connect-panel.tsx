"use client"

import { useState } from "react"
import { ExternalLink, HardDrive } from "lucide-react"
import { AppIcon } from "@/components/brand/app-icon"
import { Button } from "@/components/ui/button"
import { CopyBox } from "./copy-box"

type AppKey = "claude-code" | "claude" | "cursor" | "other" | "local"

const APPS: { key: AppKey; label: string; sub: string }[] = [
  { key: "claude-code", label: "Claude Code", sub: "Terminal" },
  { key: "claude", label: "Claude", sub: "claude.ai and Desktop" },
  { key: "cursor", label: "Cursor", sub: "One click" },
  { key: "other", label: "Other", sub: "Any MCP app" },
  { key: "local", label: "Local", sub: "This computer, no sign-in" },
]

const SERVER_NAME = "marketing-ai"

/** Numbered steps, ending where the Allow page takes over. */
function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="grid gap-2 text-sm text-foreground">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{i + 1}</span>
          <span className="min-w-0 pt-px">{item}</span>
        </li>
      ))}
    </ol>
  )
}

const Code = ({ children }: { children: React.ReactNode }) => <code className="rounded bg-muted px-1 py-0.5 text-xs">{children}</code>

/**
 * How to add Marketing AI to each app: pick the app, then the quickest way in. Every remote way ends the same:
 * the app opens the Allow page, you tick the tools it may use and press Allow.
 */
export function ConnectPanel({ url }: { url: string }) {
  const [app, setApp] = useState<AppKey>("claude-code")
  const current = APPS.find((a) => a.key === app)!
  const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(url)

  const claudeLink = `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=${encodeURIComponent("Marketing AI")}&connectorUrl=${encodeURIComponent(url)}`
  const cursorLink = `cursor://anysphere.cursor-deeplink/mcp/install?name=${encodeURIComponent(SERVER_NAME)}&config=${encodeURIComponent(
    typeof btoa === "function" ? btoa(JSON.stringify({ url })) : "",
  )}`
  const jsonConfig = JSON.stringify({ mcpServers: { [SERVER_NAME]: { type: "http", url } } }, null, 2)

  return (
    <div className="grid min-w-0 gap-4">
      <div role="tablist" aria-label="App" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {APPS.map((a) => {
          const on = app === a.key
          return (
            <button
              key={a.key}
              type="button"
              role="tab"
              id={`connect-tab-${a.key}`}
              aria-selected={on}
              aria-controls="connect-panel"
              onClick={() => setApp(a.key)}
              className={`flex min-w-0 flex-col items-center gap-1.5 rounded-lg border p-3 text-center transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
                on ? "border-primary/60 bg-primary/5" : "bg-card hover:bg-muted/50"
              }`}
            >
              {a.key === "local" ? (
                <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-xl border bg-background text-muted-foreground">
                  <HardDrive className="size-[55%]" />
                </span>
              ) : (
                <AppIcon app={a.key} className="size-10" />
              )}
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-foreground">{a.label}</span>
                <span className="block truncate text-xs text-muted-foreground">{a.sub}</span>
              </span>
            </button>
          )
        })}
      </div>

      <div role="tabpanel" id="connect-panel" aria-labelledby={`connect-tab-${app}`} className="grid min-w-0 gap-4 rounded-lg border bg-muted/20 p-4 sm:p-5">
        <div className="min-w-0">
          <p className="font-medium text-foreground">{app === "local" ? "Run it on this computer" : `Add Marketing AI to ${current.label}`}</p>
          <p className="text-sm text-muted-foreground">
            {app === "local"
              ? "A local server for the owner: every tool, no sign-in, no limits. It works only on the machine that runs the app."
              : "You sign in here and press Allow. Nothing to copy or keep secret."}
          </p>
        </div>

        {app === "claude-code" ? (
          <>
            <CopyBox label="Claude Code command" value={`claude mcp add --transport http ${SERVER_NAME} ${url}`} />
            <Steps
              items={[
                <>Paste the command into your terminal.</>,
                <>
                  Start Claude Code, type <Code>/mcp</Code>, pick {SERVER_NAME} and choose <b>Authenticate</b>.
                </>,
                <>
                  The Allow page opens here: tick the tools, review, press <b>Allow</b>.
                </>,
              ]}
            />
          </>
        ) : null}

        {app === "claude" ? (
          <>
            {isLocalhost ? (
              <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                claude.ai and Claude Desktop connect from the internet, so they cannot reach {url}. Set <Code>APP_PUBLIC_URL</Code> to a public
                address first.
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <a href={claudeLink} target="_blank" rel="noopener noreferrer">
                  Add to Claude
                  <ExternalLink aria-hidden />
                </a>
              </Button>
            </div>
            <Steps
              items={[
                <>Press the button. Claude opens with the name and URL filled in.</>,
                <>
                  Check them and press <b>Add</b>, then <b>Connect</b>.
                </>,
                <>
                  The Allow page opens here: tick the tools, review, press <b>Allow</b>. Claude Desktop uses the same connectors as claude.ai.
                </>,
              ]}
            />
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Button did nothing? Add it by hand</summary>
              <div className="mt-3 grid gap-3">
                <p className="text-foreground">
                  In Claude open <b>Settings &gt; Connectors &gt; Add custom connector</b>, name it Marketing AI and paste:
                </p>
                <CopyBox label="MCP URL" value={url} />
              </div>
            </details>
          </>
        ) : null}

        {app === "cursor" ? (
          <>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <a href={cursorLink}>
                  Add to Cursor
                  <ExternalLink aria-hidden />
                </a>
              </Button>
            </div>
            <Steps
              items={[
                <>Press the button. Cursor opens with Marketing AI ready to install.</>,
                <>Confirm, then choose to sign in.</>,
                <>
                  The Allow page opens here: tick the tools, review, press <b>Allow</b>.
                </>,
              ]}
            />
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Nothing opened? Add it by hand</summary>
              <div className="mt-3 grid gap-3">
                <p className="text-foreground">
                  Put this in <Code>.cursor/mcp.json</Code> (or Cursor&apos;s MCP settings):
                </p>
                <CopyBox label="Cursor config" value={jsonConfig} />
              </div>
            </details>
          </>
        ) : null}

        {app === "other" ? (
          <>
            <p className="text-sm text-foreground">Any app that can add a remote MCP server and sign in with OAuth works. Give it this URL:</p>
            <CopyBox label="MCP URL" value={url} />
            <p className="text-sm text-muted-foreground">Apps that read a JSON config usually take this shape:</p>
            <CopyBox label="JSON config" value={jsonConfig} />
            <p className="text-sm text-muted-foreground">
              The app opens the Allow page, you tick the tools and press Allow. Apps that can only send a fixed key cannot connect.
            </p>
          </>
        ) : null}

        {app === "local" ? (
          <>
            <CopyBox label="Local server command" value={`claude mcp add ${SERVER_NAME}-local -- npm run --silent mcp:stdio`} />
            <Steps
              items={[
                <>Open a terminal in the app&apos;s folder (where package.json is).</>,
                <>Paste the command. Claude Code starts the server itself when it needs it.</>,
                <>Calls are logged as stdio in the MCP audit log. They do not count against the daily limits.</>,
              ]}
            />
          </>
        ) : null}
      </div>
    </div>
  )
}
