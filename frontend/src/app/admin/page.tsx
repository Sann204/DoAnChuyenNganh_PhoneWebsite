import AdminPortal from "@/components/admin/AdminPortal";
import { adminTabUrls, type AdminTab } from "@/components/admin/adminTabs";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab } = await searchParams;
  const activeTab = typeof tab === "string" && tab !== "business" && Object.hasOwn(adminTabUrls, tab) ? tab as AdminTab : "ai";
  return <AdminPortal activeTab={activeTab} />;
}
