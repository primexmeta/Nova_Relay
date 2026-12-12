"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDebounce } from "use-debounce";
import { Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface CategorySearchProps {
    initialQuery?: string;
}

export function CategorySearch({ initialQuery = "" }: CategorySearchProps) {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    
    const [searchQuery, setSearchQuery] = useState(initialQuery);
    const [debouncedQuery] = useDebounce(searchQuery, 300);

    const createQueryString = useCallback((params: Record<string, string | number | null>) => {
        const newSearchParams = new URLSearchParams(searchParams?.toString());
        for (const [key, value] of Object.entries(params)) {
            if (value === null || value === "") {
                newSearchParams.delete(key);
            } else {
                newSearchParams.set(key, String(value));
            }
        }
        return newSearchParams.toString();
    }, [searchParams]);

    useEffect(() => {
        if (debouncedQuery !== initialQuery) {
            router.push(`${pathname}?${createQueryString({ query: debouncedQuery })}`);
        }
    }, [debouncedQuery, initialQuery, pathname, router, createQueryString]);

    const handleClear = () => {
        setSearchQuery("");
        router.push(pathname);
    };

    return (
        <div className="relative w-full max-w-sm">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
                placeholder="Search categories by name or description..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-9 h-10"
            />
            {searchQuery && (
                <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-1 top-1/2 transform -translate-y-1/2 h-8 w-8"
                    onClick={handleClear}
                >
                    <X className="h-4 w-4" />
                </Button>
            )}
        </div>
    );
}
