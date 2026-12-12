# Developer Onboarding Guide

Welcome to the Marketing AI Automation platform! This guide will help you get started quickly.

## 🎯 Quick Start (5 Minutes)

```bash
# 1. Clone and install
git clone <repo-url>
cd marketing_ai_automation
npm install

# 2. Set up environment
cp .env .env.local
# Edit .env.local with your Supabase credentials

# 3. Run migrations
npm install -g supabase
supabase link --project-ref <your-project-id>
supabase db push

# 4. Start development server
npm run dev
# Open http://localhost:3000
```

## 📁 Project Structure Overview

```
marketing_ai_automation/
├── app/                      # Next.js App Router (routes & server actions)
│   ├── (dashboard)/         # Protected routes (requires login)
│   │   ├── email/          # Email marketing module
│   │   ├── whatsapp/       # WhatsApp module
│   │   ├── sms/            # SMS module
│   │   └── instagram/      # Instagram module
│   ├── login/              # Authentication page
│   └── *-actions.ts        # Server Actions (API functions)
│
├── components/              # React components
│   ├── ui/                 # Reusable UI components (buttons, inputs, etc.)
│   └── *.tsx               # Business components (tables, forms, etc.)
│
├── lib/                    # Business logic utilities
├── utils/                  # Core utilities (Supabase client, helpers)
└── supabase/               # Database migrations
    └── migrations/         # SQL files for database schema
```

## 🧩 Key Concepts

### 1. Server Actions (The API Layer)

**What are they?**: Functions that run on the server, called from client components.

**Example**:
```typescript
// app/actions.ts (Server Action)
"use server"

export async function createContact(formData: FormData) {
  const supabase = createSupabaseAdminClient()
  const email = formData.get("email") as string
  
  const { error } = await supabase.from("contacts").insert({ email })
  
  if (error) return { error: error.message }
  return { success: "Contact created!" }
}

// Component usage
"use client"

function ContactForm() {
  const handleSubmit = async (formData: FormData) => {
    const result = await createContact(formData)
    if (result.error) toast.error(result.error)
    else toast.success(result.success)
  }
  
  return <form action={handleSubmit}>...</form>
}
```

### 2. Database Access (Supabase)

**Pattern**: All database queries go through Supabase client.

```typescript
// Create client (server-side)
const supabase = createSupabaseAdminClient()

// Query
const { data, error } = await supabase
  .from("contacts")
  .select("*")
  .eq("audience_id", audienceId)
  .order("created_at", { ascending: false })

// Insert
const { error } = await supabase
  .from("contacts")
  .insert({ email, name })

// Update
const { error } = await supabase
  .from("contacts")
  .update({ name: "New Name" })
  .eq("id", contactId)

// Delete
const { error } = await supabase
  .from("contacts")
  .delete()
  .eq("id", contactId)
```

### 3. Server Components vs Client Components

**Server Components** (default):
- Run on server during request
- Can directly access database
- Cannot use React hooks (useState, useEffect)
- Better performance (less JavaScript sent to browser)

```typescript
// No "use client" directive = Server Component
async function ContactList() {
  const contacts = await getContacts()  // Direct database access
  return <div>{contacts.map(c => <ContactCard key={c.id} contact={c} />)}</div>
}
```

**Client Components**:
- Run in browser
- Can use React hooks
- Need for interactivity (buttons, forms, etc.)

```typescript
"use client"  // ← This makes it a Client Component

function ContactForm() {
  const [email, setEmail] = useState("")  // Can use hooks
  
  return <input value={email} onChange={e => setEmail(e.target.value)} />
}
```

### 4. Feature Flags

**Purpose**: Enable/disable modules per deployment.

```typescript
// app/actions/featureFlags.ts
export function getFeatureFlags() {
  return {
    email: process.env.IS_EMAIL_ENABLED === 'true',
    whatsapp: process.env.IS_WHATSAPP_ENABLED === 'true',
    sms: process.env.IS_SMS_ENABLED === 'true',
    instagram: process.env.IS_INSTAGRAM_ENABLED === 'true',
  }
}

// Usage in layout
const flags = getFeatureFlags()
// Sidebar only shows enabled modules
```

## 🛠️ Common Development Tasks

### Adding a New Feature

**Example**: Add a "Tags" feature to contacts

1. **Database Migration**:
```bash
# Create migration file
supabase migration new add_tags_to_contacts
```

```sql
-- supabase/migrations/YYYYMMDDHHMMSS_add_tags_to_contacts.sql
ALTER TABLE contacts ADD COLUMN tags TEXT[];

CREATE INDEX idx_contacts_tags ON contacts USING gin(tags);
```

