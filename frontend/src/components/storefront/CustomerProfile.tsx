import { useState, type FormEvent } from "react";
import {
  newPasswordError,
  normalizedPersonName,
  normalizedPhone,
  personNameError,
  shippingHints,
  validPhone,
} from "@/lib/shipping";

export interface CustomerProfileFields {
  fullName: string;
  email: string;
  phone: string;
  address?: string;
}

export default function CustomerProfile({ profile, onSave, onChangePassword, onClose, onLogout }: {
  profile: CustomerProfileFields;
  onSave: (details: CustomerProfileFields) => Promise<void>;
  onChangePassword?: (oldPassword: string, newPassword: string) => Promise<void>;
  onClose: () => void;
  onLogout: () => void;
}) {
  const [name, setName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone);
  const [address, setAddress] = useState(profile.address ?? "");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const [pwOpen, setPwOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwError, setPwError] = useState("");
  const [pwSaved, setPwSaved] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaved(false);
    setError("");
    const nameErr = personNameError(name);
    if (nameErr) {
      setError(nameErr);
      return;
    }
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
      await onSave({
        fullName: normalizedPersonName(name),
        email: profile.email,
        phone: phone.trim() ? normalizedPhone(phone) : "",
        address: address.trim(),
      });
      setName(normalizedPersonName(name));
      if (phone.trim()) setPhone(normalizedPhone(phone));
      setSaved(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể lưu hồ sơ.");
    } finally {
      setSaving(false);
    }
  };

  const submitPasswordChange = async (event: FormEvent) => {
    event.preventDefault();
    if (!onChangePassword) return;
    setPwError("");
    setPwSaved(false);
    if (!oldPassword) {
      setPwError("Vui lòng nhập mật khẩu hiện tại.");
      return;
    }
    const pwErr = newPasswordError(newPassword);
    if (pwErr) {
      setPwError(pwErr);
      return;
    }
    if (newPassword === oldPassword) {
      setPwError("Mật khẩu mới phải khác mật khẩu hiện tại.");
      return;
    }
    if (confirmPassword !== newPassword) {
      setPwError("Mật khẩu xác nhận không khớp với mật khẩu mới.");
      return;
    }
    setPwSaving(true);
    try {
      await onChangePassword(oldPassword, newPassword);
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwSaved(true);
    } catch (failure) {
      setPwError(failure instanceof Error ? failure.message : "Không thể đổi mật khẩu.");
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="store-glass-overlay fixed inset-0 z-50 flex items-center justify-center p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="profile-title" className="checkout-card store-glass-dialog max-h-[92dvh] w-full max-w-lg space-y-4 overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <h2 id="profile-title">Thông tin khách hàng</h2>
          <button type="button" aria-label="Đóng hồ sơ" onClick={onClose} className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/80 bg-white/60 text-sm text-slate-800 hover:bg-white">✕</button>
        </div>
        <form onSubmit={save} className="checkout-fields" noValidate>
          <label className="checkout-address">Email đăng nhập<input type="email" value={profile.email} readOnly /></label>
          <label>Họ và tên<input required minLength={2} maxLength={100} autoComplete="name" placeholder="Nguyễn Văn A" value={name} onChange={(event) => { setName(event.target.value); setSaved(false); }} /></label>
          <label>Số điện thoại<input type="tel" autoComplete="tel" placeholder="0988123456" value={phone} onChange={(event) => { setPhone(event.target.value); setSaved(false); }} /></label>
          <label className="checkout-address">Địa chỉ nhận hàng mặc định<textarea rows={2} maxLength={500} autoComplete="street-address" value={address} onChange={(event) => { setAddress(event.target.value); setSaved(false); }} /></label>
          {error && <p className="checkout-address checkout-field-error" role="alert">{error}</p>}
          {saved && <p className="checkout-address text-emerald-800" role="status">Đã lưu thông tin khách hàng.</p>}
          <button className="checkout-primary checkout-address" type="submit" disabled={saving}>{saving ? "Đang lưu…" : "Lưu thông tin"}</button>
        </form>

        {onChangePassword && (
          <div className="border-t border-slate-200/80 pt-3 space-y-3">
            <button
              type="button"
              onClick={() => { setPwOpen((prev) => !prev); setPwError(""); setPwSaved(false); }}
              className="text-xs font-extrabold text-emerald-800 hover:underline"
            >
              {pwOpen ? "Ẩn đổi mật khẩu" : "Đổi mật khẩu tài khoản"}
            </button>
            {pwOpen && (
              <form onSubmit={submitPasswordChange} className="checkout-fields" noValidate>
                <label className="checkout-address">
                  Mật khẩu hiện tại
                  <input
                    type="password"
                    required
                    maxLength={128}
                    autoComplete="current-password"
                    value={oldPassword}
                    onChange={(event) => { setOldPassword(event.target.value); setPwSaved(false); }}
                  />
                </label>
                <label>
                  Mật khẩu mới
                  <input
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    placeholder="Tối thiểu 8 ký tự"
                    value={newPassword}
                    onChange={(event) => { setNewPassword(event.target.value); setPwSaved(false); }}
                  />
                </label>
                <label>
                  Xác nhận mật khẩu mới
                  <input
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    placeholder="Nhập lại mật khẩu mới"
                    value={confirmPassword}
                    onChange={(event) => { setConfirmPassword(event.target.value); setPwSaved(false); }}
                  />
                </label>
                {pwError && <p className="checkout-address checkout-field-error" role="alert">{pwError}</p>}
                {pwSaved && <p className="checkout-address text-emerald-800" role="status">Đã cập nhật mật khẩu mới thành công.</p>}
                <button className="checkout-primary checkout-address" type="submit" disabled={pwSaving}>
                  {pwSaving ? "Đang cập nhật…" : "Cập nhật mật khẩu"}
                </button>
              </form>
            )}
          </div>
        )}

        <button type="button" className="store-text-button" onClick={onLogout}>Đăng xuất</button>
      </div>
    </div>
  );
}
