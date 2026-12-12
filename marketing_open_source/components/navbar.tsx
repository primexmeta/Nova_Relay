"use client"

import Image from "next/image"
import Link from "next/link"

export function Navbar() {
  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex h-16 items-center justify-center w-full px-4">
        {/* Centered Logo and Company Name */}
        <Link href="/" className="flex items-center gap-3">
          <Image
            src="/PRIM PNG.svg"
            alt="Company Logo"
            width={56}
            height={56}
            className="h-14 w-14"
          />
          <span className="text-xl font-bold">Marketing AI</span>
        </Link>
      </div>
    </header>
  )
}
