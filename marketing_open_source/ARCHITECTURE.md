# Architecture Summary

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        User Browser                          │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         React Client Components                       │  │
│  │  - Forms, Tables, Dialogs, Navigation                │  │
│  │  - UI State Management (useState, useTransition)     │  │
│  └──────────────────────────────────────────────────────┘  │
└───────────────────────┬─────────────────────────────────────┘
                        │ HTTP/HTTPS
                        ▼
┌─────────────────────────────────────────────────────────────┐
│                    Next.js Server (Vercel)                   │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         Server Components                             │  │
│  │  - Data Fetching, HTML Rendering                     │  │
│  └──────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         Server Actions (API Layer)                    │  │
│  │  - Business Logic, Validation                        │  │
│  │  - CRUD Operations, Campaign Scheduling              │  │
│  └──────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         Middleware                                    │  │
│  │  - Authentication Check                              │  │
│  │  - Session Refresh                                   │  │
│  └──────────────────────────────────────────────────────┘  │
└───────────────────────┬─────────────────────────────────────┘
                        │ PostgreSQL Wire Protocol
                        ▼
┌─────────────────────────────────────────────────────────────┐
│              Supabase (Backend-as-a-Service)                 │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         PostgreSQL Database                           │  │
│  │  - Contacts, Campaigns, Templates, Logs              │  │
│  │  - Row Level Security (RLS)                          │  │
│  └──────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         Authentication (Supabase Auth)                │  │
│  │  - JWT-based sessions                                │  │
│  │  - User management                                   │  │
│  └──────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         Storage (Supabase Storage)                    │  │
│  │  - User uploads, CSV files                           │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│                    External Services                         │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  Resend (Email Service)                              │  │
│  │  - Email sending & tracking                          │  │
│  │  - Webhooks for events (open, click, bounce)        │  │
│  └──────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  WhatsApp Backend API                                │  │
│  │  - wabackend.primexmeta.com                          │  │
│  │  - QR auth, message sending, inbox                   │  │
│  └──────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  Vercel Blob Storage                                 │  │
│  │  - Media uploads (images, videos, documents)        │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

## Technology Stack

### Frontend
- **Framework**: Next.js 16 (App Router)
- **UI Library**: React 19
- **Language**: TypeScript 5
- **Styling**: Tailwind CSS 4
- **Component Library**: Radix UI + shadcn/ui
- **Forms**: React Hook Form + Zod
- **Tables**: TanStack Table
- **Rich Text**: TinyMCE
- **Icons**: Lucide React
- **Notifications**: Sonner

### Backend
- **Runtime**: Next.js Server Components & Server Actions
- **Database**: PostgreSQL 16 (Supabase)
- **Authentication**: Supabase Auth (JWT)
- **File Storage**: Vercel Blob
- **Email Service**: Resend
- **Deployment**: Vercel (Serverless)

### External Integrations
- WhatsApp API (custom backend)
- SMS Gateway (to be integrated)
- Instagram API (to be integrated)

## Application Flow

### User Request Flow

```
1. User Action (Click Button)
   ↓
2. Client Component Event Handler
   ↓
3. Call Server Action
   ↓
4. Next.js Server Receives Request
   ↓
5. Middleware Validates Session
   ↓
6. Server Action Executes
   ↓
7. Query/Update Database via Supabase
   ↓
8. Database Checks RLS Policies
   ↓
9. Return Response
   ↓
10. Client Updates UI
```

### Authentication Flow

```
1. User visits protected route (/dashboard)
   ↓
2. Middleware intercepts request
   ↓
3. Check for valid session cookie
   ↓
4. If no session → Redirect to /login
   ↓
5. If session exists → Refresh if expired
   ↓
6. Continue to requested page
   ↓
7. Server Component fetches user profile
   ↓
8. Render page with user data
```

### Campaign Sending Flow

```
1. User creates campaign (audience + template)
   ↓
2. Server Action validates inputs
   ↓
3. Create campaign record (status: 'draft')
   ↓
4. User schedules campaign
   ↓
5. Create email_sending_log entries for each contact
   ↓
6. Set status to 'scheduled'
   ↓
7. External worker polls for pending logs
   ↓
8. Worker sends emails via Resend API
   ↓
9. Update sending_log status: 'sent' or 'failed'
   ↓
10. Resend sends webhooks for events (open, click)
    ↓
11. Webhook handler updates analytics_events
    ↓
12. User views campaign analytics
```

## Database Schema Overview

### Core Tables

**Marketing Channels**:
- `audiences` - Grouping for contacts (e.g., "Newsletter Subscribers")
- `contacts` - Email contact database
- `templates` - Email templates with HTML
- `campaigns` - Email campaigns
- `email_sending_log` - Individual email sends
- `analytics_events` - Email engagement tracking

