export const adminTabUrls = {
  "ai": "/admin",
  "orders": "/admin?tab=orders",
  "products": "/admin?tab=products",
  "users": "/admin?tab=users",
  "vouchers": "/admin?tab=vouchers",
  "reviews": "/admin?tab=reviews",
  "business": "/admin/kinh-doanh",
} as const;

export type AdminTab = keyof typeof adminTabUrls;
