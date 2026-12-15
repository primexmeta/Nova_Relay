// Row changes, published in-process so the dashboard can stay live (lib/db/realtime routes them to the browser).
// One emitter for the whole process: Next and the Express server load this file through different module graphs, so
// it is kept on globalThis.

import { EventEmitter } from "node:events"

export type ChangeEvent = {
    table: string
    eventType: "INSERT" | "UPDATE" | "DELETE"
    new: Record<string, unknown>
    old: Record<string, unknown>
}

const g = globalThis as unknown as { __dbEvents?: EventEmitter }
export const dbEvents: EventEmitter = g.__dbEvents ?? (g.__dbEvents = new EventEmitter().setMaxListeners(0))

export const emitChange = (e: ChangeEvent) => {
    if (dbEvents.listenerCount("change")) dbEvents.emit("change", e)
}
