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
  recipient_name: "Nhập họ tên từ 2 đến 100 ký tự, chỉ gồm chữ cái (không chứa chữ số).",
  phone: "Nhập số di động Việt Nam hợp lệ (10 số đầu 03, 05, 07, 08, 09 hoặc +84).",
  email: "Nhập email đúng định dạng, ví dụ ten@gmail.com.",
  province: "Chọn tỉnh hoặc thành phố nhận hàng.",
  ward: "Nhập tên xã, phường hoặc đặc khu.",
  address: "Nhập số nhà, tên đường, thôn/xóm hoặc thông tin cụ thể để giao hàng.",
  location: "Vị trí không hợp lệ. Hãy lấy lại hoặc xóa vị trí.",
};

const EMAIL_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9._%+-]{0,62}[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;

export const normalizedPhone = (phone: string) => {
  const cleaned = phone.trim().replace(/[\s().-]/g, "");
  if (/^\+84[35789]\d{8}$/.test(cleaned)) return `0${cleaned.slice(3)}`;
  return cleaned;
};

export const validPhone = (phone: string) => /^0[35789]\d{8}$/.test(normalizedPhone(phone));

export const validEmail = (email: string) => {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 150) return false;
  const parts = trimmed.split("@");
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || !domain || local.length > 64 || domain.length > 253 || local.includes("..")) return false;
  return EMAIL_PATTERN.test(trimmed);
};

export const normalizedPersonName = (name: string) => name.trim().replace(/\s+/g, " ");

export function personNameError(name: string): string | null {
  const cleaned = normalizedPersonName(name);
  if (cleaned.length < 2 || cleaned.length > 100) {
    return "Họ và tên phải từ 2 đến 100 ký tự.";
  }
  if (/\p{N}/u.test(cleaned)) {
    return "Họ và tên không được chứa chữ số.";
  }
  if (!/^\p{L}(?:[\p{L}\s'’-]*\p{L})?$/u.test(cleaned) || /['’-]{2}/.test(cleaned)) {
    return "Họ và tên chỉ được chứa chữ cái và khoảng trắng.";
  }
  const letters = cleaned.match(/\p{L}/gu) ?? [];
  if (letters.length < 2) {
    return "Họ và tên phải có ít nhất 2 chữ cái.";
  }
  return null;
}

export const validPersonName = (name: string) => personNameError(name) === null;

export function newPasswordError(password: string): string | null {
  if (password.length < 8 || password.length > 128 || password.trim().length < 8) {
    return "Mật khẩu phải từ 8 đến 128 ký tự và không chỉ chứa khoảng trắng.";
  }
  return null;
}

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
