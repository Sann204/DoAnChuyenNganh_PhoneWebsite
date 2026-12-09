"use client";

import { useEffect, useRef, useState } from "react";
import ProductVisual from "@/components/product/ProductVisual";
import type { GalleryImage } from "@/components/product/gallery";
import { useAutoCarousel } from "@/hooks/useAutoCarousel";

export default function ProductGallery({ images, name, productType, brandName, specs }: {
  images: GalleryImage[];
  name: string;
  productType: "PHONE" | "ACCESSORY";
  brandName?: string;
  specs: Record<string, unknown>;
}) {
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const zoomDialog = useRef<HTMLDialogElement>(null);
  const count = images.length;
  const carousel = useAutoCarousel(count, index, setIndex, 4500, expanded);
  const image = images[index] ?? images[0];
  const move = (offset: number) => setIndex((selected) => (selected + offset + count) % count);

  useEffect(() => {
    if (expanded && !zoomDialog.current?.open) zoomDialog.current?.showModal();
  }, [expanded]);

  const imageLabel = (item: GalleryImage, position: number) => item.label || `Góc nhìn ${position + 1}`;

  return (
    <div {...carousel.props} className="product-gallery" role="region" aria-label="Bộ ảnh sản phẩm">
      <div className="product-gallery-stage">
        <div className="product-gallery-main">
          {image ? <button type="button" className="block w-full text-left" aria-label="Phóng to ảnh sản phẩm" onClick={() => setExpanded(true)}>
            <div key={image.url} className="store-slide"><ProductVisual name={`${name} · ${imageLabel(image, index)}`} productType={productType} brandName={brandName} specs={specs} imageUrl={image.url} size="lg" /></div>
          </button> : <ProductVisual name={name} productType={productType} brandName={brandName} specs={specs} size="lg" />}
          {count > 1 && <>
            <button type="button" className="product-gallery-arrow previous" onClick={() => move(-1)} aria-label="Ảnh trước">‹</button>
            <button type="button" className="product-gallery-arrow next" onClick={() => move(1)} aria-label="Ảnh sau">›</button>
          </>}
        </div>
        {image && <div className="product-gallery-caption">
          <span aria-live={carousel.rotating ? "off" : "polite"}>{imageLabel(image, index)}</span>
          <div className="flex shrink-0 items-center gap-2">
            <span>{index + 1} / {count}</span>
            {count > 1 && <button className="store-rotation" type="button" data-rotation-control
              onClick={carousel.toggle} aria-label={carousel.playing ? "Tạm dừng bộ ảnh" : "Phát bộ ảnh"}>
              <span aria-hidden="true">{carousel.playing ? "Ⅱ" : "▶"}</span>
            </button>}
          </div>
        </div>}
      </div>
      {count > 1 && <div className="product-gallery-thumbs">
        {images.map((item, position) => <button type="button" key={item.url} aria-pressed={index === position}
          aria-label={`Ảnh ${position + 1}: ${imageLabel(item, position)}`} onClick={() => setIndex(position)}>
          <img alt="" src={item.url} loading="lazy" referrerPolicy="no-referrer" />
        </button>)}
      </div>}
      {expanded && image && (
        <dialog ref={zoomDialog} aria-label="Ảnh sản phẩm phóng to" className="store-glass-dialog product-gallery-zoom"
          onClose={() => setExpanded(false)} onKeyDown={(event) => {
            if (event.key === "ArrowRight") move(1);
            if (event.key === "ArrowLeft") move(-1);
          }}>
          <header><span>{imageLabel(image, index)} · {index + 1} / {count}</span><button type="button" aria-label="Đóng ảnh" onClick={() => zoomDialog.current?.close()}>✕</button></header>
          <div className="product-gallery-main">
            <img src={image.url} alt={`${name} · ${imageLabel(image, index)}`} referrerPolicy="no-referrer" />
            {count > 1 && <>
              <button type="button" className="product-gallery-arrow previous" onClick={() => move(-1)} aria-label="Ảnh trước">‹</button>
              <button type="button" className="product-gallery-arrow next" onClick={() => move(1)} aria-label="Ảnh sau">›</button>
            </>}
          </div>
        </dialog>
      )}
    </div>
  );
}
