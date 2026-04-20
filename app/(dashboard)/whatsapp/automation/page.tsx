export const dynamic = "force-dynamic"

import { getAutomationSettings, getAiPromptConfig, getConditionalFlows } from "@/app/automation-actions"
import { AutomationToggles } from "@/components/automation-toggles"
import { AiPromptConfigForm } from "@/components/ai-prompt-config-form"
import { ConditionalFlowsManager } from "@/components/conditional-flows-manager"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Bot, GitBranch, Sparkles } from "lucide-react"

export default async function WhatsAppAutomationPage() {
    const [settings, promptConfig, flows] = await Promise.all([
        getAutomationSettings("whatsapp"),
        getAiPromptConfig("whatsapp"),
        getConditionalFlows("whatsapp"),
    ])

    return (
        <div className="w-full space-y-5">
            {/* Header */}
            <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 p-4">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.12),transparent_70%)]" />
                <div className="relative flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
                        <Sparkles className="h-5 w-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">WhatsApp Automation</h1>
                        <p className="text-white/80 text-sm">AI-powered + conditional rule-based auto-replies</p>
                    </div>
                </div>
            </div>

            {/* Engine Toggles (always visible) */}
            {settings && <AutomationToggles platform="whatsapp" settings={settings} />}

            {/* Tabs */}
            <Tabs defaultValue="ai">
                <TabsList className="grid w-full grid-cols-2 max-w-sm">
                    <TabsTrigger value="ai" className="gap-1.5 text-xs"><Bot className="h-3.5 w-3.5" />AI Config</TabsTrigger>
                    <TabsTrigger value="conditional" className="gap-1.5 text-xs"><GitBranch className="h-3.5 w-3.5" />Flows</TabsTrigger>
                </TabsList>

                <TabsContent value="ai" className="mt-4">
                    {promptConfig ? (
                        <AiPromptConfigForm platform="whatsapp" config={promptConfig} />
                    ) : (
                        <div className="bg-white rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                            Could not load AI prompt configuration.
                        </div>
                    )}
                </TabsContent>

                <TabsContent value="conditional" className="mt-4">
                    <ConditionalFlowsManager platform="whatsapp" flows={flows} />
                </TabsContent>
            </Tabs>
        </div>
    )
}
