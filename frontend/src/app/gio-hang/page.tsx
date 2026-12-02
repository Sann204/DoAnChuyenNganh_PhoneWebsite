import CustomerStorefront from "@/components/storefront/CustomerStorefront";

export const metadata = { title: "Giỏ hàng | PhoneStore" };

export default function CartPage() {
  return <CustomerStorefront initialView="CART" />;
}
