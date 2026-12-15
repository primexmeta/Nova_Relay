import type { ExampleMap } from "./types"
import { EXAMPLES as basics } from "./basics"
import { EXAMPLES as inbox } from "./inbox"
import { EXAMPLES as contacts } from "./contacts"
import { EXAMPLES as automations } from "./automations"
import { EXAMPLES as more } from "./more"

export type { ExampleMap, ExampleResponse, RouteExample } from "./types"

/** Every route's request and response examples, keyed "METHOD /path". */
export const EXAMPLES: ExampleMap = { ...basics, ...inbox, ...contacts, ...automations, ...more }
