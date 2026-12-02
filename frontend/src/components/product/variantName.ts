export function variantName(productName: string, storageGb?: number | null) {
  return storageGb ? productName.replace(/\s+\d+\s*GB$/i, ` ${storageGb}GB`) : productName;
}
