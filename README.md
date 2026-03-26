🚀 Marketing AI - Frontend Dashboard
A modern, scalable web application for managing email marketing campaigns. This dashboard allows users to manage audiences, create reusable email templates, and schedule personalized, staggered email campaigns.

✨ Core Features
Audience Management: Create distinct contact lists (audiences) to segment your marketing efforts.

Scalable Contact Tables: A master contact list and per-audience views with fast, server-side search, sorting, and pagination, capable of handling tens of thousands of records.

Versatile Contact Importer: A robust importer that accepts CSV and Excel files, automatically handles de-duplication based on email, and assigns contacts to the correct audience.

Full Template System: A dedicated section to create, view, edit, and delete reusable HTML email templates with a realistic, Gmail-style live preview.

Intelligent Campaign Scheduling: A "pre-flight check" system that analyzes your audience against a template to show how many contacts are new vs. already contacted, giving you the choice of who to send to.

Automated Unsubscribe Flow: A public, one-click unsubscribe page that automatically updates a contact's status to ensure compliance and maintain list hygiene.

🔧 Tech Stack & Architecture
This project is a modern Next.js 14 application built with the App Router.

Framework: Next.js (React)

Database: Supabase (PostgreSQL)

Styling: Tailwind CSS

Component Library: shadcn/ui

Data Tables: TanStack Table

Language: TypeScript

The architecture leverages Next.js Server Components for efficient data fetching and Server Actions for secure, server-side logic, providing a seamless and performant user experience.

🏁 Getting Started
To run this project locally, follow these steps:

1. Clone the Repository
git clone <your-repository-url>
cd marketing-ai

2. Install Dependencies
npm install

3. Set Up Environment Variables
Create a file named .env.local in the root of the project. Copy the contents of .env.example (if it exists) or use the template below and fill it with your credentials.

IMPORTANT: This file contains sensitive keys. It is already included in .gitignore and should never be committed to your repository.

# Supabase Credentials (from your Supabase project settings)
NEXT_PUBLIC_SUPABASE_URL=YOUR_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_KEY

# Resend API Key (from your Resend dashboard)
RESEND_API_KEY=YOUR_RESEND_API_KEY

# The email address to send campaigns from (must be from a verified domain in Resend)
FROM_EMAIL="Your Name <you@yourverifieddomain.com>"

# The public URL of this application (for unsubscribe links)
NEXT_PUBLIC_APP_URL=http://localhost:3000

4. Run the Development Server
npm run dev

The application will be available at http://localhost:3000.

⚙️ Backend Worker Connection
This frontend application is responsible for managing data and scheduling campaigns. The actual sending of emails is handled by a separate, dedicated Node.js application.

For the complete system to work, you must also set up and run the marketing-ai-worker project. Please refer to its README.md file for instructions.

🗺️ Future Roadmap
Analytics Dashboard: Build a visual dashboard to display the open and click-rate data collected from Resend Webhooks.

Bounce Handling: Create a webhook to automatically unsubscribe contacts whose emails bounce.

Deployment: Prepare the application for production deployment on Vercel.