2. **Server Action**:
```typescript
// app/actions.ts
export async function updateContactTags(contactId: string, tags: string[]) {
  const supabase = createSupabaseAdminClient()
  const { error } = await supabase
    .from("contacts")
    .update({ tags })
    .eq("id", contactId)
  
  if (error) return { error: error.message }
  revalidatePath("/email/contacts")
  return { success: "Tags updated!" }
}
```

3. **Component**:
```typescript
// components/contact-tag-editor.tsx
"use client"

export function ContactTagEditor({ contactId, initialTags }: Props) {
  const [tags, setTags] = useState(initialTags)
  
  const handleSave = async () => {
    const result = await updateContactTags(contactId, tags)
    if (result.error) toast.error(result.error)
    else toast.success(result.success)
  }
  
  return (
    <div>
      <TagInput value={tags} onChange={setTags} />
      <Button onClick={handleSave}>Save Tags</Button>
    </div>
  )
}
```

4. **Add to Table**:
```typescript
// Update contacts-columns.tsx
export const columns: ColumnDef<Contact>[] = [
  // ... existing columns
  {
    accessorKey: "tags",
    header: "Tags",
    cell: ({ row }) => (
      <div className="flex gap-1">
        {row.original.tags?.map(tag => (
          <Badge key={tag}>{tag}</Badge>
        ))}
      </div>
    ),
  },
]
```

### Adding a New Module (e.g., "LinkedIn Marketing")

1. **Create folder structure**:
```bash
app/(dashboard)/linkedin/
  ├── audiences/
  │   └── page.tsx
  ├── templates/
  │   └── page.tsx
  ├── campaigns/
  │   └── page.tsx
  └── page.tsx
```

2. **Create database tables** (migration):
```sql
CREATE TABLE linkedin_audiences (...);
CREATE TABLE linkedin_contacts (...);
CREATE TABLE linkedin_templates (...);
CREATE TABLE linkedin_campaigns (...);
```

3. **Create Server Actions**:
```typescript
// app/linkedin-actions.ts
"use server"

export async function getLinkedInAudiences() { ... }
export async function createLinkedInContact() { ... }
// ... etc
```

4. **Add to feature flags**:
```typescript
// app/actions/featureFlags.ts
export function getFeatureFlags() {
  return {
    // ... existing
    linkedin: process.env.IS_LINKEDIN_ENABLED === 'true',
  }
}
```

5. **Add to sidebar**:
```typescript
// components/sidebar-nav.tsx
{flags.linkedin && (
  <NavItem href="/linkedin" icon={Linkedin}>
    LinkedIn
  </NavItem>
)}
```

### Debugging Tips

**1. Check Server Action Errors**:
```typescript
const result = await createContact(formData)
console.log("Server Action Result:", result)  // See error details
```

**2. Check Database Queries**:
```typescript
const { data, error } = await supabase.from("contacts").select("*")
console.log("Database Query:", { data, error })
```

**3. Check Environment Variables**:
```typescript
console.log("Supabase URL:", process.env.NEXT_PUBLIC_SUPABASE_URL)
// Should not be undefined
```

**4. Check Migration Status**:
```bash
supabase db diff  # Compare local vs remote schema
supabase db pull  # Pull remote schema to local
```

**5. Check Logs**:
- Development: Check terminal where `npm run dev` is running
- Production: Vercel dashboard → Your project → Logs

## 🧪 Testing Patterns

### Testing Server Actions
```typescript
// __tests__/actions/contacts.test.ts
import { createContact } from "@/app/actions"

describe("createContact", () => {
  it("creates contact successfully", async () => {
    const formData = new FormData()
    formData.append("email", "test@example.com")
    formData.append("name", "Test User")
    
    const result = await createContact(formData)
    
    expect(result.success).toBeDefined()
    expect(result.error).toBeUndefined()
  })
  
  it("returns error for invalid email", async () => {
    const formData = new FormData()
    formData.append("email", "invalid-email")
    
    const result = await createContact(formData)
    
    expect(result.error).toBeDefined()
  })
})
```

### Testing Components
```typescript
// __tests__/components/contact-form.test.tsx
import { render, screen, fireEvent } from "@testing-library/react"
import { ContactForm } from "@/components/contact-form"

describe("ContactForm", () => {
  it("renders form fields", () => {
    render(<ContactForm />)
    
    expect(screen.getByLabelText("Email")).toBeInTheDocument()
    expect(screen.getByLabelText("Name")).toBeInTheDocument()
  })
  
  it("calls onSubmit when form is submitted", async () => {
    const onSubmit = jest.fn()
    render(<ContactForm onSubmit={onSubmit} />)
    
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "test@example.com" }
    })
    
    fireEvent.click(screen.getByText("Submit"))
    
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalled()
    })
  })
})
```

## 📚 Code Style Guidelines

