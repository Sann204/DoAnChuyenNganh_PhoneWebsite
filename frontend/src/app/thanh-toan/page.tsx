import CustomerStorefront from "@/components/storefront/CustomerStorefront";

export const metadata = { title: "Thanh toán | PhoneStore" };

export default function DirectCheckoutPage() {
  return <CustomerStorefront initialView="BUY_NOW" />;
}