**WhatsApp Module**:
- `whatsapp_audience` - WhatsApp lead storage
- `whatsapp_templates` - WhatsApp message templates
- `whatsapp_campaigns` - WhatsApp campaigns
- `whatsapp_sending_log` - WhatsApp delivery tracking
- `whatsapp_inbox_messages` - Inbox for received messages
- `whatsapp_groups` - WhatsApp group sync
- `whatsapp_api_settings` - API configuration
- `whatsapp_settings` - Rate limiting config

**SMS Module** (similar structure):
- `sms_audiences`, `sms_contacts`, `sms_templates`, `sms_campaigns`, `sms_sending_log`, `sms_settings`

**Instagram Module** (similar structure):
- `instagram_audiences`, `instagram_contacts`, `instagram_templates`, `instagram_campaigns`

**System Configuration**:
- `company_settings` - Multi-tenant company data
- `users_profile` - Extended user profiles with roles

### Key Relationships

```
audiences (1) ──────> (N) contacts
audiences (1) ──────> (N) campaigns
templates (1) ──────> (N) campaigns (nullable)
campaigns (1) ──────> (N) email_sending_log
contacts (1) ───────> (N) email_sending_log
campaigns (1) ──────> (N) analytics_events
```

## Security Architecture

### Authentication
- **Method**: JWT-based sessions (Supabase Auth)
- **Storage**: HTTP-only cookies (secure, not accessible via JavaScript)
- **Session Management**: Auto-refresh via middleware
- **Password Hashing**: Bcrypt (managed by Supabase)

### Authorization
- **RBAC**: Role-based access control (admin, manager, staff)
- **RLS**: Row Level Security on database (currently misconfigured - allows all access)
- **Multi-Tenancy**: Via company_id (not enforced in current RLS policies)

### Data Protection
- **Encryption at Rest**: AES-256 (Supabase default)
- **Encryption in Transit**: TLS 1.3
- **Environment Variables**: Sensitive keys in .env (should use secrets manager)
- **CSRF**: Partial protection via Next.js (origin check needed)

### Known Security Issues
1. **RLS policies allow cross-company access** (Critical)
2. **Service role key used everywhere** (bypasses RLS)
3. **Unsubscribe links not token-protected** (anyone can unsubscribe anyone)
4. **No rate limiting** (vulnerable to abuse)
5. **HTML templates not sanitized** (XSS risk)

## Scalability Considerations

### Current Limits
- **Contacts per Audience**: No pagination (will crash browser at ~10,000+)
- **Concurrent Campaigns**: No queue system (blocking operations)
- **Database Connections**: Service role key uses single connection pool
- **File Uploads**: No size limits (storage exhaustion risk)

### Scaling Strategy
1. **Horizontal Scaling**: Vercel handles Next.js scaling automatically
2. **Database Scaling**: Supabase managed (can upgrade plan)
3. **Caching**: Add Redis for frequently accessed data
4. **Queue System**: Add BullMQ or AWS SQS for async jobs
5. **CDN**: Vercel Edge Network for static assets
6. **Database Optimization**: 
   - Add missing indexes
   - Partition large tables (email_sending_log by date)
   - Archive old data to cold storage

### Performance Optimizations Needed
- Implement pagination (cursor-based for best performance)
- Add database indexes on frequently queried columns
- Enable Next.js cache() for Server Components
- Lazy load heavy components (TinyMCE)
- Optimize images with Next.js Image component
- Add connection pooling (Supabase Bouncer)

## Module Architecture

### Email Marketing Module
```
app/(dashboard)/email/
├── contacts/           # Contact management
├── audiences/          # Audience segmentation
├── templates/          # Email template builder
├── campaigns/          # Campaign composer & scheduler
├── inboxx/            # Email inbox (receiving)
└── settings/          # Email settings

Server Actions: app/actions.ts
Components: components/email-*.tsx
```

### WhatsApp Module
```
app/(dashboard)/whatsapp/
├── /                  # Default view (contacts/audiences)
├── audiences/         # Audience management
├── templates/         # WhatsApp templates (text + media)
├── campaigns/         # Campaign scheduling
├── inbox/            # Message inbox
├── groups/           # Group sync
└── settings/         # WhatsApp settings

Server Actions: app/whatsapp-actions.ts
Components: components/whatsapp-*.tsx
```

### SMS Module
(Similar structure to WhatsApp)

### Instagram Module
(Similar structure to WhatsApp)

### Common Patterns Across Modules
1. **Audience Management**: Segmenting contacts
2. **Template System**: Reusable message templates with placeholders
3. **Campaign Composer**: Select audience, template, configure timing
4. **Sending Logs**: Track individual message delivery
5. **Rate Limiting**: Prevent API abuse/bans
6. **Inbox**: Receive and manage incoming messages

## Feature Flags

Controls which modules are enabled per deployment.