### File Naming
- Components: `kebab-case.tsx` (e.g., `contact-form.tsx`)
- Server Actions: `*-actions.ts` (e.g., `email-actions.ts`)
- Utilities: `kebab-case.ts` (e.g., `date-utils.ts`)
- Types: `types.ts` or inline with usage

### Component Structure
```typescript
"use client"  // If client component

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { createContact } from "@/app/actions"

// Types
interface ContactFormProps {
  audienceId: string
  onSuccess?: () => void
}

// Component
export function ContactForm({ audienceId, onSuccess }: ContactFormProps) {
  // State
  const [email, setEmail] = useState("")
  
  // Handlers
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const result = await createContact(...)
    if (result.success) onSuccess?.()
  }
  
  // Render
  return (
    <form onSubmit={handleSubmit}>
      {/* Form fields */}
    </form>
  )
}
```

### Server Action Structure
```typescript
"use server"

import { createClient } from "@supabase/supabase-js"
import { revalidatePath } from "next/cache"

// Helper (optional, can be in separate file)
const createSupabaseAdminClient = () => createClient(...)

// Type
export type Contact = {
  id: string
  email: string
  name: string
}

// Action
export async function getContacts(): Promise<Contact[]> {
  const supabase = createSupabaseAdminClient()
  
  const { data, error } = await supabase
    .from("contacts")
    .select("*")
    .order("created_at", { ascending: false })
  
  if (error) throw new Error(error.message)
  
  return data
}

export async function createContact(formData: FormData) {
  const supabase = createSupabaseAdminClient()
  
  // Extract data
  const email = formData.get("email") as string
  const name = formData.get("name") as string
  
  // Validate
  if (!email?.includes("@")) {
    return { error: "Invalid email address" }
  }
  
  // Execute
  const { error } = await supabase
    .from("contacts")
    .insert({ email, name })
  
  // Handle result
  if (error) return { error: error.message }
  
  // Revalidate cache
  revalidatePath("/email/contacts")
  
  return { success: "Contact created successfully!" }
}
```

## 🔐 Security Best Practices

### 1. Never Expose Service Role Key to Client
```typescript
// ❌ Wrong
"use client"
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY  // ❌ Exposed to browser!
)

// ✅ Correct
// Server Actions automatically run on server
"use server"
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY  // ✅ Safe on server
)
```

### 2. Validate All Inputs
```typescript
export async function createContact(formData: FormData) {
  const email = formData.get("email") as string
  
  // ✅ Validate before using
  if (!email?.trim()) {
    return { error: "Email is required" }
  }
  
  if (!email.includes("@")) {
    return { error: "Invalid email format" }
  }
  
  // ... proceed
}
```

### 3. Use Parameterized Queries (Automatic with Supabase)
```typescript
// ✅ Supabase automatically parameterizes
await supabase.from("contacts").select("*").eq("email", userInput)
// Internally: SELECT * FROM contacts WHERE email = $1

// ❌ Never build SQL strings manually
await supabase.rpc("raw_sql", { query: `SELECT * FROM contacts WHERE email = '${userInput}'` })
// Vulnerable to SQL injection!
```

### 4. Implement Row Level Security
```sql
-- In Supabase dashboard or migration
CREATE POLICY "Users can only see their company's data"
  ON contacts
  FOR SELECT
  USING (
    audience_id IN (
      SELECT id FROM audiences
      WHERE company_id = (
        SELECT company_id FROM users_profile WHERE id = auth.uid()
      )
    )
  );
```

## 🚀 Deployment Checklist

Before deploying to production:

- [ ] All environment variables set in Vercel
- [ ] Database migrations applied to production DB
- [ ] RLS policies enabled and tested
- [ ] Feature flags configured correctly
- [ ] Error tracking set up (Sentry, LogRocket)
- [ ] Domain configured and SSL working
- [ ] Email sending configured (Resend domain verified)
- [ ] WhatsApp API backend accessible
- [ ] Test login/logout flow
- [ ] Test creating/importing contacts
- [ ] Test sending a campaign
- [ ] Monitor error logs for 24 hours after deployment

## 📖 Additional Resources

- **Next.js Docs**: https://nextjs.org/docs
- **Supabase Docs**: https://supabase.com/docs
- **Radix UI**: https://www.radix-ui.com/docs
- **TanStack Table**: https://tanstack.com/table/v8
- **React Hook Form**: https://react-hook-form.com
- **Zod**: https://zod.dev

## 🆘 Getting Help

- Check `TECHNICAL_DOCUMENTATION.md` for detailed explanations
- Search existing issues in GitHub
- Ask in team Slack/Discord
- Check Supabase dashboard logs for database errors
- Check Vercel logs for deployment issues

---

**Happy coding! 🎉**
