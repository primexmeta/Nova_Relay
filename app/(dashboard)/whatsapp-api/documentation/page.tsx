"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Code, Lock, MessageSquare, Users, Send, CheckCircle, ListFilter } from "lucide-react"

export default function WhatsAppApiDocsPage() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">WhatsApp API Documentation</h1>
        <p className="text-muted-foreground mt-2">
          Complete API reference for integrating WhatsApp messaging into your applications
        </p>
      </div>

      {/* Base URL */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Base URL</CardTitle>
        </CardHeader>
        <CardContent>
          <code className="text-sm bg-muted px-3 py-2 rounded block">
            {process.env.NEXT_PUBLIC_WHATSAPP_API_URL || "http://localhost:3001"}
          </code>
        </CardContent>
      </Card>

      {/* API Endpoints */}
      <Tabs defaultValue="auth" className="space-y-4">
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="auth" className="gap-2">
            <Lock className="h-4 w-4" />
            Auth
          </TabsTrigger>
          <TabsTrigger value="message" className="gap-2">
            <MessageSquare className="h-4 w-4" />
            Message
          </TabsTrigger>
          <TabsTrigger value="groups" className="gap-2">
            <Users className="h-4 w-4" />
            Groups
          </TabsTrigger>
          <TabsTrigger value="group-send" className="gap-2">
            <Send className="h-4 w-4" />
            Group Send
          </TabsTrigger>
          <TabsTrigger value="validate" className="gap-2">
            <CheckCircle className="h-4 w-4" />
            Validate
          </TabsTrigger>
          <TabsTrigger value="audience" className="gap-2">
            <ListFilter className="h-4 w-4" />
            Audience
          </TabsTrigger>
        </TabsList>

        {/* 1. Authentication API */}
        <TabsContent value="auth" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Lock className="h-5 w-5" />
                  Authentication API
                </CardTitle>
                <Badge>POST</Badge>
              </div>
              <CardDescription>
                Authenticate with your credentials to receive a JWT token
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Endpoint */}
              <div>
                <h4 className="font-semibold mb-2">Endpoint</h4>
                <code className="text-sm bg-muted px-3 py-2 rounded block">
                  POST /v1/auth
                </code>
              </div>

              {/* Request */}
              <div>
                <h4 className="font-semibold mb-2">Request Body</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`{
  "phone_number": "+1234567890",
  "phone_secret": "your_phone_secret"
}`}
                </pre>
              </div>

              {/* Response Success */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Response <Badge variant="default" className="bg-green-500">200 Success</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expires_in": "30m",
  "token_type": "Bearer"
}`}
                </pre>
              </div>

              {/* Response Error */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Error Response <Badge variant="destructive">401 Unauthorized</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`{
  "success": false,
  "error": "Invalid credentials"
}`}
                </pre>
              </div>

              {/* cURL Example */}
              <div>
                <h4 className="font-semibold mb-2">cURL Example</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`curl -X POST ${process.env.NEXT_PUBLIC_WHATSAPP_API_URL || "http://localhost:3001"}/v1/auth \\
  -H "Content-Type: application/json" \\
  -d '{
    "phone_number": "+1234567890",
    "phone_secret": "your_phone_secret"
  }'`}
                </pre>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. Send Message API */}
        <TabsContent value="message" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5" />
                  Send Message API
                </CardTitle>
                <Badge>POST</Badge>
              </div>
              <CardDescription>
                Send a WhatsApp message to a phone number
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Endpoint */}
              <div>
                <h4 className="font-semibold mb-2">Endpoint</h4>
                <code className="text-sm bg-muted px-3 py-2 rounded block">
                  POST /v1/message
                </code>
              </div>

              {/* Headers */}
              <div>
                <h4 className="font-semibold mb-2">Headers</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`Authorization: Bearer <token>
Content-Type: application/json`}
                </pre>
              </div>

              {/* Request */}
              <div>
                <h4 className="font-semibold mb-2">Request Body</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`{
  "phone_number": "+1234567890",
  "message": "Hello World!",
  "media_url": "https://example.com/image.jpg" // Optional
}`}
                </pre>
              </div>

              {/* Response Success */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Response <Badge variant="default" className="bg-green-500">200 Success</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`{
  "success": true,
  "messageId": "uuid-here",
  "status": "pending",
  "timestamp": "2026-01-19T10:30:00.000Z"
}`}
                </pre>
              </div>

              {/* cURL Example */}
              <div>
                <h4 className="font-semibold mb-2">cURL Example</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`curl -X POST ${process.env.NEXT_PUBLIC_WHATSAPP_API_URL || "http://localhost:3001"}/v1/message \\
  -H "Authorization: Bearer YOUR_TOKEN_HERE" \\
  -H "Content-Type: application/json" \\
  -d '{
    "phone_number": "+1234567890",
    "message": "Hello World!",
    "media_url": "https://example.com/image.jpg"
  }'`}
                </pre>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. List Groups API */}
        <TabsContent value="groups" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  List Groups API
                </CardTitle>
                <Badge variant="secondary">GET</Badge>
              </div>
              <CardDescription>
                Fetch all WhatsApp groups
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Endpoint */}
              <div>
                <h4 className="font-semibold mb-2">Endpoint</h4>
                <code className="text-sm bg-muted px-3 py-2 rounded block">
                  GET /v1/groups
                </code>
              </div>

              {/* Headers */}
              <div>
                <h4 className="font-semibold mb-2">Headers</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`Authorization: Bearer <token>`}
                </pre>
              </div>

              {/* Response Success */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Response <Badge variant="default" className="bg-green-500">200 Success</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`{
  "success": true,
  "count": 5,
  "groups": [
    {
      "id": "123456789@g.us",
      "name": "Project Team"
    },
    {
      "id": "987654321@g.us",
      "name": "Family Group"
    }
  ]
}`}
                </pre>
              </div>

              {/* cURL Example */}
              <div>
                <h4 className="font-semibold mb-2">cURL Example</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`curl -X GET ${process.env.NEXT_PUBLIC_WHATSAPP_API_URL || "http://localhost:3001"}/v1/groups \\
  -H "Authorization: Bearer YOUR_TOKEN_HERE"`}
                </pre>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. Send Group Message API */}
        <TabsContent value="group-send" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Send className="h-5 w-5" />
                  Send Group Message API
                </CardTitle>
                <Badge>POST</Badge>
              </div>
              <CardDescription>
                Send a message to a WhatsApp group
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Endpoint */}
              <div>
                <h4 className="font-semibold mb-2">Endpoint</h4>
                <code className="text-sm bg-muted px-3 py-2 rounded block">
                  POST /v1/groups/send
                </code>
              </div>

              {/* Headers */}
              <div>
                <h4 className="font-semibold mb-2">Headers</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`Authorization: Bearer <token>
Content-Type: application/json`}
                </pre>
              </div>

              {/* Request */}
              <div>
                <h4 className="font-semibold mb-2">Request Body</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`{
  "group_id": "123456789@g.us",
  "message": "Hello team!",
  "media_url": "https://example.com/document.pdf" // Optional
}`}
                </pre>
              </div>

              {/* Response Success */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Response <Badge variant="default" className="bg-green-500">200 Success</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`{
  "success": true,
  "messageId": "ABC123XYZ",
  "timestamp": 1705587600,
  "groupName": "Project Team"
}`}
                </pre>
              </div>

              {/* Response Error */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Error Response <Badge variant="destructive">400 Bad Request</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`{
  "error": "The provided ID is not a group"
}`}
                </pre>
              </div>

              {/* cURL Example */}
              <div>
                <h4 className="font-semibold mb-2">cURL Example</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`curl -X POST ${process.env.NEXT_PUBLIC_WHATSAPP_API_URL || "http://localhost:3001"}/v1/groups/send \\
  -H "Authorization: Bearer YOUR_TOKEN_HERE" \\
  -H "Content-Type: application/json" \\
  -d '{
    "group_id": "123456789@g.us",
    "message": "Hello team!",
    "media_url": "https://example.com/document.pdf"
  }'`}
                </pre>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. Validate WhatsApp Number API */}
        <TabsContent value="validate" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <CheckCircle className="h-5 w-5" />
                  Validate WhatsApp Number API
                </CardTitle>
                <Badge>POST</Badge>
              </div>
              <CardDescription>
                Checks if a phone number is registered on WhatsApp
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Endpoint */}
              <div>
                <h4 className="font-semibold mb-2">Endpoint</h4>
                <code className="text-sm bg-muted px-3 py-2 rounded block">
                  POST /v1/validate-number
                </code>
              </div>

              {/* Headers */}
              <div>
                <h4 className="font-semibold mb-2">Headers</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`Authorization: Bearer <token>
Content-Type: application/json`}
                </pre>
              </div>

              {/* Request */}
              <div>
                <h4 className="font-semibold mb-2">Request Body</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`{
  "phone_number": "+1234567890"
}`}
                </pre>
              </div>

              {/* Response Success - Valid WhatsApp Number */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Response - Valid WhatsApp Number <Badge variant="default" className="bg-green-500">200 Success</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`{
  "success": true,
  "isWhatsAppNumber": true,
  "phone_number": "+1234567890",
  "whatsapp_id": "1234567890@c.us",
  "message": "Number is registered on WhatsApp"
}`}
                </pre>
              </div>

              {/* Response Success - Invalid/Not WhatsApp Number */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Response - Invalid/Not WhatsApp Number <Badge variant="default" className="bg-green-500">200 Success</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`{
  "success": true,
  "isWhatsAppNumber": false,
  "phone_number": "+1234567890",
  "message": "Number is not registered on WhatsApp"
}`}
                </pre>
              </div>

              {/* Response Error - Missing phone_number */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Error Response - Missing phone_number <Badge variant="destructive">400 Bad Request</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`{
  "error": "phone_number is required"
}`}
                </pre>
              </div>

              {/* Response Error - Service Unavailable */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Error Response - Service Unavailable <Badge variant="destructive">503 Service Unavailable</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`{
  "error": "WhatsApp client is not initialized"
}`}
                </pre>
              </div>

              {/* Response Error - Server Error */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Error Response - Server Error <Badge variant="destructive">500 Server Error</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`{
  "error": "Failed to validate number",
  "details": "Error message details"
}`}
                </pre>
              </div>

              {/* Use Case */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h4 className="font-semibold mb-2">Use Case</h4>
                <p className="text-sm text-muted-foreground">
                  Validate phone numbers before sending messages to avoid errors and improve deliverability.
                </p>
              </div>

              {/* cURL Example */}
              <div>
                <h4 className="font-semibold mb-2">cURL Example</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
                  {`curl -X POST ${process.env.NEXT_PUBLIC_WHATSAPP_API_URL || "http://localhost:3001"}/v1/validate-number \\
  -H "Authorization: Bearer YOUR_TOKEN_HERE" \\
  -H "Content-Type: application/json" \\
  -d '{
    "phone_number": "+1234567890"
  }'`}
                </pre>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 6. Get All Audiences API */}
        <TabsContent value="audience" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <ListFilter className="h-5 w-5" />
                  Get All Audiences API
                </CardTitle>
                <Badge variant="secondary">GET</Badge>
              </div>
              <CardDescription>
                Retrieves all audiences from the WhatsApp audiences database
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Endpoint */}
              <div>
                <h4 className="font-semibold mb-2">Endpoint</h4>
                <code className="text-sm bg-muted px-3 py-2 rounded block">
                  GET /v1/audience
                </code>
              </div>

              {/* Headers */}
              <div>
                <h4 className="font-semibold mb-2">Headers</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
{`Authorization: Bearer <token>`}
                </pre>
              </div>

              {/* Request Note */}
              <div>
                <h4 className="font-semibold mb-2">Request</h4>
                <p className="text-sm text-muted-foreground">No request body required</p>
              </div>

              {/* Response Success */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Response <Badge variant="default" className="bg-green-500">200 Success</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
{`{
  "success": true,
  "count": 3,
  "audiences": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "Premium Customers",
      "description": "High-value customers for exclusive offers"
    },
    {
      "id": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      "name": "New Subscribers",
      "description": "Recently joined users"
    },
    {
      "id": "7ba7b810-9dad-11d1-80b4-00c04fd430c9",
      "name": "Weekly Newsletter",
      "description": null
    }
  ]
}`}
                </pre>
              </div>

              {/* Response Error - Unauthorized */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Error Response - Unauthorized <Badge variant="destructive">401 Unauthorized</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
{`{
  "error": "Authentication required"
}`}
                </pre>
              </div>

              {/* Response Error - Server Error */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Error Response - Server Error <Badge variant="destructive">500 Server Error</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
{`{
  "error": "Failed to fetch audiences",
  "details": "Error message details"
}`}
                </pre>
              </div>

              {/* Use Case */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h4 className="font-semibold mb-2">Use Case</h4>
                <p className="text-sm text-muted-foreground">
                  Retrieve all available audience groups for targeted messaging campaigns.
                </p>
              </div>

              {/* cURL Example */}
              <div>
                <h4 className="font-semibold mb-2">cURL Example</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
{`curl -X GET ${process.env.NEXT_PUBLIC_WHATSAPP_API_URL || "http://localhost:3001"}/v1/audience \\
  -H "Authorization: Bearer YOUR_TOKEN_HERE"`}
                </pre>
              </div>
            </CardContent>
          </Card>

          {/* 7. Upload Contacts to Audience API */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Upload Contacts to Audience API
                </CardTitle>
                <Badge>POST</Badge>
              </div>
              <CardDescription>
                Uploads multiple contacts to a specific audience group
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Endpoint */}
              <div>
                <h4 className="font-semibold mb-2">Endpoint</h4>
                <code className="text-sm bg-muted px-3 py-2 rounded block">
                  POST /v1/audience/upload-contacts
                </code>
              </div>

              {/* Headers */}
              <div>
                <h4 className="font-semibold mb-2">Headers</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
{`Authorization: Bearer <token>
Content-Type: application/json`}
                </pre>
              </div>

              {/* Request */}
              <div>
                <h4 className="font-semibold mb-2">Request Body</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
{`{
  "audiences": {
    "id": "a58780e7-b12f-4d21-98d4-110fc99b87c3"
  },
  "contacts": [
    {
      "phone_number": "+1234567890",
      "name": "John Doe",
      "company_name": "Acme Corp"
    },
    {
      "phone_number": "+9876543210",
      "name": "Jane Smith",
      "company_name": "Tech Solutions"
    },
    {
      "phone_number": "+5555555555",
      "name": "Bob Johnson"
    }
  ]
}`}
                </pre>
              </div>

              {/* Response Success */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Response - Full Success <Badge variant="default" className="bg-green-500">200 Success</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
{`{
  "success": true,
  "total": 3,
  "uploaded": 3,
  "failed": 0,
  "contacts": [
    {
      "id": "123e4567-e89b-12d3-a456-426614174000",
      "phone_number": "+1234567890",
      "name": "John Doe",
      "company_name": "Acme Corp",
      "status": "new",
      "subscription_status": "subscribed",
      "audience_id": "a58780e7-b12f-4d21-98d4-110fc99b87c3",
      "source": "api_upload",
      "custom_fields": null,
      "created_at": "2026-01-19T10:30:00.000Z"
    }
  ],
  "errors": []
}`}
                </pre>
              </div>

              {/* Response Partial Success */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Response - Partial Success <Badge variant="default" className="bg-green-500">200 Success</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
{`{
  "success": true,
  "total": 3,
  "uploaded": 2,
  "failed": 1,
  "contacts": [...],
  "errors": [
    {
      "contact": {
        "phone_number": "+1111111111",
        "name": "Failed Contact"
      },
      "error": "Failed to insert contact"
    }
  ]
}`}
                </pre>
              </div>

              {/* Response Error - Missing Fields */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Error Response - Missing Fields <Badge variant="destructive">400 Bad Request</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
{`{
  "error": "audiences.id is required"
}

or

{
  "error": "contacts array is required and must not be empty"
}

or

{
  "error": "All contacts must have phone_number"
}`}
                </pre>
              </div>

              {/* Response Error - Server Error */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  Error Response - Server Error <Badge variant="destructive">500 Server Error</Badge>
                </h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
{`{
  "error": "Failed to upload contacts",
  "details": "Error message details"
}`}
                </pre>
              </div>

              {/* Important Notes */}
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                <h4 className="font-semibold mb-2">Important Notes</h4>
                <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
                  <li><code className="text-xs bg-muted px-1 py-0.5 rounded">phone_number</code> is required for each contact</li>
                  <li><code className="text-xs bg-muted px-1 py-0.5 rounded">name</code> and <code className="text-xs bg-muted px-1 py-0.5 rounded">company_name</code> are optional</li>
                  <li>Contacts are automatically assigned status "new" and subscription_status "subscribed"</li>
                  <li>Source is set to "api_upload" for tracking</li>
                  <li>Duplicate phone numbers are rejected (unique constraint)</li>
                </ul>
              </div>

              {/* cURL Example */}
              <div>
                <h4 className="font-semibold mb-2">cURL Example</h4>
                <pre className="text-sm bg-muted p-4 rounded overflow-x-auto">
{`curl -X POST ${process.env.NEXT_PUBLIC_WHATSAPP_API_URL || "http://localhost:3001"}/v1/audience/upload-contacts \\
  -H "Authorization: Bearer YOUR_TOKEN_HERE" \\
  -H "Content-Type: application/json" \\
  -d '{
    "audiences": {
      "id": "a58780e7-b12f-4d21-98d4-110fc99b87c3"
    },
    "contacts": [
      {
        "phone_number": "+1234567890",
        "name": "John Doe",
        "company_name": "Acme Corp"
      }
    ]
  }'`}
                </pre>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Important Notes */}
      <Card className="border-amber-200 bg-amber-50/50">
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Code className="h-4 w-4" />
            Important Notes
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <ul className="list-disc list-inside space-y-1 text-muted-foreground">
            <li>Authentication tokens expire after 30 minutes</li>
            <li>All authenticated endpoints require the Bearer token in the Authorization header</li>
            <li>Phone numbers must include country code (e.g., +1234567890)</li>
            <li>Group IDs end with @g.us (e.g., 123456789@g.us)</li>
            <li>Media URLs must be publicly accessible</li>
            <li>Rate limiting applies to all endpoints</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