```typescript
// Environment variables
IS_EMAIL_ENABLED=true
IS_WHATSAPP_ENABLED=true
IS_SMS_ENABLED=false
IS_INSTAGRAM_ENABLED=false

// app/actions/featureFlags.ts
export function getFeatureFlags() {
  return {
    email: process.env.IS_EMAIL_ENABLED === 'true',
    whatsapp: process.env.IS_WHATSAPP_ENABLED === 'true',
    sms: process.env.IS_SMS_ENABLED === 'true',
    instagram: process.env.IS_INSTAGRAM_ENABLED === 'true',
  }
}

// Dashboard automatically shows/hides modules based on flags
```

## Deployment Architecture

### Development
```
Local Machine
  ↓ npm run dev
Next.js Dev Server (http://localhost:3000)
  ↓
Supabase Cloud (development project)
```

### Production
```
GitHub Repository
  ↓ git push
Vercel (CI/CD)
  ↓ Automatic deployment
Vercel Edge Network
  ↓
User Browser
  ↓
Supabase Cloud (production project)
```

**Deployment Process**:
1. Push code to GitHub
2. Vercel detects commit
3. Runs `bash scripts/vercel-build.sh`
4. Builds Next.js app
5. Deploys to Edge Network
6. Routes traffic to new deployment
7. Old deployment remains for rollback

## API Architecture

### Internal API (Server Actions)

**Pattern**: RPC-style (Remote Procedure Call)

```typescript
// Server Action (runs on server)
export async function createContact(formData: FormData) {
  // Validation, database query, return result
}

// Client Component (calls server)
const result = await createContact(formData)
```

**Benefits**:
- Type-safe (TypeScript end-to-end)
- No need for REST endpoints
- Automatic serialization
- Built-in error handling

**Drawbacks**:
- Tightly coupled to Next.js
- No external API access (need REST endpoints for mobile apps, etc.)

### External API Integrations

**Resend (Email)**:
```
POST https://api.resend.com/emails
Authorization: Bearer <api-key>
Body: { from, to, subject, html }
```

**WhatsApp Backend**:
```
POST https://wabackend.primexmeta.com/auth/qr
POST https://wabackend.primexmeta.com/messages/send
GET https://wabackend.primexmeta.com/inbox
```

**Vercel Blob (File Upload)**:
```typescript
import { put } from '@vercel/blob'
const blob = await put(filename, file, { access: 'public' })
// Returns: { url: 'https://blob.vercel-storage.com/...' }
```

## Data Flow Examples

### Creating a Contact
```
User fills form
  ↓
Client: Form submission handler
  ↓
Client: Call createContact(formData)
  ↓
Network: HTTP POST to Next.js server
  ↓
Server: Server Action receives formData
  ↓
Server: Validate email format
  ↓
Server: Query Supabase (INSERT INTO contacts)
  ↓
Database: Check unique constraint
  ↓
Database: Apply RLS policies
  ↓
Database: Insert row, return result
  ↓
Server: Return { success: "..." } or { error: "..." }
  ↓
Network: HTTP response to client
  ↓
Client: Display toast notification
  ↓
Client: Refresh table (revalidatePath)
```

### Sending an Email Campaign
```
User schedules campaign
  ↓
Server Action: Create campaign record
  ↓
Server Action: Fetch audience contacts (WHERE subscription_status='subscribed')
  ↓
Server Action: Create email_sending_log entries (status='pending')
  ↓
External Worker: Poll database for pending logs
  ↓
Worker: For each pending log:
  ↓
  Worker: Fetch contact & template
  ↓
  Worker: Personalize template (replace {{placeholders}})
  ↓
  Worker: Call Resend API to send email
  ↓
  Worker: Update log status to 'sent' or 'failed'
  ↓
  Worker: Wait random delay (delay_min to delay_max minutes)
  ↓
  Worker: Continue to next contact
  ↓
Resend: Detects email opened
  ↓
Resend: POST webhook to /api/webhooks/resend
  ↓
Webhook Handler: Insert into analytics_events (type='open')
  ↓
User: Views campaign analytics
  ↓
Server Component: Fetch analytics_events for campaign
  ↓
Client: Display charts (open rate, click rate, etc.)
```

## Summary

This is a **multi-channel marketing automation platform** built on a modern, serverless stack:

- **Frontend**: Next.js + React (Server/Client Components)
- **Backend**: Next.js Server Actions + Supabase
- **Database**: PostgreSQL with Row Level Security
- **Deployment**: Vercel (Serverless Edge)

**Key Strengths**:
- Modern architecture (App Router, Server Components)
- Type-safe end-to-end (TypeScript)
- Modular design (easy to add/remove modules)
- Feature flags for easy customization

**Key Weaknesses**:
- Security issues (RLS misconfiguration, no rate limiting)
- Performance issues (no pagination, missing indexes)
- No test coverage
- Limited observability (no error tracking, APM)

**Recommended Next Steps**:
1. Fix security vulnerabilities (RLS policies, unsubscribe tokens)
2. Add pagination to prevent crashes with large datasets
3. Implement proper error tracking (Sentry)
4. Add comprehensive test suite
5. Optimize database queries and add missing indexes

For detailed information, see `TECHNICAL_DOCUMENTATION.md`.
