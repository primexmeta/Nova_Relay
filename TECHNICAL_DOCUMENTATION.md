# Marketing AI Automation - Complete Technical Documentation

## 📋 Table of Contents
1. [Project Overview](#1-project-overview)
2. [Frontend Analysis](#2-frontend-analysis)
3. [Backend Analysis](#3-backend-analysis)
4. [Database Analysis](#4-database-analysis)
5. [Authentication & Security](#5-authentication--security)
6. [API Documentation](#6-api-documentation)
7. [Application Flow](#7-application-flow)
8. [Code Quality Review](#8-code-quality-review)
9. [Deployment & DevOps](#9-deployment--devops)
10. [Bugs & Improvements](#10-bugs--improvements)
11. [Beginner's Guide](#11-beginners-guide)

---

## 1. Project Overview

### What This Application Does
**Marketing AI Automation** is a comprehensive multi-channel marketing platform that enables businesses to manage and execute marketing campaigns across multiple channels including:
- **Email Marketing** (Primary feature)
- **WhatsApp Marketing**
- **SMS Marketing**
- **Instagram Marketing**

### Main Purpose
The platform serves as a centralized hub for:
- Managing contact databases across multiple marketing channels
- Creating reusable message templates with rich media
- Scheduling and executing automated marketing campaigns
- Tracking campaign performance and analytics
- Automating customer communication workflows
- Managing unsubscribe requests and compliance

### Target Users
- **Marketing Teams**: For executing multi-channel campaigns
- **Sales Teams**: For lead management and follow-ups
- **Business Owners**: For customer engagement and retention
- **Marketing Agencies**: Managing campaigns for multiple clients

### Core Modules/Features

#### 1. **Email Marketing Module**
- Contact management with CSV/Excel import
- Email template builder with TinyMCE rich editor
- Campaign composer with staggered sending
- Inbox management for receiving emails
- Email preview (Gmail-style)
- Analytics events tracking
- Unsubscribe management

#### 2. **WhatsApp Marketing Module**
- Contact and audience management
- Template creation with media support
- Campaign scheduling
- Inbox for WhatsApp messages
- Group management
- QR code authentication
- WhatsApp Web integration via external API

#### 3. **SMS Marketing Module**
- SMS audience management
- SMS contact database
- Template management
- Campaign execution
- Rate limiting and throttling settings

#### 4. **Instagram Marketing Module**
- Instagram audience management
- Template creation
- Campaign management
- Direct message automation

#### 5. **System Management**
- Company settings and branding
- Multi-user support with role-based access
- Staff management
- Feature flags for module enablement
- System-wide settings configuration

#### 6. **Lead Extractor**
- Extract leads from various sources
- Automated lead categorization
- Platform-specific audience tables (whatsapp_audience, email_audience)

#### 7. **Automation & AI**
- AI-powered auto-reply capabilities
- Conditional workflow manager
- Scheduled campaign execution
- Automated contact status updates

---

## 2. Frontend Analysis

### Technologies & Frameworks Used

#### Core Framework
- **Next.js 16.1.4** (App Router)
- **React 19.2.3**
- **TypeScript 5**

#### UI & Styling
- **Tailwind CSS 4.1.18** with PostCSS
- **Radix UI Components** (Headless accessible components)
  - Dialog, Dropdown Menu, Select, Tabs, Toggle, Accordion, Avatar, Checkbox, Label, Slot
- **shadcn/ui** (Component library built on Radix)
- **Lucide React 0.562.0** (Icon library)
- **next-themes 0.4.6** (Dark/Light theme support)
- **class-variance-authority** + **clsx** + **tailwind-merge** (Utility class management)

#### Data Management
- **TanStack Table 8.21.3** (Advanced table with sorting, filtering, pagination)
- **React Hook Form 7.75.0** + **Zod 4.3.5** + **@hookform/resolvers 5.2.2** (Form validation)
- **use-debounce 10.1.0** (Input debouncing for search)

#### Additional Libraries
- **@tinymce/tinymce-react 6.3.0** (Rich text editor for email templates)
- **react-qr-code 2.0.18** (QR code generation for WhatsApp auth)
- **exceljs 4.4.0** (Excel file import/export)
- **sonner 2.0.7** (Toast notifications)
- **@vercel/blob 2.3.3** (File upload to Vercel Blob Storage)

#### Backend & Database
- **@supabase/supabase-js 2.105.4** (Database client)
- **@supabase/ssr 0.10.3** (Server-side rendering support)
- **Resend 6.8.0** (Email sending service)

### Folder Structure Explanation

```
marketing_ai_automation/
├── app/                          # Next.js App Router directory
│   ├── (dashboard)/              # Route group for authenticated pages
│   │   ├── email/               # Email marketing module
│   │   ├── whatsapp/            # WhatsApp marketing module
│   │   ├── sms/                 # SMS marketing module
│   │   ├── instagram/           # Instagram marketing module
│   │   ├── leads-extractor/     # Lead extraction tool
│   │   ├── logs/                # System logs viewer
│   │   ├── profile/             # User profile management
│   │   ├── staff/               # Staff management
│   │   ├── system-settings/     # System configuration
│   │   ├── whatsapp-api/        # WhatsApp API settings
│   │   ├── layout.tsx           # Dashboard layout wrapper
│   │   └── page.tsx             # Dashboard home (redirects to first enabled module)
│   │
│   ├── login/                   # Authentication page
│   ├── setup-company/           # Initial company setup
│   ├── unsubscribe/             # Public unsubscribe page
│   │
│   ├── api/                     # API routes
│   │   └── system-settings/     # System settings API
│   │
│   ├── actions/                 # Shared server action utilities
│   │   └── featureFlags.ts      # Feature flag management
│   │
│   ├── actions.ts               # Email-related server actions
│   ├── automation-actions.ts    # Automation workflow actions
│   ├── logs-actions.ts          # Log management actions
│   ├── sms-actions.ts           # SMS module actions
│   ├── whatsapp-actions.ts      # WhatsApp module actions
│   ├── whatsapp-auth-actions.ts # WhatsApp authentication
│   ├── whatsapp-group-selection-actions.ts
│   ├── whatsapp-log-actions.ts  # WhatsApp logging
│   │
│   ├── globals.css              # Global styles
│   ├── layout.tsx               # Root layout (theme, fonts, metadata)
│   └── not-found.tsx            # 404 page
│
├── components/                   # React components
│   ├── ui/                      # Reusable UI components (shadcn/ui)
│   │   ├── button.tsx
│   │   ├── input.tsx
│   │   ├── dialog.tsx
│   │   ├── table.tsx
│   │   └── ... (20+ UI primitives)
│   │
│   ├── dashboard-shell.tsx      # Main dashboard layout
│   ├── sidebar-nav.tsx          # Navigation sidebar
│   ├── top-navbar.tsx           # Top navigation bar
│   ├── mobile-sidebar.tsx       # Mobile responsive sidebar
│   ├── sidebar-provider.tsx     # Sidebar state management
│   ├── theme-provider.tsx       # Theme context provider
│   │
│   ├── contacts-table.tsx       # Email contacts table
│   ├── contact-importer.tsx     # CSV/Excel import component
│   ├── email-compose.tsx        # Email composition UI
│   ├── email-preview.tsx        # Email template preview
│   ├── campaign-composer.tsx    # Email campaign creation
│   ├── inbox-view.tsx           # Email inbox UI
│   │
│   ├── whatsapp-*.tsx           # WhatsApp-specific components (20+ files)
│   ├── sms-*.tsx                # SMS-specific components (10+ files)
│   ├── instagram-*.tsx          # Instagram-specific components
│   │
│   ├── template-form.tsx        # Template editor
│   ├── template-actions.tsx     # Template CRUD operations
│   ├── audiences-client.tsx     # Audience management
│   ├── log-table.tsx            # Log display table
│   └── ... (70+ total components)
│
├── lib/                         # Utility libraries
│   ├── auth.actions.ts          # Authentication utilities
│   ├── contacts/                # Contact management utilities
│   ├── email/                   # Email utilities
│   ├── instagram/               # Instagram utilities
│   ├── leads/                   # Lead extraction utilities
│   ├── media/                   # Media upload utilities
│   ├── whatsapp-auth.ts         # WhatsApp authentication
│   └── utils.ts                 # General utilities
│
├── utils/                       # Core utilities
│   └── supabase/                # Supabase client configurations
│       ├── client.ts            # Browser client
│       ├── server.ts            # Server client
│       └── middleware.ts        # Auth middleware
│
├── supabase/                    # Database migrations
│   ├── config.toml              # Supabase configuration
│   └── migrations/              # SQL migration files
│       └── *.sql                # Database schema definitions
│
├── public/                      # Static assets
├── scripts/                     # Build and deployment scripts
│
├── components.json              # shadcn/ui configuration
├── next.config.ts               # Next.js configuration
├── tailwind.config.js           # Tailwind CSS configuration
├── tsconfig.json                # TypeScript configuration
├── eslint.config.mjs            # ESLint configuration
├── postcss.config.mjs           # PostCSS configuration
├── vercel.json                  # Vercel deployment config
├── .env                         # Environment variables
└── package.json                 # Dependencies
```

### Routing/Navigation Flow

#### Authentication Flow
1. **Public Routes**: `/login`, `/unsubscribe/[email]`
2. **Protected Routes**: All routes under `/(dashboard)/`
3. **Middleware**: `utils/supabase/middleware.ts` handles session validation

#### Dashboard Navigation
- **Dynamic Routing**: Based on enabled feature flags
- **Route Groups**: `(dashboard)` creates layout without affecting URL structure
- **Default Route**: Root `/` redirects to first enabled module:
  - Priority: Email → WhatsApp → Instagram → SMS
  - Configured via environment variables

#### Module Routes
```
/email/
  ├── contacts          # Contact list
  ├── audiences         # Audience management
  ├── templates         # Template CRUD
  ├── campaigns         # Campaign management
  ├── inboxx            # Inbox (note: double 'x')
  └── settings          # Email settings

/whatsapp/
  ├── /                 # Default: contacts or audiences
  ├── audiences         # Audience management
  ├── templates         # Template management
  ├── campaigns         # Campaign creation
  ├── inbox             # Message inbox
  ├── groups            # Group management
  └── settings          # WhatsApp settings

/sms/
  ├── audiences
  ├── templates
  ├── campaigns
  └── settings

/instagram/
  ├── audiences
  ├── templates
  └── campaigns

/leads-extractor        # Lead extraction tool
/logs                   # System logs
/profile               # User profile
/staff                 # Staff management (admin only)
/system-settings       # System configuration (admin only)
/whatsapp-api         # WhatsApp API configuration
```

### Components and Reusable UI

#### UI Component Library (shadcn/ui)
All components in `components/ui/` are:
- **Accessible**: Built on Radix UI primitives
- **Customizable**: Using Tailwind CSS
- **Type-safe**: Full TypeScript support

Key Components:
- **Forms**: `input`, `label`, `textarea`, `select`, `checkbox`, `form`
- **Overlays**: `dialog`, `dropdown-menu`, `alert-dialog`
- **Data Display**: `table`, `badge`, `avatar`, `card`
- **Navigation**: `tabs`, `accordion`
- **Feedback**: `sonner` (toast notifications)

#### Custom Business Components

**Data Tables**:
- `contacts-table.tsx` - TanStack Table with:
  - Server-side pagination
  - Column sorting
  - Search filtering
  - Bulk actions
  - Export to Excel
- `sms-contacts-table.tsx`
- `whatsapp-contacts-table.tsx`

**Import/Export**:
- `contact-importer.tsx` - Handles CSV/Excel uploads with:
  - File validation
  - Field mapping
  - Duplicate detection
  - Batch processing

**Template Management**:
- `template-form.tsx` - TinyMCE integration
- `email-preview.tsx` - Gmail-style preview
- `whatsapp-campaign-composer.tsx` - Media upload support

**Campaign Management**:
- `campaign-composer.tsx` - Multi-step wizard:
  1. Select audience
  2. Choose template
  3. Configure timing
  4. Preview and send
- `campaign-status.tsx` - Real-time status display

### State Management

#### Server State
- **Next.js Server Components**: Default for data fetching
- **Server Actions**: For mutations (`"use server"`)
- **Revalidation**: Using `revalidatePath()` after mutations

#### Client State
- **React Hooks**: `useState`, `useEffect`, `useTransition`
- **Context Providers**:
  - `ThemeProvider` - Theme switching
  - `SidebarProvider` - Sidebar state
- **URL State**: Search params for filtering, pagination

#### Form State
- **React Hook Form**: Controlled form state
- **Zod Schemas**: Runtime validation
- **Optimistic Updates**: Using `useTransition()` for loading states

### Forms and Validations

#### Form Libraries
- **React Hook Form**: Form state management
- **Zod**: Schema validation
- **@hookform/resolvers**: Integration bridge

#### Common Patterns
```typescript
// Example: Contact creation form
const schema = z.object({
  email: z.string().email("Invalid email"),
  name: z.string().optional(),
  phone_number: z.string().optional(),
})

const form = useForm({
  resolver: zodResolver(schema),
  defaultValues: { ... }
})

const onSubmit = async (data) => {
  startTransition(async () => {
    const result = await serverAction(formData)
    if (result.error) toast.error(result.error)
    else toast.success(result.success)
  })
}
```

#### Validation Types
- **Email validation**: Regex + Zod email()
- **Phone number validation**: Custom patterns per region
- **File validation**: File type, size limits
- **Template validation**: Required subject, body

### Responsive Design Handling

#### Breakpoint Strategy
- **Mobile First**: Default styles for mobile
- **Tailwind Breakpoints**:
  - `sm:` - 640px (Small tablets)
  - `md:` - 768px (Tablets)
  - `lg:` - 1024px (Laptops)
  - `xl:` - 1280px (Desktops)

#### Layout Adaptations

**Sidebar**:
```tsx
// Desktop: Fixed sidebar (width: 14rem / 4rem compact)
// Mobile: Hidden by default, accessible via mobile-sidebar
<aside className="fixed left-0 top-0 z-40 h-screen hidden lg:block">
  <SidebarNav compact={isCompact} />
</aside>
```

**Tables**:
- Desktop: Full table view with all columns
- Tablet: Reduced columns
- Mobile: Card-based layout (stacked)

**Forms**:
- Adaptive grid layouts: `grid-cols-1 md:grid-cols-2`
- Touch-friendly inputs on mobile
- Larger tap targets

**Inbox View**:
- **Compact Mode**: Special inbox layout for maximum space
- Toggle: `isInboxxRoute && !forceExpanded`
- Sidebar collapses to 4rem (icon-only)

---

## 3. Backend Analysis

### Backend Framework and Architecture

#### Framework
- **Next.js Server Components & Server Actions**
- **Serverless Architecture** (Vercel/Edge Runtime)
- **Supabase** as Backend-as-a-Service (BaaS)

#### Architecture Pattern
- **JAMstack Architecture**:
  - **J**avaScript (React/Next.js)
  - **A**PIs (Server Actions + Supabase RPC)
  - **M**arkup (Server-rendered components)

- **Backend Responsibilities**:
  - Supabase handles database, auth, storage
  - Next.js handles business logic via Server Actions
  - External WhatsApp API backend (https://wabackend.primexmeta.com)

### API Structure

#### Server Actions (RPC-style)
Located in `app/*-actions.ts` files:

**actions.ts** - Email operations:
- `getAudiences()` → `GET /audiences`
- `createAudience(formData)` → `POST /audiences`
- `getTemplates()` → `GET /templates`
- `createTemplate(formData)` → `POST /templates`
- `importContacts(contacts, audienceId)` → `POST /contacts/import`
- `createCampaign(formData)` → `POST /campaigns`

**whatsapp-actions.ts** - WhatsApp operations:
- `getWhatsAppAudiences()` → `GET /whatsapp/audiences`
- `createWhatsAppContact(formData)` → `POST /whatsapp/contacts`
- `uploadWhatsAppMedia(formData)` → `POST /whatsapp/media`

**sms-actions.ts** - SMS operations:
- `getSmsAudiences()` → `GET /sms/audiences`
- `createSmsCampaign(formData)` → `POST /sms/campaigns`

#### Supabase Admin Client
```typescript
const createSupabaseAdminClient = (): SupabaseClient =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY! // Bypasses RLS
  );
```

### Controllers, Services, Middleware Explanation

#### Server Actions (Controllers)
Server Actions act as API controllers:
```typescript
// app/actions.ts
export async function createAudience(formData: FormData) {
  const supabase = createSupabaseAdminClient()
  const name = formData.get("name") as string
  const description = formData.get("description") as string
  
  // Validation
  if (!name) return { error: "Audience name is required." }
  
  // Database operation
  const { error } = await supabase
    .from("audiences")
    .insert({ name, description })
  
  if (error) return { error: error.message }
  
  // Cache invalidation
  revalidatePath("/audience")
  
  return { success: "Audience created successfully!" }
}
```

#### Business Logic Layer
Embedded within Server Actions:
- Input validation
- Data transformation
- Business rules enforcement
- Error handling

#### Middleware
**Authentication Middleware** (`utils/supabase/middleware.ts`):
```typescript
// Intercepts requests to refresh Supabase session
// Redirects unauthenticated users to /login
// Runs on all routes except public paths
```

### Authentication and Authorization Flow

#### Authentication
**Login Flow**:
1. User submits email/password → `app/login/page.tsx`
2. Server Action calls Supabase Auth → `signInWithPassword()`
3. Supabase returns JWT + sets cookies
4. Middleware validates session on subsequent requests
5. Redirect to dashboard

**Session Management**:
- **Storage**: HTTP-only cookies (secure)
- **Refresh**: Automatic via middleware
- **Expiry**: Configurable in Supabase (default 1 hour access, 7 days refresh)

#### Authorization
**Role-Based Access Control (RBAC)**:
```typescript
// lib/auth.actions.ts
export const getUser = async () => {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  // Fetch user profile with role
  const { data: profile } = await supabase
    .from("users_profile")
    .select("full_name, company_id, role")
    .eq("id", user.id)
    .single()
  
  return { ...user, role: profile?.role } // admin | manager | staff
}
```

**Database-Level Security**:
- Row Level Security (RLS) policies on all tables
- Most policies: `using (true)` - Allow all authenticated users
- Public access only on unsubscribe endpoints

### Error Handling

#### Server Action Pattern
```typescript
export async function someAction() {
  try {
    const supabase = createSupabaseAdminClient()
    const { data, error } = await supabase.from("table").select()
    
    if (error) throw new Error(error.message)
    return data
  } catch (error) {
    console.error("Error in someAction:", error)
    return { error: error.message }
  }
}
```

#### Client-Side Error Display
```typescript
// Component usage
const result = await someAction()
if (result.error) {
  toast.error(result.error)
} else {
  toast.success("Success!")
}
```

#### Error Types
- **Validation Errors**: Returned as `{ error: string }`
- **Database Errors**: Caught and wrapped
- **Network Errors**: Handled by Supabase client
- **Unhandled Errors**: Next.js error boundaries

### Business Logic Explanation

#### Contact Import Logic
```typescript
// app/actions.ts → importContacts()
1. Parse CSV/Excel file
2. Deduplicate by email (keep last occurrence)
3. Transform data structure
4. Check existing contacts in database
5. Insert new contacts
6. Update existing contacts
7. Return counts: { new, updated, duplicates, skipped }
```

#### Campaign Sending Logic
```typescript
1. Validate campaign requirements (audience, template)
2. Fetch all contacts in audience
3. Filter by subscription status (subscribed only)
4. Create email_sending_log entries with "pending" status
5. Calculate staggered send times:
   - Random delay between delay_min_minutes and delay_max_minutes
   - Distribute evenly over time
6. External worker picks up pending logs and sends emails
7. Update status: pending → sent | failed
```

#### Template Personalization
```typescript
// Replace {{field}} placeholders with contact data
function personalizeTemplate(template: string, contact: Contact) {
  let personalized = template
  personalized = personalized.replace(/{{email}}/g, contact.email)
  personalized = personalized.replace(/{{name}}/g, contact.name || "")
  personalized = personalized.replace(/{{company_name}}/g, contact.company_name || "")
  
  // Custom fields from JSONB
  Object.entries(contact.custom_fields || {}).forEach(([key, value]) => {
    personalized = personalized.replace(
      new RegExp(`{{${key}}}`, 'g'),
      value as string
    )
  })
  
  return personalized
}
```

#### WhatsApp Authentication Flow
```typescript
// app/whatsapp-auth-actions.ts
1. Request QR code from external API (wabackend.primexmeta.com)
2. Display QR code to user
3. User scans with WhatsApp mobile app
4. Poll API for authentication status
5. Save session credentials in whatsapp_api_settings
6. Mark as authenticated
```

#### Rate Limiting (SMS Module)
```typescript
// sms_settings table
{
  message_count: 100,        // Send 100 messages
  time_frame_minutes: 60,    // Per 60 minutes
  break_min_minutes: 5,      // Then pause for 5-10 minutes
  break_max_minutes: 10
}

// Campaign execution respects these limits
```

---

## 4. Database Analysis

### Database Type Used
**PostgreSQL 16** (via Supabase)

Extensions:
- `pg_cron` - Scheduled jobs
- `pg_net` - HTTP requests from database

### All Tables/Collections Explanation

#### Core Email Marketing Tables

**1. audiences**
```sql
- id (uuid, PK)
- name (text, NOT NULL)
- description (text, nullable)
- created_at (timestamp with time zone)

Purpose: Grouping contacts into segments for targeted campaigns
Relationships: Has many contacts, campaigns
```

**2. contacts**
```sql
- id (uuid, PK)
- email (text, NOT NULL, UNIQUE) -- Originally had unique constraint
- phone_number (text, nullable)
- company_name (text, nullable)
- company_url (text, nullable)
- status (text, default 'new')
- subscription_status (text, default 'subscribed')
- custom_fields (jsonb) -- Flexible key-value storage
- audience_id (uuid, FK → audiences)
- created_at (timestamp with time zone)

Purpose: Master contact list for email marketing
Indexes: email, audience_id
Note: UNIQUE constraint on email was later removed (allows duplicates across audiences)
```

**3. templates**
```sql
- id (uuid, PK)
- name (text, NOT NULL)
- subject (text, NOT NULL)
- body (text) -- HTML content
- created_at (timestamp with time zone)

Purpose: Reusable email templates with HTML content
Personalization: Supports {{field}} placeholders
```

**4. campaigns**
```sql
- id (uuid, PK)
- subject (text, NOT NULL)
- status (text, default 'draft') -- draft | scheduled | sending | sent | paused
- sent_at (timestamp with time zone)
- delay_min_minutes (integer, default 1)
- delay_max_minutes (integer, default 5)
- audience_id (uuid, FK → audiences)
- template_id (uuid, FK → templates, ON DELETE SET NULL)
- created_at (timestamp with time zone)

Purpose: Email campaign configuration
Staggered Sending: Random delay between min and max minutes per contact
```

**5. email_sending_log**
```sql
- id (uuid, PK)
- campaign_id (uuid, FK → campaigns, ON DELETE CASCADE)
- contact_id (uuid, FK → contacts, ON DELETE CASCADE)
- status (text, default 'pending') -- pending | sent | failed
- sent_at (timestamp with time zone)
- error_message (text)
- created_at (timestamp with time zone)

Purpose: Track individual email sends
RLS: Disabled (requires service_role access)
Index: (status, campaign_id) for efficient worker queries
```

**6. analytics_events**
```sql
- id (bigint, PK, auto-increment)
- campaign_id (uuid, FK → campaigns, ON DELETE CASCADE)
- type (text, NOT NULL) -- 'open', 'click', 'bounce', 'complaint'
- contact_email (text, NOT NULL)
- created_at (timestamp with time zone)

Purpose: Track email engagement events (from webhook)
Note: Added in later migration (20260328131814_latest.sql)
```

#### WhatsApp Module Tables

**7. whatsapp_audiences** (Deprecated in latest migration)
```sql
- id (uuid, PK)
- name (text, NOT NULL)
- description (text)
- is_group (boolean)
- created_at (timestamp with time zone)

Purpose: WhatsApp-specific audience grouping
Status: Removed in 20260328131814_latest.sql migration
```

**8. whatsapp_audience** (New structure)
```sql
- id (uuid, PK)
- audience_id (uuid, FK → audiences, ON DELETE CASCADE)
- phone_number (text, NOT NULL)
- name (text)
- ai_auto_reply (boolean, default false)
- custom_fields (jsonb)
- created_at (timestamp with time zone)
- updated_at (timestamp with time zone)

Purpose: Platform-specific WhatsApp lead storage
UNIQUE: (phone_number, audience_id)
Added: 20260426000000_add_platform_audience_tables.sql
```

**9. whatsapp_contacts** (Legacy, possibly deprecated)
```sql
Similar structure to whatsapp_audience
```

**10. whatsapp_templates**
```sql
- id (uuid, PK)
- name (text, NOT NULL)
- description (text)
- message_body (text) -- Plain text message
- status (text) -- active | archived
- media_url (text) -- Image/video/document URL
- created_at (timestamp with time zone)
- updated_at (timestamp with time zone)

Purpose: Reusable WhatsApp message templates
Media: Supports attachments via media_url
```

**11. whatsapp_campaigns**
```sql
- id (uuid, PK)
- name (text, NOT NULL)
- status (text, default 'draft')
- sent_at (timestamp with time zone)
- delay_min_minutes (integer)
- delay_max_minutes (integer)
- audience_id (uuid, FK)
- template_id (uuid, FK)
- created_at (timestamp with time zone)

Purpose: WhatsApp campaign configuration
```

**12. whatsapp_sending_log**
```sql
- id (uuid, PK)
- campaign_id (uuid, FK → whatsapp_campaigns)
- contact_id (uuid, FK → whatsapp_contacts)
- status (text, default 'pending')
- sent_at (timestamp with time zone)
- error_message (text)
- created_at (timestamp with time zone)

Purpose: Track WhatsApp message delivery
```

**13. whatsapp_inbox_messages**
```sql
- id (uuid, PK)
- from_number (text) -- Sender phone
- to_number (text) -- Recipient phone
- message_body (text)
- message_type (text) -- text | image | video | document | location
- media_url (text)
- timestamp (timestamp with time zone)
- is_read (boolean, default false)
- execution_time (timestamp with time zone) -- For automated replies
- created_at (timestamp with time zone)

Purpose: Store incoming/outgoing WhatsApp messages
Features: Supports automated replies with scheduled execution
```

**14. whatsapp_groups**
```sql
- id (uuid, PK)
- group_id (text, NOT NULL) -- WhatsApp group identifier
- name (text)
- audience_id (uuid, FK)
- created_at (timestamp with time zone)

Purpose: Map WhatsApp groups to audiences
Use Case: Import contacts from WhatsApp groups
```

**15. whatsapp_api_settings**
```sql
- id (uuid, PK)
- phone_number (text)
- qr_code (text) -- Base64 encoded QR
- is_authenticated (boolean, default false)
- session_data (jsonb) -- WhatsApp session credentials
- created_at (timestamp with time zone)
- updated_at (timestamp with time zone)

Purpose: Store WhatsApp API connection settings
Security: Single row enforced by trigger (enforce_single_whatsapp_settings)
```

**16. whatsapp_settings**
```sql
- id (uuid, PK)
- message_count (integer) -- Messages per time frame
- time_frame_minutes (integer) -- Time window for rate limiting
- break_min_minutes (integer) -- Min pause duration
- break_max_minutes (integer) -- Max pause duration
- created_at (timestamp with time zone)
- updated_at (timestamp with time zone)

Purpose: Rate limiting configuration for WhatsApp campaigns
Pattern: Send N messages, then pause for X-Y minutes
```

#### SMS Module Tables

**17. sms_audiences**
```sql
- id (uuid, PK)
- name (text, NOT NULL)
- description (text)
- created_at (timestamp with time zone)

Purpose: SMS audience segmentation
```

**18. sms_contacts**
```sql
- id (uuid, PK)
- phone_number (text, NOT NULL)
- name (text)
- company_name (text)
- status (text)
- subscription_status (text, default 'subscribed')
- custom_fields (jsonb)
- audience_id (uuid, FK → sms_audiences)
- source (text)
- created_at (timestamp with time zone)

Purpose: SMS contact database
```

**19. sms_templates**
```sql
- id (uuid, PK)
- name (text, NOT NULL)
- description (text)
- message_body (text)
- status (text) -- active | archived
- created_at (timestamp with time zone)
- updated_at (timestamp with time zone)

Purpose: SMS message templates
Constraints: Usually limited to 160 characters (SMS standard)
```

**20. sms_campaigns**
```sql
- id (uuid, PK)
- name (text, NOT NULL)
- status (text, default 'draft')
- sent_at (timestamp with time zone)
- delay_min_minutes (integer)
- delay_max_minutes (integer)
- audience_id (uuid, FK)
- template_id (uuid, FK)
- created_at (timestamp with time zone)

Purpose: SMS campaign management
```

**21. sms_sending_log**
```sql
- id (uuid, PK)
- campaign_id (uuid, FK)
- contact_id (uuid, FK)
- status (text, default 'pending')
- sent_at (timestamp with time zone)
- error_message (text)
- created_at (timestamp with time zone)

Purpose: SMS delivery tracking
```

**22. sms_settings**
```sql
- id (uuid, PK)
- message_count (integer)
- time_frame_minutes (integer)
- break_min_minutes (integer)
- break_max_minutes (integer)
- created_at (timestamp with time zone)
- updated_at (timestamp with time zone)

Purpose: SMS rate limiting (similar to WhatsApp)
```

#### Instagram Module Tables

**23. instagram_audiences**
```sql
Similar structure to sms_audiences
Purpose: Instagram DM audience management
```

**24. instagram_contacts**
```sql
- instagram_handle (text) -- Main identifier
- Other fields similar to other contact tables
Purpose: Instagram contact database
```

**25. instagram_templates**
```sql
Similar to other template tables
Purpose: Instagram DM templates
```

**26. instagram_campaigns**
```sql
Similar to other campaign tables
Purpose: Instagram DM campaigns
```

#### System Configuration Tables

**27. company_settings** (Referenced but not in migrations)
```sql
- id (uuid, PK)
- name (text) -- Company name
- logo_url (text) -- Company logo
- favicon_url (text)
- tagline (text)
- created_at (timestamp with time zone)

Purpose: Multi-tenant company branding
Referenced in: lib/auth.actions.ts
Status: Not found in migration files (may be in separate migration or created manually)
```

**28. users_profile** (Referenced but not in migrations)
```sql
- id (uuid, PK, FK → auth.users)
- full_name (text)
- company_id (uuid, FK → company_settings)
- role (text) -- admin | manager | staff
- created_at (timestamp with time zone)

Purpose: Extended user profile with company association
Referenced in: lib/auth.actions.ts
Status: Not found in migration files
```

**29. inbox_emails** (Deprecated)
```sql
- id (uuid, PK)
- resend_email_id (text, UNIQUE)
- from_email (text)
- from_name (text)
- to_email (text)
- subject (text)
- text_content (text)
- html_content (text)
- attachments (jsonb)
- received_at (timestamp with time zone)
- read_at (timestamp with time zone)
- created_at (timestamp with time zone)

Purpose: Store incoming emails (via Resend webhook)
Status: Removed in 20260328131814_latest.sql
Indexes: from_email, to_email, resend_email_id, received_at
```

**30. settings** (Deprecated)
```sql
- id (uuid, PK)
- key (text, UNIQUE)
- value (text)
- email_display_name (text)
- email_user (text)
- email_domain (text)
- created_at (timestamp with time zone)
- updated_at (timestamp with time zone)

Purpose: Key-value configuration storage
Status: Removed in 20260328131814_latest.sql
```

**31. system_settings** (Deprecated)
```sql
- id (uuid, PK)
- Various system-wide settings
- created_at (timestamp with time zone)
- updated_at (timestamp with time zone)

Purpose: System-wide configuration
Status: Removed in 20260328131814_latest.sql
Enforcement: Single row trigger (ensure_single_system_settings)
```

#### Platform-Specific Lead Tables

**32. email_audience**
```sql
- id (uuid, PK)
- audience_id (uuid, FK → audiences)
- email (text, NOT NULL)
- name (text)
- ai_auto_reply (boolean, default false)
- custom_fields (jsonb)
- created_at (timestamp with time zone)
- updated_at (timestamp with time zone)

Purpose: Email-specific lead storage from lead extractor
UNIQUE: (email, audience_id)
Added: 20260426000000_add_platform_audience_tables.sql
```

### Relationships Between Entities

```
audiences (1) ─────┬──────> (N) contacts
                   ├──────> (N) campaigns
                   ├──────> (N) whatsapp_audience
                   ├──────> (N) email_audience
                   ├──────> (N) sms_contacts
                   ├──────> (N) instagram_contacts
                   └──────> (N) whatsapp_groups

templates (1) ─────┬──────> (N) campaigns (nullable FK)
                   └──────> (N) whatsapp_campaigns

campaigns (1) ─────┬──────> (N) email_sending_log
                   └──────> (N) analytics_events

contacts (1) ──────────────> (N) email_sending_log

whatsapp_campaigns (1) ────> (N) whatsapp_sending_log
whatsapp_contacts (1) ─────> (N) whatsapp_sending_log

company_settings (1) ──────> (N) users_profile

auth.users (1) ────────────> (1) users_profile
```

### Important Fields and Their Usage

#### JSONB Fields (Flexible Data)

**custom_fields (contacts, whatsapp_contacts, etc.)**
```json
{
  "industry": "Technology",
  "company_size": "50-100",
  "lead_score": 85,
  "notes": "High-value prospect"
}
```
Usage: Store arbitrary contact metadata for personalization

**session_data (whatsapp_api_settings)**
```json
{
  "credentials": "encrypted_session_token",
  "expiry": "2026-05-12T10:00:00Z"
}
```
Usage: Persist WhatsApp Web session

#### Subscription Management

**subscription_status**
- `subscribed` - Active, can receive messages
- `unsubscribed` - Opted out, filtered from campaigns
- `bounced` - Email bounced (future)
- `complained` - Marked as spam (future)

#### Campaign Status Lifecycle

**Email Campaigns**:
```
draft → scheduled → sending → sent
                            ↘ paused (if manually stopped)
```

**Sending Log Status**:
```
pending → sent
       ↘ failed (with error_message)
```

#### Rate Limiting Fields

**message_count, time_frame_minutes, break_min_minutes, break_max_minutes**
Example:
```
Send 50 messages per 30 minutes, then pause for 3-5 minutes
{
  message_count: 50,
  time_frame_minutes: 30,
  break_min_minutes: 3,
  break_max_minutes: 5
}
```

### ORM/ODM Used

**Supabase JavaScript Client** (Not a traditional ORM)
- Type-safe query builder
- Auto-generated TypeScript types from database schema
- RLS (Row Level Security) integration

Example usage:
```typescript
const { data, error } = await supabase
  .from('contacts')
  .select('*')
  .eq('audience_id', audienceId)
  .order('created_at', { ascending: false })
  .limit(100)
```

**Type Generation**:
```bash
# Generate TypeScript types from Supabase schema
npx supabase gen types typescript --project-id <project-id> > types/supabase.ts
```

---

## 5. Authentication & Security

### Login/Signup Flow

#### Login Flow
```
1. User enters email/password → app/login/page.tsx
2. Form submits to Server Action → app/login/actions.ts
3. Call Supabase Auth:
   const { error } = await supabase.auth.signInWithPassword({
     email,
     password,
   })
4. On success:
   - Supabase sets HTTP-only cookie with JWT
   - Redirect to dashboard
5. On error:
   - Display error message (toast notification)
```

#### Signup Flow
```
Setup flow: app/setup-company/
1. Create company_settings record
2. Create Supabase auth user (admin)
3. Create users_profile record with role="admin"
4. Link profile to company
5. Auto-login and redirect to dashboard
```

**First Login**:
- Environment variable: `REQUIRE_FORGOT_PASSWORD_ON_FIRST_LOGIN=false`
- When enabled, forces password change on first login

### JWT/Session Handling

#### Token Storage
- **Access Token**: Stored in HTTP-only cookie (secure, not accessible via JavaScript)
- **Refresh Token**: Also in HTTP-only cookie
- **Cookie Name**: `sb-<project-id>-auth-token`

#### Session Refresh
```typescript
// utils/supabase/middleware.ts
export async function middleware(request: NextRequest) {
  const supabase = createServerClient(...)
  
  // Automatically refreshes session if expired
  await supabase.auth.getSession()
  
  // Redirect to login if no valid session
  if (!session && !isPublicRoute) {
    return NextResponse.redirect(new URL('/login', request.url))
  }
}
```

#### Token Expiry
- **Access Token**: 1 hour (Supabase default)
- **Refresh Token**: 7 days (configurable)
- **Auto-refresh**: Middleware handles refresh on each request

### Role-Based Access

#### User Roles
```typescript
type UserRole = 'admin' | 'manager' | 'staff'
```

**Role Permissions** (Inferred from code):
- **admin**: Full access, can manage system settings, staff
- **manager**: Campaign management, contact management
- **staff**: View-only or limited editing

#### Authorization Check
```typescript
// lib/auth.actions.ts
export const getUser = async () => {
  const { data: profile } = await supabase
    .from("users_profile")
    .select("full_name, company_id, role")
    .eq("id", user.id)
    .single()
  
  return { ...user, role: profile?.role }
}

// Usage in components
const user = await getUser()
if (user.role !== 'admin') {
  redirect('/unauthorized')
}
```

#### Multi-Tenancy
- **company_id** field in users_profile
- All data should be filtered by company_id (though not enforced in current RLS policies)

### Security Vulnerabilities

#### ⚠️ CRITICAL ISSUES

**1. Overly Permissive RLS Policies**
```sql
-- Current policy on most tables:
create policy "Allow all for authenticated users"
  on "public"."audiences"
  using (true);  -- ⚠️ Allows any authenticated user to access ALL data
```

**Issue**: No company isolation. User from Company A can access Company B's data.

**Fix**:
```sql
-- Should be:
create policy "Users can only access their company data"
  on "public"."audiences"
  using (
    company_id IN (
      SELECT company_id FROM users_profile WHERE id = auth.uid()
    )
  );
```

**2. Service Role Key Exposure**
```typescript
// All Server Actions use service_role key
const createSupabaseAdminClient = (): SupabaseClient => createClient(
    process.env.SUPABASE_SERVICE_ROLE_KEY!  // ⚠️ Bypasses ALL RLS
);
```

**Issue**: Using service_role key everywhere means RLS is effectively disabled. Any authenticated user can perform admin operations.

**Fix**: Use regular client with RLS for most operations, service_role only when necessary.

**3. Public Unsubscribe Endpoint**
```typescript
// app/unsubscribe/[email]/page.tsx
// Allows unsubscribing any email via URL manipulation
```

**Issue**: No token-based verification, anyone can unsubscribe any email.

**Fix**: Generate one-time tokens for unsubscribe links.

**4. No CSRF Protection**
- Server Actions don't have built-in CSRF protection
- Next.js provides some protection, but should be verified

#### ⚠️ MEDIUM ISSUES

**5. Environment Variables in .env (Not .env.local)**
```
.env is tracked in git (based on attachment)
Contains sensitive credentials:
- SUPABASE_SERVICE_ROLE_KEY
- RESEND_API_KEY
- BLOB_READ_WRITE_TOKEN
```

**Fix**: Use .env.local (gitignored) or secrets manager.

**6. No Input Sanitization for HTML Templates**
```typescript
// template.body stores raw HTML
// Could allow XSS if user-generated content is included
```

**Fix**: Sanitize HTML using DOMPurify before rendering.

**7. Phone Number Not Validated**
```typescript
// No validation pattern for phone numbers
// Could lead to invalid data or injection attacks
```

**Fix**: Validate phone format with regex or library (libphonenumber-js).

**8. Rate Limiting**
- No rate limiting on Server Actions
- Vulnerable to brute-force attacks on login
- API abuse possible

**Fix**: Implement rate limiting middleware (e.g., Upstash Rate Limit).

#### ℹ️ LOW PRIORITY

**9. Error Messages Too Detailed**
```typescript
if (error) return { error: error.message }
// Exposes database schema and internals
```

**Fix**: Return generic error messages to users, log details server-side.

**10. No Email Verification**
- Contacts can be imported without verification
- Could lead to spam complaints

### Data Protection Methods

#### Encryption
- **At Rest**: Supabase encrypts database with AES-256
- **In Transit**: HTTPS/TLS 1.3 for all connections
- **Passwords**: Bcrypt hashing via Supabase Auth (cost factor 10)

#### Data Sanitization
```typescript
// Email validation
z.string().email("Invalid email")

// SQL Injection Prevention
// Supabase client uses parameterized queries automatically
```

#### Privacy Compliance
**GDPR Considerations**:
- Unsubscribe functionality (partially implemented)
- Data export not implemented
- Data deletion (via cascade on foreign keys)
- No cookie consent banner
- No privacy policy

**CAN-SPAM Compliance**:
- Unsubscribe link required in emails (not enforced in templates)
- Physical address requirement (not implemented)

#### Secure File Upload
```typescript
// @vercel/blob for media uploads
const blob = await put(filename, file, {
  access: 'public',
  token: process.env.BLOB_READ_WRITE_TOKEN,
})
```

**Issues**:
- No file type validation
- No size limits enforced
- No malware scanning

---

## 6. API Documentation

### Internal Server Actions (RPC-style APIs)

#### Audience APIs

**GET Audiences**
```typescript
getAudiences(): Promise<Audience[]>
```
- **Authentication**: Required (via cookies)
- **Response**: Array of audience objects
- **Error Handling**: Throws on database error

**GET Audience by ID**
```typescript
getAudienceById(id: string): Promise<Audience>
```
- **Parameters**: `id` - UUID of audience
- **Response**: Single audience object
- **Errors**: Throws if not found

**POST Create Audience**
```typescript
createAudience(formData: FormData): Promise<{ success?: string, error?: string }>
```
- **Body**: 
  - `name` (required)
  - `description` (optional)
- **Response**: Success message or error
- **Side Effects**: Revalidates `/audience` path

#### Contact APIs

**POST Import Contacts**
```typescript
importContacts(
  contacts: ContactImport[], 
  audienceId: string
): Promise<{ 
  newContacts: number, 
  updatedContacts: number, 
  duplicatesSkipped: number 
}>
```
- **Parameters**:
  - `contacts` - Array of contact objects
  - `audienceId` - Target audience UUID
- **Contact Schema**:
  ```typescript
  {
    email: string (required)
    phone_number?: string
    company_name?: string
    company_url?: string
    [customField: string]: any
  }
  ```
- **Logic**:
  1. Deduplicate by email (case-insensitive)
  2. Check existing contacts
  3. Upsert (insert new, update existing)
- **Response**: Counts of operations performed

**GET Contacts**
```typescript
getContacts(audienceId?: string): Promise<Contact[]>
```
- **Parameters**: `audienceId` (optional) - Filter by audience
- **Response**: Array of contacts
- **Pagination**: Not implemented (loads all)

#### Template APIs

**GET Templates**
```typescript
getTemplates(): Promise<Template[]>
```
- **Response**: All templates ordered by created_at DESC

**POST Create Template**
```typescript
createTemplate(formData: FormData): Promise<{ success?: string, error?: string }>
```
- **Body**:
  - `name` (required)
  - `subject` (required)
  - `body` (required) - HTML content
- **Validation**: Ensures required fields present
- **Side Effects**: Revalidates `/templates`, `/campaigns`

**PUT Update Template**
```typescript
updateTemplate(id: string, formData: FormData): Promise<{ success?: string, error?: string }>
```
- **Parameters**: `id` - Template UUID
- **Body**: Same as create
- **Side Effects**: Revalidates template pages

**DELETE Template**
```typescript
deleteTemplate(id: string): Promise<{ success?: string, error?: string }>
```
- **Parameters**: `id` - Template UUID
- **Cascade**: Sets campaign.template_id to NULL (not deleted)

#### Campaign APIs

**POST Create Campaign**
```typescript
createCampaign(formData: FormData): Promise<{ success?: string, error?: string }>
```
- **Body**:
  - `audience_id` (required)
  - `template_id` (required)
  - `delay_min_minutes` (default: 1)
  - `delay_max_minutes` (default: 5)
  - `status` (default: 'draft')
- **Response**: Campaign ID or error
- **Side Effects**: Creates email_sending_log entries if status='scheduled'

#### WhatsApp APIs

**GET WhatsApp Audiences**
```typescript
getWhatsAppAudiences(): Promise<WhatsAppAudience[]>
```

**POST Create WhatsApp Contact**
```typescript
createWhatsAppContact(formData: FormData): Promise<{ success?: string, data?: any, error?: string }>
```
- **Body**:
  - `phone_number` (required)
  - `name` (optional)
  - `company_name` (optional)
  - `audience_id` (optional)

**POST Upload WhatsApp Media**
```typescript
uploadWhatsAppMedia(formData: FormData): Promise<{ url?: string, error?: string }>
```
- **Body**: `file` (File object)
- **Upload**: To Vercel Blob Storage
- **Response**: Public URL of uploaded file
- **Allowed Types**: Images, videos, documents (no validation currently)

**POST Authenticate WhatsApp**
```typescript
authenticateWhatsApp(): Promise<{ qr?: string, error?: string }>
```
- **External API**: Calls `https://wabackend.primexmeta.com/auth/qr`
- **Response**: Base64 QR code string
- **Usage**: Display QR for user to scan with WhatsApp

**GET WhatsApp Authentication Status**
```typescript
getWhatsAppAuthStatus(): Promise<{ authenticated: boolean }>
```
- **Response**: Whether WhatsApp is authenticated

#### SMS APIs

Similar structure to WhatsApp:
- `getSmsAudiences()`
- `createSmsContact(formData)`
- `createSmsCampaign(formData)`
- `getSmsSettings()`
- `updateSmsSettings(formData)`

#### Instagram APIs

Similar structure to WhatsApp/SMS:
- `getInstagramAudiences()`
- `createInstagramContact(formData)`
- `createInstagramCampaign(formData)`

#### System Settings APIs

**GET System Settings**
```typescript
getSystemSettings(): Promise<SystemSettings>
```
- **Response**: Company name, logo, favicon, etc.
- **Usage**: Loaded in root layout for metadata

**PUT Update System Settings**
```typescript
updateSystemSettings(formData: FormData): Promise<{ success?: string, error?: string }>
```
- **Body**: Various system configuration fields

### External API Integration

#### Resend API (Email Sending)
```
Not directly called from frontend
Worker process sends emails via Resend API
```

**Webhook**: Email events (open, click, bounce)
```typescript
POST /api/webhooks/resend
Body: { type: 'email.opened', data: { ... } }
```

#### WhatsApp Backend API
**Base URL**: `https://wabackend.primexmeta.com`

**Endpoints Used**:
```
POST /auth/qr
  Response: { qr: 'base64-qr-code' }

GET /auth/status
  Response: { authenticated: boolean }

POST /messages/send
  Body: {
    phone: '+1234567890',
    message: 'Hello',
    media_url?: 'https://...'
  }
  Response: { success: boolean, message_id?: string }

GET /inbox
  Response: { messages: [...] }
```

### API Request/Response Formats

#### Standard Success Response
```json
{
  "success": "Operation completed successfully!",
  "data": { ... } // Optional
}
```

#### Standard Error Response
```json
{
  "error": "Descriptive error message"
}
```

#### Pagination (Where Implemented)
```typescript
// Query parameters
?page=1&limit=50&search=term

// Response
{
  data: [...],
  total: 1000,
  page: 1,
  limit: 50,
  totalPages: 20
}
```

### Authentication Requirements

**All APIs require**:
- Valid Supabase session cookie
- Except public routes: `/login`, `/unsubscribe/[email]`

**Token Validation**:
- Automatic via middleware
- Invalid/expired tokens → redirect to `/login`

### Possible Status Codes

Server Actions don't return HTTP status codes directly.
Instead, they return objects with `success` or `error` properties.

**Client-side handling**:
```typescript
const result = await serverAction(data)
if (result.error) {
  // Handle error (show toast, etc.)
} else {
  // Handle success
}
```

**Underlying HTTP Status** (from Supabase):
- `200` - Success
- `400` - Bad request (validation error)
- `401` - Unauthorized
- `403` - Forbidden (RLS policy violation)
- `404` - Not found
- `409` - Conflict (unique constraint violation)
- `500` - Internal server error

---

## 7. Application Flow

### End-to-End User Journey

#### First-Time Setup Flow
```
1. Access application URL
2. Middleware checks auth → No session → Redirect to /login
3. No users exist → Show "Setup Company" option
4. Fill setup form:
   - Company name, logo
   - Admin email, password
5. Create company_settings record
6. Create auth user + users_profile
7. Auto-login → Redirect to dashboard
8. Dashboard checks feature flags
9. Redirect to first enabled module (default: /email/contacts)
```

#### Daily User Flow (Marketing Manager)

**1. Login**
```
/login → Enter credentials → Dashboard → /email/contacts
```

**2. Import Contacts**
```
/email/contacts
  → Click "Import Contacts"
  → Upload CSV/Excel file
  → Map columns to fields
  → Select target audience
  → Confirm import
  → Toast: "150 contacts imported, 10 duplicates skipped"
  → Table updates with new contacts
```

**3. Create Email Template**
```
/email/templates
  → Click "Create Template"
  → Fill form:
    - Name: "Summer Sale 2026"
    - Subject: "🌞 50% Off Everything! {{name}}"
    - Body: HTML email with TinyMCE editor
  → Insert personalization tags: {{name}}, {{company_name}}
  → Save template
  → Preview in Gmail-style viewer
```

**4. Schedule Email Campaign**
```
/email/campaigns
  → Click "New Campaign"
  → Step 1: Select audience ("Newsletter Subscribers")
  → Step 2: Select template ("Summer Sale 2026")
  → Step 3: Configure timing:
    - Delay between sends: 2-5 minutes
    - Status: "scheduled"
  → Preview shows:
    - Total contacts: 1,500
    - Previously contacted: 200
    - New recipients: 1,300
  → Confirm & Schedule
  → Campaign status: "scheduled"
```

**5. Monitor Campaign**
```
/email/campaigns/[id]
  → View stats:
    - Status: "sending"
    - Sent: 450 / 1,300
    - Pending: 850
    - Failed: 0
  → Refresh updates in real-time
  → Pause campaign if needed
```

**6. Check Analytics**
```
/email/campaigns/[id]/analytics
  → Opens: 320 (71%)
  → Clicks: 85 (19%)
  → Bounces: 2 (0.4%)
  → Charts and graphs
```

#### WhatsApp Campaign Flow

**1. Authenticate WhatsApp**
```
/whatsapp-api/settings
  → Click "Connect WhatsApp"
  → QR code displays
  → Scan with WhatsApp mobile app
  → Status changes to "Authenticated ✅"
```

**2. Import Contacts from WhatsApp Group**
```
/whatsapp/groups
  → Click "Sync Groups"
  → Select group: "VIP Customers"
  → Map to audience: "WhatsApp VIP"
  → Import 85 contacts
```

**3. Create WhatsApp Template**
```
/whatsapp/templates
  → Name: "Order Update"
  → Message: "Hi {{name}}, your order #{{order_id}} has shipped!"
  → Upload image: [product.jpg]
  → Save
```

**4. Send WhatsApp Campaign**
```
/whatsapp/campaigns
  → Select audience & template
  → Configure rate limiting (respect WhatsApp limits)
  → Send to 85 contacts
  → Monitor delivery in logs
```

#### SMS Campaign Flow
(Similar to WhatsApp)

### Admin Flow

**1. Manage Staff**
```
/staff
  → Click "Add Staff Member"
  → Fill form:
    - Email
    - Full name
    - Role: Manager | Staff
  → Send invitation email
  → Staff member sets password
  → Access granted based on role
```

**2. Configure System Settings**
```
/system-settings
  → Upload company logo
  → Set tagline
  → Configure feature flags:
    - ✅ Email enabled
    - ✅ WhatsApp enabled
    - ❌ SMS disabled
    - ✅ Instagram enabled
  → Save → Sidebar updates to show/hide modules
```

**3. Review Logs**
```
/logs
  → Filter by:
    - Date range
    - Log type (email, whatsapp, sms, system)
    - Status (success, error)
  → View error details
  → Export to Excel for analysis
```

### Data Flow Between Frontend and Backend

#### Client-Side Request Flow
```
User Action (Click Button)
  ↓
React Component Event Handler
  ↓
useTransition (loading state)
  ↓
Call Server Action
  ↓
[Network Request] → Next.js Server
  ↓
Server Action Executes
  ↓
Query Supabase Database
  ↓
[Network Request] → Supabase PostgreSQL
  ↓
Database Returns Data
  ↓
Server Action Returns { success/error }
  ↓
[Network Response] → Client
  ↓
Update UI (toast, revalidate)
  ↓
Display Result to User
```

#### Example: Creating a Contact
```typescript
// Component (Frontend)
function ContactForm() {
  const [isPending, startTransition] = useTransition()
  
  const handleSubmit = async (formData: FormData) => {
    startTransition(async () => {
      const result = await createContact(formData)  // ← Server Action
      if (result.error) toast.error(result.error)
      else toast.success(result.success)
    })
  }
  
  return <form action={handleSubmit}>...</form>
}

// Server Action (Backend)
export async function createContact(formData: FormData) {
  const supabase = createSupabaseAdminClient()
  
  // Validate
  const email = formData.get("email") as string
  if (!email?.includes("@")) return { error: "Invalid email" }
  
  // Insert
  const { error } = await supabase.from("contacts").insert({
    email,
    name: formData.get("name") as string,
    audience_id: formData.get("audience_id") as string,
  })
  
  if (error) return { error: error.message }
  
  // Revalidate cache
  revalidatePath("/email/contacts")
  
  return { success: "Contact created!" }
}
```

#### Server-Side Rendering (SSR) Flow
```
1. User navigates to /email/contacts
2. Next.js server receives request
3. Middleware validates session
4. Server Component fetches data:
   const contacts = await getContacts()
5. Renders HTML with data
6. Sends complete HTML to client
7. Client hydrates interactive elements
8. Page is interactive
```

#### Webhook Flow (External → Internal)
```
Resend Email Service
  ↓
Detects email opened
  ↓
POST https://yourdomain.com/api/webhooks/resend
  ↓
Verify webhook signature
  ↓
Insert into analytics_events table
  ↓
Update campaign statistics
```

---

## 8. Code Quality Review

### Code Structure Quality

#### ✅ Strengths

**1. Modular Architecture**
- Clear separation of concerns: UI components, Server Actions, utilities
- Consistent file naming conventions
- Feature-based folder structure (email, whatsapp, sms separate)

**2. Type Safety**
- TypeScript used throughout
- Interfaces defined for data types
- Supabase client provides type inference

**3. Modern React Patterns**
- Server Components for data fetching (reduces client JS)
- Server Actions for mutations (no custom API routes needed)
- React Hook Form for complex form handling
- Composition pattern for UI components

**4. Consistent Error Handling**
- Try-catch blocks in Server Actions
- Consistent return format: `{ success?, error? }`
- Toast notifications for user feedback

#### ❌ Weaknesses

**1. Code Duplication**
- Similar CRUD operations repeated across modules (email, whatsapp, sms)
- Could be abstracted into generic functions
- Example:
  ```typescript
  // Repeated pattern in multiple files:
  export async function getXAudiences() { ... }
  export async function createXContact() { ... }
  export async function deleteXCampaign() { ... }
  ```

**2. Large Server Action Files**
- `actions.ts` (600+ lines), `whatsapp-actions.ts` (500+ lines)
- Should be split into smaller, focused modules
- Suggested: `actions/audiences.ts`, `actions/contacts.ts`, etc.

**3. Inconsistent Naming**
- Some files use kebab-case: `whatsapp-actions.ts`
- Some use camelCase: `featureFlags.ts`
- Route: `/inboxx` (typo? or intentional?)

**4. Hard-coded URLs**
```typescript
// Hard-coded in multiple places
const WHATSAPP_API_URL = "https://wabackend.primexmeta.com"
// Should be in environment variable
```

**5. Magic Numbers**
```typescript
// Unexplained constants
.limit(100)  // Why 100?
delay_min_minutes: 1  // Why 1?
```

### Best Practices Followed

✅ **Environment Variables for Secrets**
✅ **Server-side Authentication** (never expose secrets to client)
✅ **Responsive Design** (mobile-first Tailwind)
✅ **Accessibility** (Radix UI primitives)
✅ **Loading States** (useTransition for async operations)
✅ **Optimistic UI Updates** (revalidatePath after mutations)
✅ **Component Composition** (small, reusable components)
✅ **TypeScript Strict Mode** (type safety)

### Best Practices Missing

❌ **Unit Tests** - No test files found
❌ **Error Boundaries** - No global error handling for React errors
❌ **Logging Service** - Console.error not suitable for production
❌ **API Rate Limiting** - No throttling on Server Actions
❌ **Input Sanitization** - HTML templates not sanitized
❌ **Database Transactions** - Complex operations not wrapped in transactions
❌ **Code Comments** - Minimal inline documentation
❌ **Performance Monitoring** - No APM (Application Performance Monitoring)

### Performance Issues

#### 🚨 Critical Performance Issues

**1. No Pagination on Contact Lists**
```typescript
// Loads ALL contacts into memory
const contacts = await supabase.from("contacts").select("*")
```
**Impact**: 10,000+ contacts will crash browser
**Fix**: Implement cursor-based or offset pagination

**2. N+1 Query Problem in Campaign List**
```typescript
// Fetches campaigns, then for each campaign fetches audience/template
campaigns.forEach(async (campaign) => {
  const audience = await getAudienceById(campaign.audience_id)
  const template = await getTemplateById(campaign.template_id)
})
```
**Fix**: Use SQL JOIN to fetch related data in one query

**3. Unoptimized Images**
- Logo/media uploads not optimized
- No Next.js Image component usage
- Could save significant bandwidth

**4. Full Page Revalidation**
```typescript
revalidatePath("/email/contacts")  // Revalidates entire page cache
```
**Impact**: Slow refresh after mutations
**Fix**: Use revalidateTag for granular cache control

**5. No Debouncing on Search**
```typescript
// Component rerenders on every keystroke
onChange={(e) => setSearch(e.target.value)}
```
**Fix**: Already using `use-debounce` library, ensure it's applied

#### ⚠️ Medium Performance Issues

**6. Large Bundle Size**
- TinyMCE is heavy (~500KB)
- Loading all UI components even if unused
- **Fix**: Code splitting, dynamic imports

**7. Blocking Imports**
```typescript
import { getContacts } from "@/app/actions"
// Server Action imported in client component
// Could cause serialization overhead
```

**8. No Caching Strategy**
- Server Components refetch on every navigation
- **Fix**: Use Next.js cache() function with stale-while-revalidate

### Scalability Concerns

#### Database Scalability

**1. No Indexing on Query-Heavy Columns**
```sql
-- Missing indexes:
CREATE INDEX idx_contacts_subscription_status ON contacts(subscription_status);
CREATE INDEX idx_campaigns_status ON campaigns(status);
CREATE INDEX idx_email_sending_log_status ON email_sending_log(status);
```

**2. No Database Partitioning**
- `email_sending_log` will grow unbounded
- Should partition by date (monthly/yearly)

**3. No Archive Strategy**
- Old campaigns, logs accumulate forever
- Consider moving to cold storage after 90 days

#### Application Scalability

**1. Stateful Server Actions**
- Using service_role key (single connection pool)
- At scale, should use connection pooling (Supabase Bouncer)

**2. No Queue System**
- Campaign sending blocks Server Action
- Should use queue (BullMQ, AWS SQS) for async processing

**3. No Caching Layer**
- Every request hits database
- Should add Redis for frequently accessed data (audiences, templates)

**4. No CDN for Static Assets**
- All requests go through Next.js server
- Should serve static assets via CDN (Vercel Edge Network does this)

#### Horizontal Scalability

✅ **Stateless Architecture**: Next.js can scale horizontally
✅ **Supabase Handles DB Scaling**: Managed service
❌ **No Load Balancer Config**: Assumes Vercel handles this
❌ **No Session Affinity Needed**: Good for scaling

### Refactoring Suggestions

#### 1. Extract Shared CRUD Logic
```typescript
// lib/crud-factory.ts
export function createCrudActions<T>(tableName: string) {
  return {
    async getAll(): Promise<T[]> {
      const supabase = createSupabaseAdminClient()
      const { data, error } = await supabase
        .from(tableName)
        .select("*")
        .order("created_at", { ascending: false })
      if (error) throw error
      return data
    },
    
    async getById(id: string): Promise<T> { ... },
    async create(data: Partial<T>): Promise<T> { ... },
    async update(id: string, data: Partial<T>): Promise<T> { ... },
    async delete(id: string): Promise<void> { ... },
  }
}

// Usage:
const audienceActions = createCrudActions<Audience>("audiences")
const templateActions = createCrudActions<Template>("templates")
```

#### 2. Separate Server Actions by Domain
```
app/
  actions/
    email/
      audiences.ts
      contacts.ts
      templates.ts
      campaigns.ts
    whatsapp/
      audiences.ts
      contacts.ts
      ...
```

#### 3. Create Reusable Hooks
```typescript
// hooks/use-async-action.ts
export function useAsyncAction<T>(action: (data: T) => Promise<{ success?, error? }>) {
  const [isPending, startTransition] = useTransition()
  
  const execute = (data: T) => {
    startTransition(async () => {
      const result = await action(data)
      if (result.error) toast.error(result.error)
      else toast.success(result.success!)
    })
  }
  
  return { execute, isPending }
}

// Usage:
const { execute, isPending } = useAsyncAction(createContact)
```

#### 4. Extract Business Logic from Server Actions
```typescript
// services/campaign-service.ts
export class CampaignService {
  async createCampaign(data: CampaignInput): Promise<Campaign> {
    // Validation
    this.validateCampaign(data)
    
    // Business logic
    const campaign = await this.db.insert(data)
    await this.createSendingLogs(campaign)
    
    return campaign
  }
  
  private validateCampaign(data: CampaignInput) { ... }
  private createSendingLogs(campaign: Campaign) { ... }
}

// Server Action becomes thin wrapper:
export async function createCampaign(formData: FormData) {
  const service = new CampaignService()
  try {
    const campaign = await service.createCampaign(parseFormData(formData))
    revalidatePath("/campaigns")
    return { success: "Campaign created!" }
  } catch (error) {
    return { error: error.message }
  }
}
```

#### 5. Add Global Error Boundary
```typescript
// app/error.tsx
"use client"

export default function GlobalError({ error, reset }) {
  useEffect(() => {
    // Log to error tracking service (Sentry, LogRocket)
    logError(error)
  }, [error])
  
  return (
    <div>
      <h2>Something went wrong!</h2>
      <button onClick={reset}>Try again</button>
    </div>
  )
}
```

#### 6. Add Type-Safe Environment Variables
```typescript
// lib/env.ts
import { z } from "zod"

const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  RESEND_API_KEY: z.string().min(1),
  NEXT_PUBLIC_WHATSAPP_API_URL: z.string().url(),
})

export const env = envSchema.parse(process.env)

// Usage:
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, ...)
```

---

## 9. Deployment & DevOps

### Hosting/Deployment Method

#### Current Setup
- **Platform**: Vercel (inferred from vercel.json, @vercel/blob)
- **Region**: Likely US or closest to Supabase region
- **Build Process**: Next.js static/serverless hybrid
- **Database**: Supabase (managed PostgreSQL)
- **Storage**: Vercel Blob for media uploads

#### Deployment Configuration
**vercel.json**:
```json
{
  "buildCommand": "bash scripts/vercel-build.sh"
}
```

**package.json scripts**:
```json
{
  "vercel-build": "bash scripts/vercel-build.sh",
  "build": "next build",
  "start": "next start",
  "dev": "next dev"
}
```

### Environment Variables Used

#### Required Environment Variables
```bash
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGc...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGc...  # ⚠️ Sensitive
SUPABASE_PASSWORD=xxx  # For database migrations

# Email Service (Resend)
RESEND_API_KEY=re_xxx  # ⚠️ Sensitive
FROM_EMAIL=noreply@example.com

# WhatsApp Backend API
NEXT_PUBLIC_WHATSAPP_API_URL=https://wabackend.primexmeta.com
WHATSAPP_PHONE_NUMBER=+1234567890

# File Storage (Vercel Blob)
BLOB_READ_WRITE_TOKEN=vercel_blob_rw_xxx  # ⚠️ Sensitive

# TinyMCE (Rich Text Editor)
NEXT_PUBLIC_TINYMCE_API_KEY=xxx

# Application Configuration
PORT=3001
NEXT_PUBLIC_APP_URL=https://yourdomain.com

# Feature Flags
IS_EMAIL_ENABLED=true
IS_WHATSAPP_ENABLED=true
IS_SMS_ENABLED=true
IS_INSTAGRAM_ENABLED=true

# Admin Setup
SETUP_ADMIN_EMAIL=admin@example.com
SETUP_ADMIN_PASSWORD=xxx  # ⚠️ Sensitive

# Security
REQUIRE_FORGOT_PASSWORD_ON_FIRST_LOGIN=false
```

#### ⚠️ Security Issues
- **Sensitive vars in .env**: Should use .env.local (gitignored)
- **Admin password in env**: Should prompt on first setup instead
- **Service role key**: Should only be in production secrets, not committed

### CI/CD Setup

#### Current State: ❌ No CI/CD Pipeline Detected

**Missing**:
- No GitHub Actions workflows (.github/workflows/)
- No automated testing
- No linting in CI
- No type checking in CI
- No security scanning

#### Recommended CI/CD Pipeline

**GitHub Actions Workflow** (.github/workflows/ci.yml):
```yaml
name: CI/CD Pipeline

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: 20
      - run: npm ci
      - run: npm run lint
  
  typecheck:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
      - run: npm ci
      - run: npx tsc --noEmit
  
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
      - run: npm ci
      - run: npm test  # Need to add tests first
  
  build:
    runs-on: ubuntu-latest
    needs: [lint, typecheck]
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
      - run: npm ci
      - run: npm run build
      - name: Upload build artifacts
        uses: actions/upload-artifact@v3
        with:
          name: build
          path: .next
  
  deploy:
    runs-on: ubuntu-latest
    needs: [build]
    if: github.ref == 'refs/heads/main'
    steps:
      - uses: actions/checkout@v3
      - uses: amondnet/vercel-action@v25
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID }}
```

### Build Process

#### Build Steps (Inferred)
```bash
# 1. Run custom build script
bash scripts/vercel-build.sh

# Likely contains:
# - Environment validation
# - Database migration check
# - Next.js build
npm run build

# 2. Next.js Build Process
# - Compile TypeScript
# - Bundle client components
# - Generate static pages
# - Optimize images
# - Create serverless functions for Server Actions

# 3. Output
# .next/
#   ├── static/          # Static assets (CSS, JS, images)
#   ├── server/          # Server-side code (Server Components, API routes)
#   └── standalone/      # Self-contained deployment bundle
```

#### Build Optimizations
✅ **Server Components**: Reduce client JS
✅ **Code Splitting**: Automatic per route
✅ **Image Optimization**: Next.js Image component (underutilized)
❌ **Tree Shaking**: Limited (could improve by marking more packages as side-effect-free)
❌ **Bundle Analysis**: No webpack-bundle-analyzer configured

#### Build Time Issues
- **TinyMCE**: Large dependency (~500KB), slow to build
- **Supabase Client**: Includes all SDK, could tree-shake
- **No Build Caching**: First build slow (~2-3 minutes)

### Deployment Checklist

#### Pre-Deployment
- [ ] Set all environment variables in Vercel dashboard
- [ ] Run database migrations on production DB
- [ ] Configure custom domain
- [ ] Set up SSL certificate (auto via Vercel)
- [ ] Configure CORS for WhatsApp backend API
- [ ] Test email sending (Resend domain verification)
- [ ] Verify Vercel Blob storage permissions

#### Post-Deployment
- [ ] Smoke test: Login, create contact, send test email
- [ ] Monitor error logs (Vercel dashboard)
- [ ] Set up uptime monitoring (UptimeRobot, Pingdom)
- [ ] Configure error tracking (Sentry)
- [ ] Set up analytics (Google Analytics, Vercel Analytics)
- [ ] Enable Web Vitals monitoring

#### Database Migration Strategy
```bash
# Local development
supabase db push

# Production
# 1. Backup production database
supabase db dump > backup.sql

# 2. Apply migrations
supabase db push --password $SUPABASE_PASSWORD

# 3. Verify schema
supabase db diff
```

### Monitoring & Observability

#### Recommended Tools

**Error Tracking**:
- Sentry (frontend & backend errors)
- Integration: `@sentry/nextjs`

**Logging**:
- Vercel Logs (basic, 7-day retention)
- Better: Logtail, Datadog, New Relic

**APM (Application Performance Monitoring)**:
- Vercel Speed Insights (included)
- New Relic, Datadog APM

**Database Monitoring**:
- Supabase Dashboard (built-in)
- Query performance insights
- Connection pool monitoring

**Uptime Monitoring**:
- UptimeRobot (free tier)
- Pingdom, StatusCake

**Analytics**:
- Vercel Analytics (privacy-friendly)
- Google Analytics (more features)

---

## 10. Bugs & Improvements

### Possible Bugs/Issues

#### 🐛 Critical Bugs

**1. RLS Bypass Allows Cross-Company Data Access**
```sql
-- Current RLS policy:
using (true)  -- ⚠️ Any authenticated user can access ANY data

-- Example exploit:
-- User from Company A can query Company B's contacts
const { data } = await supabase.from("contacts").select("*")
// Returns ALL contacts from ALL companies
```
**Impact**: Data breach, GDPR violation
**Fix**: Filter by company_id in RLS policies

**2. Unsubscribe Link Vulnerable**
```
https://example.com/unsubscribe/victim@email.com
Anyone can unsubscribe anyone by guessing emails
```
**Fix**: Use signed tokens in unsubscribe URLs

**3. No Email Deduplication Across Audiences**
```typescript
// Same email can exist in multiple audiences
// Leads to duplicate sends in campaign
```
**Fix**: Add unique constraint on email or check before sending

**4. Campaign Status Not Updated**
```typescript
// Campaign stays in "sending" status even after completion
// No cron job to update status
```
**Fix**: Add status update logic in worker or use Supabase pg_cron

**5. Infinite Loop Risk in Retry Logic**
```typescript
// If sending fails, retries indefinitely
// No max retry count
```
**Fix**: Add retry_count field, limit retries to 3

#### ⚠️ Medium Bugs

**6. File Upload Vulnerable to Zip Bombs**
```typescript
// No file size validation
const blob = await put(filename, file)
// Attacker can upload multi-GB file, exhaust storage
```
**Fix**: Add `maxBodySize` limit, validate before upload

**7. Phone Number Format Inconsistent**
```
Some records: +1234567890
Others: 1234567890
Others: (123) 456-7890
Breaks WhatsApp sending (expects E.164 format)
```
**Fix**: Normalize phone numbers on input

**8. No Pagination Causes Browser Crash**
```typescript
// Loading 50,000 contacts crashes browser
const contacts = await getContacts()  // No limit
```
**Fix**: Implement pagination (covered in Performance section)

**9. Template Personalization Fails Silently**
```typescript
// If {{name}} placeholder has no value, shows "{{name}}" in email
// Should show "" or "there" instead
```
**Fix**: Handle missing values gracefully

**10. Concurrent Campaign Sends Conflict**
```typescript
// Two users can schedule same campaign simultaneously
// Creates duplicate sending_log entries
```
**Fix**: Add database lock or unique constraint

#### ℹ️ Minor Bugs

**11. Typo in Route Name**
```
/email/inboxx  ← Should be /inbox
```
**Fix**: Rename route (requires migration for existing links)

**12. Dark Mode Flicker on Load**
```typescript
// Theme loads after HTML render, causes white flash
```
**Fix**: Use next-themes with `storageKey` and SSR

**13. Mobile Sidebar Doesn't Close After Navigation**
```typescript
// Clicking link on mobile doesn't close sidebar
```
**Fix**: Add `onClick` to close sidebar on navigation

**14. Excel Export Fails for Large Datasets**
```typescript
// Exporting 10,000+ rows crashes
```
**Fix**: Stream export or limit rows

**15. No Loading Skeleton on Tables**
```typescript
// Shows empty table while loading, looks broken
```
**Fix**: Add skeleton loading state

### Security Improvements

#### 1. Implement Proper RLS Policies
```sql
-- Example for contacts table
create policy "Users can only access their company's contacts"
  on "public"."contacts"
  using (
    audience_id IN (
      SELECT id FROM audiences
      WHERE company_id IN (
        SELECT company_id FROM users_profile WHERE id = auth.uid()
      )
    )
  );
```

#### 2. Add Unsubscribe Tokens
```typescript
// Generate signed token
import { createHmac } from 'crypto'

function generateUnsubscribeToken(email: string): string {
  const secret = process.env.UNSUBSCRIBE_SECRET!
  const hmac = createHmac('sha256', secret)
  hmac.update(email)
  return hmac.digest('hex')
}

// Verify token
function verifyUnsubscribeToken(email: string, token: string): boolean {
  return generateUnsubscribeToken(email) === token
}

// Usage in URL:
const unsubscribeUrl = `${baseUrl}/unsubscribe/${email}?token=${token}`
```

#### 3. Add Rate Limiting
```typescript
// Using Upstash Rate Limit
import { Ratelimit } from "@upstash/ratelimit"
import { Redis } from "@upstash/redis"

const ratelimit = new Ratelimit({
  redis: Redis.fromEnv(),
  limiter: Ratelimit.slidingWindow(10, "10 s"),
})

export async function someAction(formData: FormData) {
  const ip = headers().get("x-forwarded-for")
  const { success } = await ratelimit.limit(ip)
  
  if (!success) {
    return { error: "Too many requests" }
  }
  
  // ... rest of action
}
```

#### 4. Sanitize HTML Input
```typescript
import DOMPurify from 'isomorphic-dompurify'

export async function createTemplate(formData: FormData) {
  const body = formData.get("body") as string
  
  // Sanitize HTML
  const cleanBody = DOMPurify.sanitize(body, {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'a', 'img'],
    ALLOWED_ATTR: ['href', 'src', 'alt', 'style'],
  })
  
  // ... save cleanBody
}
```

#### 5. Add CSRF Protection
```typescript
// Middleware to verify origin
export function middleware(request: NextRequest) {
  const origin = request.headers.get("origin")
  const allowedOrigins = [process.env.NEXT_PUBLIC_APP_URL]
  
  if (request.method !== "GET" && !allowedOrigins.includes(origin)) {
    return new NextResponse("Forbidden", { status: 403 })
  }
  
  return NextResponse.next()
}
```

#### 6. Encrypt Sensitive Fields
```typescript
// Encrypt WhatsApp session data
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto'

const ENCRYPTION_KEY = Buffer.from(process.env.ENCRYPTION_KEY!, 'hex')

function encrypt(text: string): string {
  const iv = randomBytes(16)
  const cipher = createCipheriv('aes-256-cbc', ENCRYPTION_KEY, iv)
  let encrypted = cipher.update(text, 'utf8', 'hex')
  encrypted += cipher.final('hex')
  return iv.toString('hex') + ':' + encrypted
}

function decrypt(text: string): string {
  const [ivHex, encrypted] = text.split(':')
  const iv = Buffer.from(ivHex, 'hex')
  const decipher = createDecipheriv('aes-256-cbc', ENCRYPTION_KEY, iv)
  let decrypted = decipher.update(encrypted, 'hex', 'utf8')
  decrypted += decipher.final('utf8')
  return decrypted
}
```

### UI/UX Improvements

#### 1. Add Empty States
```typescript
// Instead of empty table
{contacts.length === 0 && (
  <div className="text-center py-12">
    <FileX className="h-12 w-12 mx-auto text-muted-foreground" />
    <h3 className="mt-4 text-lg font-semibold">No contacts yet</h3>
    <p className="mt-2 text-sm text-muted-foreground">
      Get started by importing contacts from a CSV file
    </p>
    <Button className="mt-4" onClick={openImportDialog}>
      Import Contacts
    </Button>
  </div>
)}
```

#### 2. Add Confirmation Dialogs
```typescript
// Before deleting
<AlertDialog>
  <AlertDialogTrigger asChild>
    <Button variant="destructive">Delete Campaign</Button>
  </AlertDialogTrigger>
  <AlertDialogContent>
    <AlertDialogTitle>Are you sure?</AlertDialogTitle>
    <AlertDialogDescription>
      This will permanently delete the campaign and all associated logs.
      This action cannot be undone.
    </AlertDialogDescription>
    <AlertDialogFooter>
      <AlertDialogCancel>Cancel</AlertDialogCancel>
      <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
```

#### 3. Add Keyboard Shortcuts
```typescript
// Global shortcuts
useEffect(() => {
  const handleKeyPress = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey) {
      switch (e.key) {
        case 'k':
          e.preventDefault()
          openCommandPalette()  // Search
          break
        case 'n':
          e.preventDefault()
          openNewContactDialog()
          break
      }
    }
  }
  
  window.addEventListener('keydown', handleKeyPress)
  return () => window.removeEventListener('keydown', handleKeyPress)
}, [])
```

#### 4. Improve Loading States
```typescript
// Skeleton loader for table
{isLoading ? (
  <TableSkeleton rows={10} columns={5} />
) : (
  <DataTable data={contacts} columns={columns} />
)}
```

#### 5. Add Progress Indicators
```typescript
// Campaign sending progress
<Progress value={(sent / total) * 100} />
<p className="text-sm text-muted-foreground">
  {sent} / {total} sent ({Math.round((sent / total) * 100)}%)
</p>
```

#### 6. Improve Error Messages
```typescript
// Before:
toast.error("Failed to create contact")

// After:
toast.error("Failed to create contact", {
  description: "The email address is already in use. Please use a different email.",
  action: {
    label: "Try again",
    onClick: () => openDialog(),
  },
})
```

### Performance Optimizations

#### 1. Add Pagination
```typescript
// Server Action with pagination
export async function getContacts(page = 1, limit = 50, search = "") {
  const supabase = createSupabaseAdminClient()
  
  let query = supabase
    .from("contacts")
    .select("*", { count: "exact" })
  
  if (search) {
    query = query.or(`email.ilike.%${search}%,name.ilike.%${search}%`)
  }
  
  const { data, error, count } = await query
    .range((page - 1) * limit, page * limit - 1)
    .order("created_at", { ascending: false })
  
  if (error) throw error
  
  return {
    data,
    total: count,
    page,
    limit,
    totalPages: Math.ceil(count / limit),
  }
}
```

#### 2. Add Database Indexes
```sql
-- Create indexes for frequently queried columns
CREATE INDEX idx_contacts_email ON contacts(email);
CREATE INDEX idx_contacts_subscription_status ON contacts(subscription_status);
CREATE INDEX idx_campaigns_status ON campaigns(status);
CREATE INDEX idx_email_sending_log_status ON email_sending_log(status);
CREATE INDEX idx_email_sending_log_campaign_contact ON email_sending_log(campaign_id, contact_id);

-- Composite index for filtered queries
CREATE INDEX idx_contacts_audience_status ON contacts(audience_id, subscription_status);
```

#### 3. Optimize Images
```typescript
// Use Next.js Image component
import Image from 'next/image'

<Image
  src={logoUrl}
  alt="Company Logo"
  width={200}
  height={50}
  priority  // For above-the-fold images
  placeholder="blur"
  blurDataURL="data:image/jpeg;base64,..."
/>
```

#### 4. Add Caching
```typescript
import { unstable_cache } from 'next/cache'

// Cache audience list (revalidate every 5 minutes)
export const getCachedAudiences = unstable_cache(
  async () => {
    const supabase = createSupabaseAdminClient()
    const { data } = await supabase.from("audiences").select("*")
    return data
  },
  ['audiences'],
  { revalidate: 300, tags: ['audiences'] }
)

// Invalidate cache after mutation
export async function createAudience(formData: FormData) {
  // ... create audience
  revalidateTag('audiences')
}
```

#### 5. Lazy Load Components
```typescript
import dynamic from 'next/dynamic'

// Only load TinyMCE when needed
const RichTextEditor = dynamic(() => import('@/components/rich-text-editor'), {
  ssr: false,
  loading: () => <Skeleton className="h-[400px]" />,
})
```

#### 6. Optimize Bundle
```typescript
// next.config.ts
export default {
  webpack: (config) => {
    config.optimization.splitChunks = {
      chunks: 'all',
      cacheGroups: {
        vendor: {
          test: /[\\/]node_modules[\\/]/,
          name: 'vendors',
          priority: 10,
        },
        tinymce: {
          test: /[\\/]node_modules[\\/](@tinymce)[\\/]/,
          name: 'tinymce',
          priority: 20,
        },
      },
    }
    return config
  },
}
```

### Features That Can Be Added

#### 1. Advanced Analytics Dashboard
- Campaign performance comparison
- Open rate over time (line chart)
- Click heatmap (which links clicked most)
- A/B testing (send variations, compare results)
- Cohort analysis (compare audience segments)

#### 2. Email Builder (Drag & Drop)
- Visual email builder (like Mailchimp)
- Pre-built templates library
- Mobile preview
- Spam score checker

#### 3. Workflow Automation
- Trigger-based campaigns (e.g., "Send email 3 days after signup")
- Conditional logic (if opened → send follow-up)
- Drip campaigns (series of emails over time)
- Lead scoring automation

#### 4. Advanced Segmentation
- Dynamic segments (auto-update based on criteria)
- Behavioral segmentation (engaged vs inactive)
- RFM analysis (Recency, Frequency, Monetary)
- Predictive segments (AI-powered)

#### 5. Multi-User Collaboration
- Team workspaces
- Permission granularity (per campaign, per audience)
- Activity log (who did what)
- Comments on campaigns

#### 6. Integrations
- Zapier integration (connect to 5000+ apps)
- Webhook triggers for external systems
- API for programmatic access
- Salesforce, HubSpot sync

#### 7. Advanced Email Features
- Personalized send time optimization (send when recipient likely to open)
- Subject line A/B testing
- Dynamic content (different content per recipient)
- AMP for Email (interactive emails)

#### 8. Deliverability Tools
- Domain health monitoring
- Spam trap detection
- Engagement-based throttling
- Bounce categorization (hard vs soft)
- Complaint feedback loop

#### 9. Contact Enrichment
- Auto-fill company data from domain
- Social profile linking (LinkedIn, Twitter)
- Email verification on import
- Duplicate merging with smart rules

#### 10. Reporting & Export
- Scheduled reports (email weekly summary)
- Custom dashboards
- Export to Google Sheets, Excel
- API for BI tool integration (Tableau, Power BI)

---

## 11. Beginner's Guide

### Explain Complex Parts in Simple Language

#### What is a Server Action?
Think of a Server Action as a "phone call to the server."

**Without Server Actions (old way)**:
```
1. User clicks button
2. Browser sends HTTP request to /api/create-contact
3. API route receives request
4. API route processes data
5. API route sends response back
6. Browser updates UI
```

**With Server Actions (new way)**:
```
1. User clicks button
2. Component calls `createContact(data)`
3. Magic happens (Next.js handles HTTP request)
4. Function runs on server
5. Result comes back
6. Browser updates UI
```

It's simpler! You call a function like normal, but it runs on the server.

#### What is Supabase?
Imagine you need:
- A database (like Excel but for apps)
- User login system (username/password)
- File storage (for images, documents)
- Real-time updates (like Google Docs collaboration)

Instead of building all that yourself, Supabase gives you everything ready-to-use.

**Analogy**: It's like WordPress for databases. Just connect and use.

#### What is Row Level Security (RLS)?
Imagine a shared Excel file where:
- Row 1-100: Company A's data
- Row 101-200: Company B's data

Without RLS: User from Company A can see Company B's rows ❌
With RLS: Database automatically hides other companies' rows ✅

**In SQL**:
```sql
-- This policy says: "Show only rows where company_id matches the user's company"
using (company_id = current_user_company_id)
```

#### What is a Server Component?
In React, there are two types of components:

**Client Component** (runs in browser):
```typescript
"use client"  // ← This line means "run in browser"

function ContactList() {
  const [contacts, setContacts] = useState([])
  
  useEffect(() => {
    fetch('/api/contacts').then(r => r.json()).then(setContacts)
  }, [])
  
  return <div>{contacts.map(c => <div>{c.name}</div>)}</div>
}
```
Problem: User sees loading spinner, waits for data to load.

**Server Component** (runs on server):
```typescript
async function ContactList() {
  const contacts = await getContacts()  // Fetch data on server
  
  return <div>{contacts.map(c => <div>{c.name}</div>)}</div>
}
```
Benefit: HTML arrives with data already in it. Faster, better SEO.

#### What is a Hook (like useState, useEffect)?
Think of hooks as "superpowers" you give to your components.

**useState**: Memory for your component
```typescript
const [count, setCount] = useState(0)
// count: current value (0)
// setCount: function to change value
// When value changes, component re-renders
```

**useEffect**: Do something after component renders
```typescript
useEffect(() => {
  console.log("Component just appeared on screen!")
}, [])
```

**useTransition**: Show loading state during async operation
```typescript
const [isPending, startTransition] = useTransition()

const handleSubmit = () => {
  startTransition(async () => {
    await saveData()  // While this runs, isPending = true
  })
}

return <Button disabled={isPending}>Save</Button>
```

#### What is Middleware?
Middleware is a "security guard" for your website.

```
User tries to visit /dashboard
        ↓
Middleware intercepts: "Do you have a valid ticket (session)?"
        ↓
Yes → Allow access to /dashboard
No → Redirect to /login
```

**Code**:
```typescript
export function middleware(request: NextRequest) {
  const session = getSession(request)
  
  if (!session && request.url.includes('/dashboard')) {
    return redirect('/login')
  }
  
  return next()
}
```

#### What is TanStack Table?
Imagine you have 10,000 contacts. You want to:
- Sort by name (A-Z)
- Filter by email domain (@gmail.com)
- Paginate (show 50 per page)
- Select multiple rows (for bulk delete)

TanStack Table handles all this automatically. You just provide:
- Data (array of contacts)
- Columns (what to show)
- Options (sortable, filterable, etc.)

#### What is Zod?
Zod is a "type checker at runtime."

TypeScript checks types at **compile time** (before code runs):
```typescript
function greet(name: string) {
  console.log(`Hello ${name}`)
}
greet(123)  // ❌ TypeScript error: Expected string, got number
```

But what about data from forms, APIs?
```typescript
const data = await fetch('/api/user').then(r => r.json())
// data is `any` - TypeScript doesn't know what's inside!
```

Zod validates at **runtime**:
```typescript
const userSchema = z.object({
  name: z.string(),
  email: z.string().email(),
  age: z.number().min(18),
})

const data = await fetch('/api/user').then(r => r.json())
const validated = userSchema.parse(data)  // Throws if invalid
// Now `validated` is type-safe!
```

### How Different Files Connect Together

#### File Connection Diagram

```
User Types URL: /email/contacts
        ↓
1. Next.js Router matches:
   app/(dashboard)/email/contacts/page.tsx
        ↓
2. Server Component executes:
   const contacts = await getContacts()
        ↓
3. getContacts() defined in:
   app/actions.ts
        ↓
4. Server Action queries database:
   const { data } = await supabase.from("contacts").select("*")
        ↓
5. Supabase client configured in:
   utils/supabase/server.ts
        ↓
6. Client uses environment variables:
   process.env.NEXT_PUBLIC_SUPABASE_URL
   (from .env file)
        ↓
7. HTML rendered with data, sent to browser
        ↓
8. Browser hydrates interactive components:
   <ContactTable data={contacts} />
   (from components/contacts-table.tsx)
        ↓
9. User clicks "Delete" button
        ↓
10. Component calls:
    const result = await deleteContact(id)
    (back to step 3, repeats cycle)
```

#### Example: Creating a Contact

**Step-by-Step Journey**:

1. **User Interaction**:
   - File: `app/(dashboard)/email/contacts/page.tsx`
   - User clicks "Add Contact" button
   - Opens dialog: `<AddEmailContactDialog />` from `components/add-email-contact-dialog.tsx`

2. **Form Rendering**:
   - Component uses React Hook Form:
     ```typescript
     const form = useForm({
       resolver: zodResolver(contactSchema)
     })
     ```
   - Schema defined inline or in `lib/schemas/contact-schema.ts` (if it exists)

3. **Form Submission**:
   - User fills in:
     - Email: john@example.com
     - Name: John Doe
     - Audience: Newsletter
   - Clicks "Save"
   - Form calls:
     ```typescript
     const onSubmit = async (data) => {
       const formData = new FormData()
       formData.append('email', data.email)
       formData.append('name', data.name)
       formData.append('audience_id', data.audienceId)
       
       const result = await createContact(formData)
     }
     ```

4. **Server Action Execution**:
   - File: `app/actions.ts`
   - Function: `createContact(formData: FormData)`
   - Extracts data:
     ```typescript
     const email = formData.get('email') as string
     const name = formData.get('name') as string
     ```
   - Validates:
     ```typescript
     if (!email?.includes('@')) {
       return { error: "Invalid email" }
     }
     ```

5. **Database Query**:
   - Creates Supabase client:
     ```typescript
     const supabase = createSupabaseAdminClient()
     ```
   - Client defined in: `utils/supabase/server.ts`
   - Inserts data:
     ```typescript
     const { data, error } = await supabase
       .from('contacts')
       .insert({ email, name, audience_id })
     ```

6. **Database Processing**:
   - Supabase sends SQL to PostgreSQL:
     ```sql
     INSERT INTO contacts (email, name, audience_id, created_at)
     VALUES ('john@example.com', 'John Doe', '...', NOW())
     RETURNING *;
     ```
   - Database checks constraints (unique email, foreign key audience_id)
   - Row Level Security policy checked (if enabled)

7. **Response Handling**:
   - Server Action returns:
     ```typescript
     if (error) return { error: error.message }
     
     revalidatePath('/email/contacts')  // Clear cache
     return { success: "Contact created!" }
     ```

8. **Client Update**:
   - Component receives result:
     ```typescript
     if (result.error) {
       toast.error(result.error)
     } else {
       toast.success(result.success)
       closeDialog()
       // Table auto-refreshes due to revalidatePath
     }
     ```

9. **UI Update**:
   - Table component re-renders with new data
   - New contact appears in list
   - User sees success toast

#### Data Flow Visualization

```
Browser                    Next.js Server              Supabase
  │                              │                         │
  ├─ User clicks button          │                         │
  │                              │                         │
  ├─ Call createContact() ──────>│                         │
  │                              │                         │
  │                              ├─ Validate input         │
  │                              │                         │
  │                              ├─ INSERT query ─────────>│
  │                              │                         │
  │                              │                         ├─ Check RLS
  │                              │                         │
  │                              │                         ├─ Insert row
  │                              │                         │
  │                              │<─── Return success ─────┤
  │                              │                         │
  │<──── Return { success } ─────┤                         │
  │                              │                         │
  ├─ Show toast notification     │                         │
  │                              │                         │
  ├─ Refresh table               │                         │
  │                              │                         │
```

#### Component Hierarchy Example

```
app/(dashboard)/email/contacts/page.tsx
  └─ <ContactsTable />  (components/contacts-table.tsx)
      ├─ <DataTable />  (TanStack Table wrapper)
      │   ├─ <TableHeader />
      │   │   └─ <TableHead /> × N columns
      │   │
      │   ├─ <TableBody />
      │   │   └─ <TableRow /> × N contacts
      │   │       └─ <TableCell /> × N columns
      │   │           ├─ Contact data (email, name)
      │   │           └─ <DropdownMenu />  (actions)
      │   │               ├─ Edit
      │   │               ├─ Delete
      │   │               └─ Unsubscribe
      │   │
      │   └─ <TableFooter />  (pagination)
      │
      ├─ <AddContactDialog />  (add new contact)
      │   └─ <ContactForm />
      │       ├─ <Input name="email" />
      │       ├─ <Input name="name" />
      │       ├─ <Select name="audience_id" />
      │       └─ <Button type="submit" />
      │
      └─ <ImportContactsDialog />
          └─ <FileUploader />
              └─ <Input type="file" accept=".csv,.xlsx" />
```

#### Shared Utilities

**Theme Management**:
```
components/theme-provider.tsx
  ↓ (wraps entire app)
app/layout.tsx
  ↓ (theme available everywhere)
components/top-navbar.tsx
  └─ <ThemeToggle />  (switch light/dark)
```

**Authentication Flow**:
```
User visits /dashboard
  ↓
utils/supabase/middleware.ts
  ↓ (checks session)
  Valid? → Continue
  Invalid? → Redirect to /login
  ↓
app/(dashboard)/layout.tsx
  ↓ (calls getUser())
lib/auth.actions.ts
  └─ getUser()
      ↓ (fetches user + profile)
      Returns { id, email, role, company_id }
  ↓
components/dashboard-shell.tsx
  └─ Renders sidebar with user info
```

---

## 12. Project Setup Instructions

### Prerequisites
- Node.js 20+ and npm
- Supabase account
- Resend account (for email sending)
- Vercel account (for deployment)

### Local Setup

1. **Clone Repository**:
   ```bash
   git clone <repository-url>
   cd marketing_ai_automation
   ```

2. **Install Dependencies**:
   ```bash
   npm install
   ```

3. **Create Supabase Project**:
   - Go to https://supabase.com
   - Create new project
   - Copy Project URL and Anon Key

4. **Run Migrations**:
   ```bash
   # Install Supabase CLI
   npm install -g supabase
   
   # Link to your project
   supabase link --project-ref <your-project-id>
   
   # Apply migrations
   supabase db push
   ```

5. **Configure Environment Variables**:
   Create `.env.local`:
   ```bash
   # Copy from .env.example
   cp .env .env.local
   
   # Fill in your credentials
   # See section 9 for full list of variables
   ```

6. **Run Development Server**:
   ```bash
   npm run dev
   ```
   
   Open http://localhost:3000

7. **Initial Setup**:
   - Navigate to http://localhost:3000
   - You'll be redirected to /login
   - Click "Setup Company" (first time only)
   - Fill in company details and admin credentials
   - You'll be logged in automatically

### Production Deployment

1. **Push to GitHub**:
   ```bash
   git add .
   git commit -m "Initial commit"
   git push origin main
   ```

2. **Deploy to Vercel**:
   - Go to https://vercel.com
   - Import your GitHub repository
   - Configure environment variables (copy from .env.local)
   - Deploy

3. **Configure Custom Domain** (optional):
   - In Vercel dashboard: Settings → Domains
   - Add your custom domain
   - Update DNS records

4. **Verify Deployment**:
   - Visit your deployed URL
   - Test login, contact creation, email sending

---

## Summary

This Marketing AI Automation platform is a **full-stack multi-channel marketing solution** built with modern technologies. It provides comprehensive tools for managing email, WhatsApp, SMS, and Instagram campaigns with features like contact management, template creation, campaign scheduling, and analytics.

**Strengths**:
- Modern tech stack (Next.js 14+, React 19, TypeScript)
- Clean component architecture
- Multi-channel support (4 platforms)
- Feature flag system for easy customization
- Responsive design

**Areas for Improvement**:
- Security (RLS policies, unsubscribe tokens, rate limiting)
- Performance (pagination, caching, database indexes)
- Code organization (reduce duplication, split large files)
- Testing (add unit tests, integration tests)
- Documentation (inline comments, API docs)
- Monitoring (error tracking, analytics, uptime monitoring)

**Recommended Next Steps**:
1. **Critical**: Fix RLS policies to prevent cross-company data access
2. **High Priority**: Add pagination to prevent browser crashes with large datasets
3. **Medium Priority**: Implement unsubscribe tokens for security
4. **Low Priority**: Add UI improvements (empty states, loading skeletons)

**Overall Assessment**: This is a well-structured MVP with solid foundations. With the security and performance improvements outlined above, it can scale to support thousands of users and millions of contacts.
