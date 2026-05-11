#!/bin/bash

# Vercel Build Script with Conditional Supabase Migration

echo "Starting Vercel build process..."

# Check if UPDATE_SUPABASE flag is set to true
if [ "$UPDATE_SUPABASE" = "true" ]; then
  echo "UPDATE_SUPABASE is enabled. Running Supabase migrations..."
  
  # Check if SUPABASE_DB_URL is set
  if [ -z "$SUPABASE_DB_URL" ]; then
    echo "Error: SUPABASE_DB_URL environment variable is not set"
    exit 1
  fi
  
  echo "Pushing migrations to Supabase using npx..."
  # Use 'yes' to automatically confirm migration prompts and --include-all to handle ordering
  yes | npx supabase@latest db push --db-url "$SUPABASE_DB_URL" --include-all
  
  if [ $? -eq 0 ]; then
    echo "✅ Supabase migrations completed successfully"
  else
    echo "❌ Supabase migration failed"
    exit 1
  fi
else
  echo "UPDATE_SUPABASE is not enabled. Skipping Supabase migrations..."
fi

echo "Building Next.js application..."
npm run build

echo "✅ Build completed successfully"
