// Who may use this install. It has one owner (or a few people acting as the owner), listed by email in OWNER_EMAILS
// as a comma-separated list. Compared case-insensitively. No server-only imports, so the proxy can use it too.

export function ownerEmails(): string[] {
  return (process.env.OWNER_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
}

export function isOwnerEmail(email: string | null | undefined): boolean {
  if (!email) return false
  return ownerEmails().includes(email.trim().toLowerCase())
}
