"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Lịch",
    icon: (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </svg>
    ),
  },
  {
    href: "/dan-nhanh",
    label: "Dán nhanh",
    icon: (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
        <rect x="8" y="2" width="8" height="4" rx="1" />
        <path d="M9 12h6M9 16h4" />
      </svg>
    ),
  },
  {
    href: "/da-loc",
    label: "Đã lọc",
    icon: (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <polygon points="3 4 21 4 14 12.5 14 19 10 21 10 12.5 3 4" />
      </svg>
    ),
  },
  {
    href: "/nguon",
    label: "Nguồn",
    icon: (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="m22 7-10 6L2 7" />
      </svg>
    ),
  },
];

export interface AppShellProps {
  title: string;
  isDemo?: boolean;
  headerRight?: ReactNode;
  topBanner?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  title,
  isDemo = false,
  headerRight,
  topBanner,
  children,
}: AppShellProps) {
  const pathname = usePathname();

  return (
    <div className="flex h-dvh w-full max-w-full overflow-hidden bg-(--ban) text-(--chu)">
      {/* Desktop left icon rail — Variant D Olive (#4B5548), strictly 4 working items */}
      <aside
        aria-label="Điều hướng chính"
        className="hidden w-[4.5rem] shrink-0 flex-col items-center bg-(--thanh) pb-5 text-white md:flex"
      >
        <Link
          href="/"
          aria-label="UniFlow"
          className="flex h-20 w-full items-center justify-center text-xl font-bold tracking-tight text-white"
        >
          Uf
        </Link>

        <nav className="flex w-full flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex w-full flex-col items-center justify-center gap-1 py-3 text-[11px] font-medium transition-colors ${
                  active
                    ? "bg-black/25 text-white"
                    : "text-white/85 hover:bg-black/10 hover:text-white"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-(--ke) bg-(--giay) px-4 md:h-20 md:px-6">
          <div className="flex min-w-0 items-center gap-2.5 md:gap-3">
            <Link
              href="/"
              aria-label="UniFlow"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-(--thanh) text-xs font-bold text-white md:hidden"
            >
              Uf
            </Link>
            <h1 className="truncate text-xl font-bold tracking-tight text-(--chu) md:text-[1.75rem]">
              {title}
            </h1>
            {isDemo ? (
              <span
                role="status"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-dashed border-(--vien-nhap) bg-(--da) px-2.5 py-0.5 text-[11px] font-semibold text-(--vien-nhap) md:px-3 md:py-1 md:text-xs"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-(--vien-nhap)" />
                Dữ liệu giả lập
              </span>
            ) : null}
          </div>

          {headerRight ? (
            <div className="flex shrink-0 items-center gap-2 md:gap-3">
              {headerRight}
            </div>
          ) : null}
        </header>

        {topBanner ? <div className="shrink-0">{topBanner}</div> : null}

        <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden pb-16 md:pb-0">
          {children}
        </div>
      </div>

      {/* Mobile bottom navigation bar — zero horizontal overflow, full access to all 4 rail items */}
      <nav
        aria-label="Điều hướng điện thoại"
        className="fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-4 border-t border-white/15 bg-(--thanh) text-white md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                active ? "bg-black/25 text-white" : "text-white/85"
              }`}
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
