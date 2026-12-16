"use client"

// When something outside the page changes data (the AI assistant after the owner approves an action), the page under
// it refreshes on its own: the server components render again, then the page is mounted afresh so editors that copied
// their props into state show the new values.

import { Fragment, useEffect, useRef, useState, useTransition, type ReactNode } from "react"
import { useRouter } from "next/navigation"

const DATA_CHANGED = "nova:data-changed"

/** Tell the open page that its data changed. */
export function notifyDataChanged() {
  window.dispatchEvent(new Event(DATA_CHANGED))
}

export function DataRefreshBoundary({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [generation, setGeneration] = useState(0)
  const [refreshing, startRefresh] = useTransition()
  const waiting = useRef(false)

  useEffect(() => {
    const onChange = () => {
      waiting.current = true
      startRefresh(() => router.refresh())
    }
    window.addEventListener(DATA_CHANGED, onChange)
    return () => window.removeEventListener(DATA_CHANGED, onChange)
  }, [router])

  useEffect(() => {
    if (refreshing || !waiting.current) return
    waiting.current = false
    setGeneration((g) => g + 1)
  }, [refreshing])

  return <Fragment key={generation}>{children}</Fragment>
}
