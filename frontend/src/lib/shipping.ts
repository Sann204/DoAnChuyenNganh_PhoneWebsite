export type DeliveryLocation = {
  latitude: number;
  longitude: number;
  accuracy_m?: number;
};

export type ShippingFields = {
  recipient_name: string;
  phone: string;
  email: string;
  province: string;
  ward: string;
  address: string;
};

export type ShippingDraft = ShippingFields & { location: DeliveryLocation | null };
export type ShippingErrors = Partial<Record<keyof ShippingDraft, string>>;

export const shippingHints: Record<keyof ShippingDraft, string> = {
  recipient_name: "Nhập tên người nhận từ 2 đến 100 ký tự.",
  phone: "Nhập số điện thoại Việt Nam gồm 10 chữ số bắt đầu bằng 0, hoặc +84 và 9 chữ số.",
  email: "Nhập email hợp lệ, ví dụ ten@gmail.com.",
  province: "Chọn tỉnh hoặc thành phố nhận hàng.",
  ward: "Nhập tên xã, phường hoặc đặc khu.",
  address: "Nhập số nhà, tên đường, thôn/xóm hoặc thông tin cụ thể để giao hàng.",
  location: "Vị trí không hợp lệ. Hãy lấy lại hoặc xóa vị trí.",
};

export const normalizedPhone = (phone: string) => phone.trim().replace(/[ -]/g, "");
export const validPhone = (phone: string) => /^(0\d{9}|\+84\d{9})$/.test(normalizedPhone(phone));
export const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

// Tên địa phương cấp tỉnh theo Quyết định 19/2025/QĐ-TTg.
export const deliveryProvinces = [
  "An Giang", "Bắc Ninh", "Cà Mau", "Cần Thơ", "Cao Bằng", "Đà Nẵng", "Đắk Lắk",
  "Điện Biên", "Đồng Nai", "Đồng Tháp", "Gia Lai", "Hà Nội", "Hà Tĩnh", "Hải Phòng",
  "Hồ Chí Minh", "Huế", "Hưng Yên", "Khánh Hòa", "Lai Châu", "Lâm Đồng", "Lạng Sơn",
  "Lào Cai", "Nghệ An", "Ninh Bình", "Phú Thọ", "Quảng Ngãi", "Quảng Ninh", "Quảng Trị",
  "Sơn La", "Tây Ninh", "Thái Nguyên", "Thanh Hóa", "Tuyên Quang", "Vĩnh Long",
];

export function addressFromProfile(savedAddress: string) {
  const parts = savedAddress.split(",").map((part) => part.trim()).filter(Boolean);
  const last = parts.at(-1)?.replace(/^(?:tỉnh\s+|thành phố\s+|tp\.?\s*)/i, "").toLocaleLowerCase("vi");
  const province = deliveryProvinces.find((name) => name.toLocaleLowerCase("vi") === last);
  if (!province || parts.length < 2) return { address: savedAddress, province: "", ward: "" };
  parts.pop();
  const ward = parts.length > 1 && /^(?:xã|phường|đặc khu)\s/i.test(parts.at(-1) ?? "") ? parts.pop() ?? "" : "";
  return { address: parts.join(", "), province, ward };
}

export function shippingDraft(
  { fullName, phone, address }: { fullName?: string; phone?: string | null; address?: string | null } = {},
): ShippingDraft {
  return { recipient_name: fullName ?? "", phone: phone ?? "", email: "", ...addressFromProfile(address ?? ""), location: null };
}

export function formatShippingAddress(address?: Partial<Pick<ShippingFields, "address" | "ward" | "province">> | null) {
  return [address?.address, address?.ward, address?.province].filter(Boolean).join(", ");
}

export function deliveryMapUrl({ latitude, longitude }: DeliveryLocation) {
  return `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: `${latitude},${longitude}` })}`;
}
