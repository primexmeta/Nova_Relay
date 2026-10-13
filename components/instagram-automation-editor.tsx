"use client"

import { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Check, ImageOff, Loader2, MessageCircle, Plus, Radio, Send, Sparkles, Trash2, X } from "lucide-react"
import { getInstagramContent, saveInstagramAutomation, type InstagramConnection } from "@/lib/instagram/automations.action"
import {
  automationTemplateSchema,
  defaultTemplateInput,
  TEMPLATES,
  type AutomationTemplateInput,
  type TemplateKey,
} from "@/lib/instagram/templates"
import type { ContentItem } from "@/lib/instagram/types"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"

// The form every Instagram automation is edited through. Each template is a form that
// lib/instagram/templates.ts compiles into the step graph the engine runs.

type Values<K extends TemplateKey> = Extract<AutomationTemplateInput, { template: K }>["values"]
type LinkButton = { title?: string; url?: string }
type MenuOption = { title?: string; reply?: string; buttons?: LinkButton[] }

const TEMPLATE_ICONS: Record<TemplateKey, typeof MessageCircle> = {
  comment_actions: MessageCircle,
  dm_keyword: Send,
  story_dm: Sparkles,
  live_comment_dm: Radio,
}

// ---------------------------------------------------------------------------
// Small building blocks
// ---------------------------------------------------------------------------

