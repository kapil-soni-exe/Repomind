"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, FolderGit2, KeyRound } from "lucide-react";

const NAV_ITEMS = [
  { label: "Repositories", href: "/repos", icon: FolderGit2 },
  { label: "Usage", href: "/usage", icon: BarChart3 },
  { label: "API Keys", href: "/settings/api-keys", icon: KeyRound },
] as const;

interface DashboardNavProps {
  orientation?: "vertical" | "horizontal";
}

export function DashboardNav({
  orientation = "vertical",
}: DashboardNavProps) {
  const pathname = usePathname();

  if (orientation === "horizontal") {
    return (
      <nav aria-label="Primary" className="flex items-center gap-1">
        {NAV_ITEMS.map(({ label, href, icon: Icon }) => {
          const isActive =
            pathname === href || pathname.startsWith(`${href}/`);

          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={`inline-flex items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap ${
                isActive
                  ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-subtle)]"
                  : "border border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Icon
                aria-hidden="true"
                className={`h-3.5 w-3.5 ${
                  isActive
                    ? "text-[var(--accent-text)]"
                    : "text-[var(--ink-muted)]"
                }`}
              />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="Primary" className="space-y-1">
      {NAV_ITEMS.map(({ label, href, icon: Icon }) => {
        const isActive = pathname === href || pathname.startsWith(`${href}/`);

        return (
          <Link
            key={href}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={`flex items-center gap-2.5 rounded-[var(--radius-sm)] border px-2.5 py-2 text-[13px] font-medium transition-colors duration-150 ${
              isActive
                ? "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-primary)]"
                : "border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--ink-primary)]"
            }`}
          >
            <Icon
              aria-hidden="true"
              className={`h-4 w-4 shrink-0 ${
                isActive
                  ? "text-[var(--accent-text)]"
                  : "text-[var(--ink-muted)]"
              }`}
            />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
