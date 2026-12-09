export function variantName(productName: string, storageGb?: number | null) {
  return storageGb ? productName.replace(/\s+\d+\s*GB$/i, ` ${storageGb}GB`) : productName;
}

export function storageLabel(gb: number) {
  return gb >= 1024 && gb % 1024 === 0 ? `${gb / 1024} TB` : `${gb} GB`;
}

export function configurationLabel(ram?: number | null, storage?: number | null) {
  return [ram ? `${ram} GB RAM` : "", storage ? storageLabel(storage) : ""].filter(Boolean).join(" · ") || "Tiêu chuẩn";
}
