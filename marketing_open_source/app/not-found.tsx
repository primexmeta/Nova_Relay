"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Home, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/mode-toggle";

export default function NotFound() {
  const router = useRouter();
  return (
    <div className="min-h-screen flex items-center justify-center bg-background relative overflow-hidden">
      <ModeToggle className="fixed top-4 right-4 z-20" />
      {/* Animated gradient background orbs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 rounded-full bg-primary/10 blur-3xl animate-pulse" />
        <div className="absolute top-1/2 -right-40 w-80 h-80 rounded-full bg-[#25D366]/10 blur-3xl animate-pulse [animation-delay:1s]" />
        <div className="absolute -bottom-20 left-1/3 w-72 h-72 rounded-full bg-[#25D366]/10 blur-3xl animate-pulse [animation-delay:2s]" />
      </div>

      {/* Grid pattern overlay */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.03]"
        style={{
          backgroundImage:
            "linear-gradient(var(--foreground) 1px, transparent 1px), linear-gradient(90deg, var(--foreground) 1px, transparent 1px)",
          backgroundSize: "60px 60px",
        }}
      />

      <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-lg">
        {/* Icon */}
        <div className="mb-6 relative">
          <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-primary/20 to-[#25D366]/20 flex items-center justify-center border border-border/50 shadow-lg backdrop-blur-sm">
            <SearchX className="w-10 h-10 text-primary" strokeWidth={1.5} />
          </div>
          <div className="absolute -inset-1 rounded-2xl bg-gradient-to-br from-primary/20 to-[#25D366]/20 blur-lg -z-10" />
        </div>

        {/* 404 number */}
        <h1 className="text-8xl sm:text-9xl font-extrabold tracking-tighter bg-gradient-to-br from-primary via-[#25D366] to-[#25D366] bg-clip-text text-transparent select-none leading-none">
          404
        </h1>

        {/* Message */}
        <h2 className="mt-4 text-xl sm:text-2xl font-semibold text-foreground">
          Page not found
        </h2>
        <p className="mt-2 text-muted-foreground text-sm sm:text-base max-w-sm leading-relaxed">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
          Let&apos;s get you back on track.
        </p>

        {/* Actions */}
        <div className="mt-8 flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <Button asChild size="lg" className="gap-2">
            <Link href="/">
              <Home className="w-4 h-4" />
              Back to Home
            </Link>
          </Button>
          <Button
            variant="outline"
            size="lg"
            className="gap-2"
            onClick={() => router.back()}
          >
            <ArrowLeft className="w-4 h-4" />
            Go Back
          </Button>
        </div>

        {/* Subtle divider + help text */}
        <div className="mt-10 pt-6 border-t border-border/50 w-full">
          <p className="text-xs text-muted-foreground">
            If you believe this is an error, please contact support.
          </p>
        </div>
      </div>
    </div>
  );
}
