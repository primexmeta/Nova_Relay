"use client"

import { ConnectionEditor } from "@/components/mcp/connection-editor"
import { answerConsent } from "./actions"

/** The Allow page's editor: Allow sends the ticked tools, Cancel refuses; both send the browser back to the app. */
export function ConsentEditor({ requestId, appName, initial }: { requestId: string; appName: string; initial: string[] | null }) {
  async function answer(approve: boolean, tools: string[]): Promise<{ error?: string }> {
    const result = await answerConsent(requestId, approve, tools)
    if (result.redirectTo) {
      window.location.assign(result.redirectTo)
      // keep the buttons busy while the browser leaves
      await new Promise(() => {})
    }
    return { error: result.error ?? "Something went wrong." }
  }

  return (
    <ConnectionEditor
      appName={appName}
      initial={initial}
      layout="wizard"
      submitLabel="Allow"
      isUpdate={initial !== null}
      onSubmit={(tools) => answer(true, tools)}
      onCancel={() => answer(false, [])}
    />
  )
}