function Section({
  title,
  description,
  enabled,
  onToggle,
  children,
}: {
  title: string
  description?: string
  enabled?: boolean
  onToggle?: (on: boolean) => void
  children?: React.ReactNode
}) {
  const open = enabled ?? true
  return (
    <section className="bg-white rounded-xl border border-border/60 overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border/60">
        <div>
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
        </div>
        {onToggle && <Switch checked={open} onCheckedChange={onToggle} aria-label={title} />}
      </div>
      {open && children && <div className="p-4 space-y-4">{children}</div>}
    </section>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">{label}</Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

function MessageField({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <Field label={label} hint={hint ?? "Use {first_name}, {name} or {username} to personalise."}>
      <Textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} maxLength={640} />
      <p className="text-[11px] text-muted-foreground text-right tabular-nums">{value.length}/640</p>
    </Field>
  )
}

function KeywordsInput({
  keywords,
  match,
  onChange,
  emptyHint = "No keywords: every one triggers it.",
}: {
  keywords: string[]
  match: "contains" | "exact"
  onChange: (next: { keywords: string[]; match: "contains" | "exact" }) => void
  emptyHint?: string
}) {
  const [draft, setDraft] = useState("")
  const add = () => {
    const words = draft
      .split(",")
      .map((w) => w.trim())
      .filter((w) => w && !keywords.some((k) => k.toLowerCase() === w.toLowerCase()))
    if (words.length) onChange({ keywords: [...keywords, ...words], match })
    setDraft("")
  }
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          value={draft}
          placeholder="Type a keyword and press Enter"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault()
              add()
            }
          }}
          onBlur={add}
        />
        <Select value={match} onValueChange={(v) => onChange({ keywords, match: v as "contains" | "exact" })}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="contains">Contains</SelectItem>
            <SelectItem value="exact">Exact match</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {keywords.length ? (
        <div className="flex flex-wrap gap-1.5">
          {keywords.map((k) => (
            <span key={k} className="inline-flex items-center gap-1 rounded-md bg-pink-500/10 px-2 py-1 text-xs font-medium text-pink-700">
              {k}
              <button type="button" onClick={() => onChange({ keywords: keywords.filter((x) => x !== k), match })} aria-label={`Remove ${k}`}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground">{emptyHint}</p>
      )}
    </div>
  )
}

function LinkButtonsEditor({ buttons, onChange, max = 3 }: { buttons: LinkButton[]; onChange: (b: LinkButton[]) => void; max?: number }) {
  return (
    <div className="space-y-2">
      {buttons.map((b, i) => (
        <div key={i} className="flex gap-2">
          <Input
            className="w-40"
            placeholder="Button label"
            maxLength={20}
            value={b.title ?? ""}
            onChange={(e) => onChange(buttons.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
          />
          <Input
            placeholder="https://…"
            value={b.url ?? ""}
            onChange={(e) => onChange(buttons.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))}
          />
          <Button type="button" variant="ghost" size="icon" onClick={() => onChange(buttons.filter((_, j) => j !== i))}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      {buttons.length < max && (
        <Button type="button" variant="outline" size="sm" className="gap-1" onClick={() => onChange([...buttons, { title: "", url: "" }])}>
          <Plus className="h-3.5 w-3.5" /> Add link button
        </Button>
      )}
    </div>
  )
}

function MenuEditor({
  options,
  style,
  onChange,
}: {
  options: MenuOption[]
  style: "chips" | "buttons"
  onChange: (next: { options: MenuOption[]; style: "chips" | "buttons" }) => void
}) {
  const set = (i: number, patch: Partial<MenuOption>) =>
    onChange({ options: options.map((o, j) => (j === i ? { ...o, ...patch } : o)), style })
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Label className="text-xs">Show options as</Label>
        <Select value={style} onValueChange={(v) => onChange({ options, style: v as "chips" | "buttons" })}>
          <SelectTrigger className="w-56 h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="chips">Quick-reply chips (up to 13)</SelectItem>
            <SelectItem value="buttons">Buttons (up to 3)</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {options.map((o, i) => (
        <div key={i} className="rounded-lg border border-border/60 p-3 space-y-2">
          <div className="flex gap-2">
            <Input placeholder="Option label" maxLength={20} value={o.title ?? ""} onChange={(e) => set(i, { title: e.target.value })} />
            <Button type="button" variant="ghost" size="icon" onClick={() => onChange({ options: options.filter((_, j) => j !== i), style })}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
          <Textarea placeholder="What's sent when they tap it" rows={2} maxLength={640} value={o.reply ?? ""} onChange={(e) => set(i, { reply: e.target.value })} />
          <LinkButtonsEditor buttons={o.buttons ?? []} onChange={(buttons) => set(i, { buttons })} />
        </div>
      ))}
      {options.length < (style === "buttons" ? 3 : 13) && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1"
          onClick={() => onChange({ options: [...options, { title: "", reply: "", buttons: [] }], style })}
        >
          <Plus className="h-3.5 w-3.5" /> Add menu option
        </Button>
      )}
    </div>
  )
}

function PostPicker({
  connectionId,
  selected,
  onChange,
}: {
  connectionId: string
  selected: string[]
  onChange: (ids: string[]) => void
}) {
  const [items, setItems] = useState<ContentItem[] | null>(null)
  const [specific, setSpecific] = useState(selected.length > 0)

  useEffect(() => {
    if (!specific || !connectionId) return
    let cancelled = false
    setItems(null)
    getInstagramContent(connectionId)
      .then((list) => !cancelled && setItems(list))
      .catch(() => !cancelled && setItems([]))
    return () => {
      cancelled = true
    }
  }, [specific, connectionId])

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant={specific ? "outline" : "default"}
          onClick={() => {
            setSpecific(false)
            onChange([])
          }}
        >
          Any post or reel
        </Button>
        <Button type="button" size="sm" variant={specific ? "default" : "outline"} onClick={() => setSpecific(true)}>
          Specific posts
        </Button>
      </div>
      {specific &&
        (items === null ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading your recent posts…
          </div>
        ) : items.length === 0 ? (
          <p className="text-xs text-muted-foreground">No posts found, or Instagram couldn&apos;t be reached.</p>
        ) : (
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
            {items.map((item) => {
              const on = selected.includes(item.id)
              return (
                <button
                  type="button"
                  key={item.id}
                  title={item.caption ?? item.kind}
                  onClick={() => onChange(on ? selected.filter((x) => x !== item.id) : [...selected, item.id])}
                  className={`relative aspect-square overflow-hidden rounded-lg border-2 ${on ? "border-pink-600" : "border-transparent"} bg-muted`}
                >
                  {item.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <ImageOff className="m-auto h-5 w-5 text-muted-foreground" />
                  )}
                  {on && (
                    <span className="absolute right-1 top-1 rounded-full bg-pink-600 p-0.5 text-white">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                  <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[9px] text-white">{item.kind}</span>
                </button>
              )
            })}
          </div>
        ))}
    </div>
  )
}

function TextList({ texts, onChange }: { texts: string[]; onChange: (t: string[]) => void }) {
  return (
    <div className="space-y-2">
      {texts.map((t, i) => (
        <div key={i} className="flex gap-2">
          <Input value={t} maxLength={2200} onChange={(e) => onChange(texts.map((x, j) => (j === i ? e.target.value : x)))} />
          <Button type="button" variant="ghost" size="icon" onClick={() => onChange(texts.filter((_, j) => j !== i))}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" className="gap-1" onClick={() => onChange([...texts, ""])}>
        <Plus className="h-3.5 w-3.5" /> Add variation
      </Button>
      <p className="text-[11px] text-muted-foreground">One is picked at random each time, so the replies don&apos;t look copy-pasted.</p>
    </div>
  )
}

/** What the DM will look like in their inbox. */
function DmPreview({ text, buttons }: { text: string; buttons: string[] }) {
  return (
    <div className="bg-white rounded-xl border border-border/60 p-4 lg:sticky lg:top-4">
      <p className="text-xs font-semibold text-muted-foreground mb-3">DM preview</p>
      <div className="rounded-2xl bg-muted/60 p-3 max-w-[260px]">
        <p className="text-sm whitespace-pre-wrap break-words">{text || "Your message…"}</p>
        {buttons.length > 0 && (
          <div className="mt-2 space-y-1">
            {buttons.map((b, i) => (
              <div key={i} className="rounded-lg bg-white py-1.5 text-center text-xs font-semibold text-blue-600">
                {b || "Button"}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Template forms
// ---------------------------------------------------------------------------

function CommentActionsForm({
  values,
  set,
  connectionId,
}: {
  values: Values<"comment_actions">
  set: (v: Values<"comment_actions">) => void
  connectionId: string
}) {
  const { trigger, dm, followGate, publicReply } = values
  return (
    <>
      <Section title="When someone comments" description="Choose which posts and which words start this automation">
        <Field label="On">
          <PostPicker
            connectionId={connectionId}
            selected={trigger.mediaIds ?? []}
            onChange={(mediaIds) => set({ ...values, trigger: { ...trigger, mediaIds } })}
          />
        </Field>
        <Field label="Keywords">
          <KeywordsInput
            keywords={trigger.keywords ?? []}
            match={trigger.match ?? "contains"}
            emptyHint="No keywords: every comment triggers it."
            onChange={(k) => set({ ...values, trigger: { ...trigger, ...k } })}
          />
        </Field>
      </Section>

      <Section
        title="Send them a DM"
        description="A private reply to their comment — lands in their inbox"
        enabled={dm.enabled}
        onToggle={(enabled) => set({ ...values, dm: { ...dm, enabled } })}
      >
        <MessageField label="Message" value={dm.message ?? ""} onChange={(message) => set({ ...values, dm: { ...dm, message } })} />
        {!followGate.enabled && (
          <>
            {!(dm.quickReplies ?? []).length && (
              <Field label="Link buttons">
                <LinkButtonsEditor buttons={dm.buttons ?? []} onChange={(buttons) => set({ ...values, dm: { ...dm, buttons } })} />
              </Field>
            )}
            {!(dm.buttons ?? []).length && (
              <Field label="Menu" hint="Turn the DM into a conversation: each option sends its own reply.">
                <MenuEditor
                  options={dm.quickReplies ?? []}
                  style={dm.menuStyle ?? "chips"}
                  onChange={({ options, style }) => set({ ...values, dm: { ...dm, quickReplies: options, menuStyle: style } })}
                />
              </Field>
            )}
          </>
        )}
      </Section>

      <Section
        title="Ask them to follow first"
        description="They tap “I followed”, we check, then send the reward"
        enabled={followGate.enabled}
        onToggle={(enabled) => set({ ...values, followGate: { ...followGate, enabled } })}
      >
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Confirm button label">
            <Input
              maxLength={20}
              value={followGate.confirmButton ?? ""}
              onChange={(e) => set({ ...values, followGate: { ...followGate, confirmButton: e.target.value } })}
            />
          </Field>
          <Field label="Profile button">
            <div className="flex items-center gap-2">
              <Switch
                checked={followGate.profileButton ?? true}
                onCheckedChange={(profileButton) => set({ ...values, followGate: { ...followGate, profileButton } })}
              />
              <Input
                maxLength={20}
                disabled={!(followGate.profileButton ?? true)}
                value={followGate.profileButtonLabel ?? ""}
                onChange={(e) => set({ ...values, followGate: { ...followGate, profileButtonLabel: e.target.value } })}
              />
            </div>
          </Field>
        </div>
        <MessageField
          label="Reward message (they follow)"
          value={followGate.rewardMessage ?? ""}
          onChange={(rewardMessage) => set({ ...values, followGate: { ...followGate, rewardMessage } })}
        />
        <Field label="Reward link buttons">
          <LinkButtonsEditor
            buttons={followGate.rewardButtons ?? []}
            onChange={(rewardButtons) => set({ ...values, followGate: { ...followGate, rewardButtons } })}
          />
        </Field>
        <MessageField
          label="Not following yet"
          value={followGate.notFollowingMessage ?? ""}
          onChange={(notFollowingMessage) => set({ ...values, followGate: { ...followGate, notFollowingMessage } })}
        />
      </Section>

      <Section
        title="Reply to the comment publicly"
        description="Posted under their comment after the DM goes out"
        enabled={publicReply.enabled}
        onToggle={(enabled) => set({ ...values, publicReply: { ...publicReply, enabled } })}
      >
        <TextList texts={publicReply.texts ?? []} onChange={(texts) => set({ ...values, publicReply: { ...publicReply, texts } })} />
      </Section>
    </>
  )
}

function DmKeywordForm({ values, set }: { values: Values<"dm_keyword">; set: (v: Values<"dm_keyword">) => void }) {
  return (
    <>
      <Section title="When someone DMs you" description="Match words in their message">
        <KeywordsInput
          keywords={values.trigger.keywords ?? []}
          match={values.trigger.match ?? "contains"}
          emptyHint="No keywords: every DM triggers it."
          onChange={(trigger) => set({ ...values, trigger })}
        />
      </Section>
      <Section title="Reply with">
        <MessageField label="Message" value={values.message} onChange={(message) => set({ ...values, message })} />
        {!(values.quickReplies ?? []).length && (
          <Field label="Link buttons">
            <LinkButtonsEditor buttons={values.buttons ?? []} onChange={(buttons) => set({ ...values, buttons })} />
          </Field>
        )}
        {!(values.buttons ?? []).length && (
          <Field label="Menu">
            <MenuEditor
              options={values.quickReplies ?? []}
              style={values.menuStyle ?? "chips"}
              onChange={({ options, style }) => set({ ...values, quickReplies: options, menuStyle: style })}
            />
          </Field>
        )}
      </Section>
    </>
  )
}

function StoryForm({ values, set }: { values: Values<"story_dm">; set: (v: Values<"story_dm">) => void }) {
  const on = values.on ?? "reply"
  return (
    <>
      <Section title="When someone…">
        <div className="flex gap-2">
          <Button type="button" size="sm" variant={on === "reply" ? "default" : "outline"} onClick={() => set({ ...values, on: "reply" })}>
            Replies to your story
          </Button>
          <Button type="button" size="sm" variant={on === "mention" ? "default" : "outline"} onClick={() => set({ ...values, on: "mention" })}>
            Mentions you in their story
          </Button>
        </div>
        {on === "reply" && (
          <Field label="Keywords">
            <KeywordsInput
              keywords={values.trigger.keywords ?? []}
              match={values.trigger.match ?? "contains"}
              emptyHint="No keywords: every story reply triggers it."
              onChange={(trigger) => set({ ...values, trigger })}
            />
          </Field>
        )}
      </Section>
      <Section title="DM them back">
        <MessageField label="Message" value={values.message} onChange={(message) => set({ ...values, message })} />
        <Field label="Link buttons">
          <LinkButtonsEditor buttons={values.buttons ?? []} onChange={(buttons) => set({ ...values, buttons })} />
        </Field>
      </Section>
    </>
  )
}

function LiveForm({ values, set }: { values: Values<"live_comment_dm">; set: (v: Values<"live_comment_dm">) => void }) {
  return (
    <>
      <Section title="When someone comments on your Live" description="Instagram only allows the DM while you're still live">
        <KeywordsInput
          keywords={values.trigger.keywords ?? []}
          match={values.trigger.match ?? "contains"}
          emptyHint="No keywords: every Live comment triggers it."
          onChange={(trigger) => set({ ...values, trigger })}
        />
      </Section>
      <Section title="DM them">
        <MessageField label="Message" value={values.message} onChange={(message) => set({ ...values, message })} />
        <Field label="Link buttons">
          <LinkButtonsEditor buttons={values.buttons ?? []} onChange={(buttons) => set({ ...values, buttons })} />
        </Field>
      </Section>
    </>
  )
}

/** The first DM the person will receive, for the preview. */
function firstDm(input: AutomationTemplateInput): { text: string; buttons: string[] } | null {
  if (input.template === "comment_actions") {
    const { dm, followGate } = input.values
    if (!dm.enabled) return null
    const buttons = followGate.enabled
      ? [...((followGate.profileButton ?? true) ? [followGate.profileButtonLabel ?? ""] : []), followGate.confirmButton ?? ""]
      : (dm.buttons ?? []).length
        ? (dm.buttons ?? []).map((b) => b.title ?? "")
        : (dm.quickReplies ?? []).map((q) => q.title ?? "")
    return { text: dm.message ?? "", buttons }
  }
  if (input.template === "dm_keyword") {
    const v = input.values
    const buttons = (v.buttons ?? []).length ? (v.buttons ?? []).map((b) => b.title ?? "") : (v.quickReplies ?? []).map((q) => q.title ?? "")
    return { text: v.message, buttons }
  }
  return { text: input.values.message, buttons: (input.values.buttons ?? []).map((b) => b.title ?? "") }
}

// ---------------------------------------------------------------------------
// The editor
// ---------------------------------------------------------------------------

export function InstagramAutomationEditor({
  connections,
  initial,
}: {
  connections: Pick<InstagramConnection, "id" | "username" | "external_account_id">[]
  initial?: { id: string; name: string; connectionId: string; status: string; input: AutomationTemplateInput }
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [name, setName] = useState(initial?.name ?? TEMPLATES.comment_actions.name)
  const [connectionId, setConnectionId] = useState(initial?.connectionId ?? connections[0]?.id ?? "")
  const [input, setInput] = useState<AutomationTemplateInput>(initial?.input ?? defaultTemplateInput("comment_actions"))
  const [error, setError] = useState<string | null>(null)

  const pickTemplate = (key: TemplateKey) => {
    if (key === input.template) return
    setInput(defaultTemplateInput(key))
    // Only replace a name the user hasn't changed from a template's default.
    if (Object.values(TEMPLATES).some((t) => t.name === name)) setName(TEMPLATES[key].name)
  }

  const save = (activate: boolean) => {
    const check = automationTemplateSchema.safeParse(input)
    if (!check.success) {
      setError(check.error.issues[0]?.message ?? "Check the automation's fields")
      return
    }
    setError(null)
    startTransition(async () => {
      const result = await saveInstagramAutomation({ id: initial?.id, name, connectionId, activate, template: input })
      if (result.error) {
        setError(result.error)
        toast.error(result.error)
        return
      }
      toast.success(activate ? "Automation is live" : "Saved as draft")
      router.push("/instagram/automations")
      router.refresh()
    })
  }

  const preview = firstDm(input)

  return (
    <div className="space-y-5">
      {!initial && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(Object.keys(TEMPLATES) as TemplateKey[]).map((key) => {
            const Icon = TEMPLATE_ICONS[key]
            const on = input.template === key
            return (
              <button
                type="button"
                key={key}
                onClick={() => pickTemplate(key)}
                className={`text-left rounded-xl border p-4 transition-all ${on ? "border-pink-500 bg-pink-50/50 shadow-sm" : "border-border/60 bg-white hover:border-pink-200"}`}
              >
                <div className="h-9 w-9 rounded-lg bg-pink-500/10 flex items-center justify-center mb-2">
                  <Icon className="h-4 w-4 text-pink-600" />
                </div>
                <p className="text-sm font-semibold text-foreground">{TEMPLATES[key].name}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{TEMPLATES[key].description}</p>
              </button>
            )
          })}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <Section title="Basics">
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Name">
                <Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label="Instagram account">
                <Select value={connectionId} onValueChange={setConnectionId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose an account" />
                  </SelectTrigger>
                  <SelectContent>
                    {connections.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        @{c.username ?? c.external_account_id}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
          </Section>

          {input.template === "comment_actions" && (
            <CommentActionsForm values={input.values} set={(values) => setInput({ template: "comment_actions", values })} connectionId={connectionId} />
          )}
          {input.template === "dm_keyword" && (
            <DmKeywordForm values={input.values} set={(values) => setInput({ template: "dm_keyword", values })} />
          )}
          {input.template === "story_dm" && <StoryForm values={input.values} set={(values) => setInput({ template: "story_dm", values })} />}
          {input.template === "live_comment_dm" && (
            <LiveForm values={input.values} set={(values) => setInput({ template: "live_comment_dm", values })} />
          )}
        </div>

        <div className="space-y-4">
          {preview && <DmPreview text={preview.text} buttons={preview.buttons} />}
          <div className="bg-white rounded-xl border border-border/60 p-4 space-y-3">
            {error && <p className="rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
            <Button className="w-full gap-2" disabled={pending || !connectionId} onClick={() => save(true)}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {initial?.status === "active" ? "Save changes" : "Save & turn on"}
            </Button>
            <Button variant="outline" className="w-full" disabled={pending || !connectionId} onClick={() => save(false)}>
              Save as draft
            </Button>
            <p className="text-[11px] text-muted-foreground">
              Replies go out a few seconds after the comment or message, so they read as human.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
