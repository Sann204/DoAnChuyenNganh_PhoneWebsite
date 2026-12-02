import { useState, type FormEvent } from "react";
import { normalizedPhone, shippingHints, validPhone } from "@/components/storefront/CartCheckout";

export interface CustomerProfileFields {
  fullName: string;
  email: string;
  phone: string;
  address?: string;
}

export default function CustomerProfile({ profile, onSave, onClose, onLogout }: {
  profile: CustomerProfileFields;
  onSave: (details: CustomerProfileFields) => Promise<void>;
  onClose: () => void;
  onLogout: () => void;
}) {
  const [name, setName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone);
  const [address, setAddress] = useState(profile.address ?? "");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaved(false);
    setError("");
    if ((phone.trim() || address.trim()) && !validPhone(phone)) {
      setError(shippingHints.phone);
      return;
    }
    if (address.trim().length > 0 && address.trim().length < 8) {
      setError(shippingHints.address);
      return;
    }
    setSaving(true);
    try {
      await onSave({ fullName: name.trim(), email: profile.email, phone: normalizedPhone(phone), address: address.trim() });
      setSaved(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể lưu hồ sơ.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="profile-title" className="checkout-card max-h-[92dvh] w-full max-w-lg space-y-4 overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <h2 id="profile-title">Thông tin khách hàng</h2>
          <button type="button" aria-label="Đóng hồ sơ" onClick={onClose} className="rounded-lg bg-slate-100 px-3 py-1.5">✕</button>
        </div>
        <form onSubmit={save} className="checkout-fields">
          <label className="checkout-address">Email đăng nhập<input type="email" value={profile.email} readOnly /></label>
          <label>Họ và tên<input required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={(event) => { setName(event.target.value); setSaved(false); }} /></label>
          <label>Số điện thoại<input type="tel" autoComplete="tel" value={phone} onChange={(event) => { setPhone(event.target.value); setSaved(false); }} /></label>
          <label className="checkout-address">Địa chỉ nhận hàng mặc định<textarea rows={2} maxLength={500} autoComplete="street-address" value={address} onChange={(event) => { setAddress(event.target.value); setSaved(false); }} /></label>
          {error && <p className="checkout-address checkout-field-error" role="alert">{error}</p>}
          {saved && <p className="checkout-address text-emerald-800" role="status">Đã lưu thông tin khách hàng.</p>}
          <button className="checkout-primary checkout-address" type="submit" disabled={saving}>{saving ? "Đang lưu…" : "Lưu thông tin"}</button>
        </form>
        <button type="button" className="store-text-button" onClick={onLogout}>Đăng xuất</button>
      </div>
    </div>
  );
}
