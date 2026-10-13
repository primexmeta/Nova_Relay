/**
 * The person's own details, written into a message where the copy asks for them.
 *
 * `{first_name}`, `{name}`, `{username}`, `{email}`. Single and double braces both count, and
 * case and spacing inside the braces are forgiven. A name the list does not know is left as
 * written: it may be somebody's actual text.
 */

export type Person = {
  display_name: string | null
  username: string | null
  email: string | null
}

export const VARIABLES = ["first_name", "name", "username", "email"] as const
type Variable = (typeof VARIABLES)[number]

const PATTERN = /\{\{?\s*([a-z_]+)\s*\}?\}/gi

/** Whether the text asks for the person's name, so it is worth fetching before sending. */
export function needsName(text: string): boolean {
  for (const match of text.matchAll(PATTERN)) {
    const key = match[1].toLowerCase()
    if (key === "first_name" || key === "name") return true
  }
  return false
}

function valueOf(key: Variable, person: Person): string {
  const name = person.display_name?.trim() || ""
  switch (key) {
    case "first_name":
      return name.split(/\s+/)[0] || ""
    case "name":
      return name
    case "username":
      return person.username?.trim() ?? ""
    case "email":
      return person.email?.trim() ?? ""
  }
}

/**
 * The text with every known variable filled in. A value nobody has becomes nothing and the space
 * it leaves is tidied, so "Hey {first_name}! 👋" reads "Hey! 👋" rather than "Hey ! 👋".
 */
export function fillVariables(text: string, person: Person): string {
  let emptied = false
  const filled = text.replace(PATTERN, (whole, raw: string) => {
    const key = raw.toLowerCase() as Variable
    if (!VARIABLES.includes(key)) return whole
    const value = valueOf(key, person)
    if (!value) emptied = true
    return value
  })
  if (!emptied) return filled
  return filled.replace(/[ \t]+([!?.,:;])/g, "$1").replace(/[ \t]{2,}/g, " ").trim()
}
