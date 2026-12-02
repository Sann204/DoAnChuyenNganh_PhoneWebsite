import type { GalleryImage } from "@/components/product/gallery";

export default function GalleryFields({ images, onChange }: {
  images: GalleryImage[];
  onChange: (images: GalleryImage[]) => void;
}) {
  const update = (index: number, changes: Partial<GalleryImage>) =>
    onChange(images.map((image, position) => position === index ? { ...image, ...changes } : image));

  const reorder = (index: number, direction: number) => {
    const moved = [...images];
    const [image] = moved.splice(index, 1);
    moved.splice(index + direction, 0, image);
    onChange(moved);
  };

  return (
    <fieldset className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
      <legend className="px-1 text-sm font-bold">Thư viện ảnh phiên bản</legend>
      <p className="text-sm text-slate-600">Thêm tối đa 6 ảnh qua URL HTTPS. Ảnh đầu tiên là ảnh bìa.</p>
      {images.map((image, index) => <div key={index} className="grid items-end gap-2 border-t pt-2 sm:grid-cols-[1fr_160px_auto]">
        <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
          {index === 0 ? "URL ảnh bìa" : `URL ảnh ${index + 1}`}
          <span className="flex items-center gap-2">
            {image.url.startsWith("https://") && <img src={image.url} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-9 rounded border bg-slate-50 object-contain" />}
            <input type="text" inputMode="url" required value={image.url} onChange={(event) => update(index, { url: event.target.value })} maxLength={2048} placeholder="https://…" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1.5" />
          </span>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Chú thích ảnh
          <input value={image.label} onChange={(event) => update(index, { label: event.target.value })} maxLength={80} placeholder="Ví dụ mặt lưng" className="min-w-0 rounded-lg border border-slate-300 px-2 py-1.5" />
        </label>
        <div className="flex gap-1.5 text-sm">
          <button type="button" className="rounded-lg border px-2 py-1.5 disabled:opacity-40" disabled={index === 0} aria-label={`Đưa ảnh ${index + 1} lên`} onClick={() => reorder(index, -1)}>↑</button>
          <button type="button" className="rounded-lg border px-2 py-1.5 disabled:opacity-40" disabled={index === images.length - 1} aria-label={`Đưa ảnh ${index + 1} xuống`} onClick={() => reorder(index, 1)}>↓</button>
          <button type="button" className="rounded-lg px-2 py-1.5 text-rose-700" onClick={() => onChange(images.filter((_, position) => position !== index))}>Xóa</button>
        </div>
      </div>)}
      {images.length < 6 && <button type="button" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-900" onClick={() => onChange([...images, { url: "", label: "" }])}>Thêm ảnh</button>}
    </fieldset>
  );
}
