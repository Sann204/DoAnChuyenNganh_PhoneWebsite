"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef } from "react";
import { adminTabUrls, type AdminTab } from "./adminTabs";

const tabs: { id: AdminTab; label: string }[] = [
  { id: "ai", label: "Trung tâm AI" },
  { id: "orders", label: "Đơn hàng" },
  { id: "products", label: "Sản phẩm & kho" },
  { id: "users", label: "Người dùng" },
  { id: "vouchers", label: "Mã giảm giá" },
  { id: "reviews", label: "Đánh giá" },
  { id: "business", label: "Kinh doanh" },
];

interface HeaderProps {
  activeTab?: AdminTab;
  counts?: Partial<Record<AdminTab, number>>;
  onRetrain?: () => void;
  retraining?: boolean;
  account?: { name: string; email: string; onLogout: () => void };
}

export default function AdminHeader({ activeTab, counts, onRetrain, retraining, account }: HeaderProps) {
  const navigation = useRef<HTMLElement>(null);
  const profile = useRef<HTMLDetailsElement>(null);

  useLayoutEffect(() => {
    const menu = navigation.current;
    const selected = menu?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!menu || !selected) return;
    const revealSelected = () => {
      const bounds = menu.getBoundingClientRect();
      const link = selected.getBoundingClientRect();
      if (link.left < bounds.left || link.right > bounds.right) {
        menu.scrollLeft += link.left - bounds.left - (menu.clientWidth - link.width) / 2;
      }
    };
    revealSelected();
    const observer = new ResizeObserver(revealSelected);
    observer.observe(menu);
    return () => observer.disconnect();
  }, [activeTab, counts?.orders, counts?.products, counts?.users]);

  useEffect(() => {
    if (profile.current) profile.current.open = false;
  }, [activeTab]);

  useEffect(() => {
    function closeProfile(event: PointerEvent) {
      const panel = profile.current;
      if (panel?.open && event.target instanceof Node && !panel.contains(event.target)) panel.open = false;
    }
    document.addEventListener("pointerdown", closeProfile);
    return () => document.removeEventListener("pointerdown", closeProfile);
  }, []);

  return <header id="admin-header" className="sticky top-0 z-30 w-full shrink-0 bg-slate-950 text-white shadow-sm">
    {activeTab && activeTab !== "business" && <h1 className="sr-only">{tabs.find(tab => tab.id === activeTab)?.label}</h1>}
    <div className="mx-auto flex min-h-12 max-w-7xl items-center justify-between gap-2 px-3 sm:px-4">
      <div className="flex shrink-0 items-center gap-2">
        <span aria-hidden="true" className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-400 text-xs font-black tracking-tight text-slate-950">AD</span>
        <span className="text-base font-extrabold tracking-tight">PhoneStore</span>
        <span className="hidden border-l border-slate-700 pl-2 text-xs font-medium text-slate-300 sm:inline">Quản trị</span>
      </div>
      <div className="flex items-center gap-1 text-xs font-semibold sm:gap-3">
        {onRetrain && <button type="button" onClick={onRetrain} disabled={retraining}
          aria-label={retraining ? "Đang huấn luyện mô hình AI" : "Huấn luyện lại mô hình AI"}
          title="Huấn luyện lại mô hình AI"
          className="flex min-h-10 items-center gap-1.5 rounded-md px-2 text-slate-200 hover:bg-slate-800 disabled:opacity-60">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.4 7.5A7 7 0 0 1 18 7l2 3M4 14l2 3a7 7 0 0 0 11.6-.5"/></svg>
          <span className="hidden sm:inline">{retraining ? "Đang huấn luyện…" : "Huấn luyện AI"}</span>
          <span className="sm:hidden">AI</span>
        </button>}
        <Link href="/" className="flex min-h-10 items-center gap-1 rounded-md px-2 text-slate-200 hover:bg-slate-800">
          Cửa hàng <span aria-hidden="true">↗</span>
        </Link>
        {account && <details ref={profile} className="relative" onKeyDown={e => {
          if (e.key === "Escape" && e.currentTarget.open) {
            e.currentTarget.open = false;
            e.currentTarget.querySelector("summary")?.focus();
          }
        }} onBlur={e => {
          if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
        }}>
          <summary aria-label="Tài khoản quản trị" className="flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded-md px-2 hover:bg-slate-800 [&::-webkit-details-marker]:hidden">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="12" cy="8" r="3.5"/><path d="M5 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/></svg>
            <span className="hidden max-w-48 truncate md:inline">{account.name}</span><span aria-hidden="true" className="text-slate-400">▾</span>
          </summary>
          <div className="absolute right-0 top-full z-10 w-56 rounded-xl border border-slate-200 bg-white p-3 text-slate-900 shadow-lg">
            <p className="break-words font-bold">{account.name}</p><p className="mt-1 break-all font-normal text-slate-600">{account.email}</p>
            <button type="button" onClick={account.onLogout} className="mt-3 w-full rounded-lg bg-slate-100 px-3 py-2 text-left font-semibold hover:bg-slate-200">Đăng xuất</button>
          </div>
        </details>}
      </div>
    </div>
    {activeTab && <div className="border-b border-emerald-900 bg-[var(--admin-green)] text-emerald-50">
      <nav ref={navigation} aria-label="Điều hướng quản trị"
        className="mx-auto flex max-w-7xl gap-1 overflow-x-auto overscroll-x-contain px-2 [scrollbar-width:thin] sm:gap-0 lg:gap-1 lg:px-3">
        {tabs.map(({ id, label }) => <Link key={id} href={adminTabUrls[id]} aria-current={activeTab === id ? "page" : undefined}
          className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-[3px] px-2.5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-white sm:px-1.5 lg:px-4 ${activeTab === id ? "border-emerald-200 bg-emerald-900 text-white" : "border-transparent hover:bg-emerald-800 hover:text-white"}`}>
          {label}{counts?.[id] != null && <span className="rounded-full bg-emerald-100 px-1.5 text-[10px] tabular-nums text-emerald-900">{counts[id]}</span>}
        </Link>)}
      </nav>
    </div>}
  </header>;
}
