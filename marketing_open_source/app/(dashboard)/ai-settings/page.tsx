import { BrainCircuit } from "lucide-react";
import { getAiSettings } from "@/app/ai-actions";
import { AiSettingsForm } from "@/components/ai-settings-form";

export const dynamic = "force-dynamic";

export default async function AiSettingsPage() {
    const status = await getAiSettings();

    return (
        <div className="w-full max-w-4xl space-y-5">
            <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#128C7E] via-[#25D366] to-[#128C7E] p-4">
                <div className="relative flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/20 backdrop-blur-sm">
                        <BrainCircuit className="h-5 w-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold tracking-tight text-white">AI</h1>
                        <p className="text-sm text-white/80">The key and models behind AI replies, summaries and the other AI features</p>
                    </div>
                </div>
            </div>
            <AiSettingsForm status={status} />
        </div>
    );
}
