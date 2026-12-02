export interface GalleryImage {
  url: string;
  label: string;
}

export interface VariantMedia {
  image_url?: string;
  gallery_images?: GalleryImage[];
}

export function variantGallery(variant?: VariantMedia | null): GalleryImage[] {
  if (!variant) return [];
  const gallery = variant.gallery_images || [];
  const cover = variant.image_url;
  const images = cover && !gallery.some((image) => image.url === cover)
    ? [{ url: cover, label: "Ảnh bìa" }, ...gallery]
    : gallery;
  return images.filter((image, index) => (
    image.url && !image.url.includes("cdn.example.com")
    && images.findIndex((entry) => entry.url === image.url) === index
  )).slice(0, 6);
}
