"use client";

import React, { useState } from "react";

interface ProductVisualProps {
  name: string;
  productType: "PHONE" | "ACCESSORY";
  brandName?: string;
  specs?: Record<string, any>;
  imageUrl?: string;
  size?: "sm" | "md" | "lg";
}

export default function ProductVisual({
  name,
  productType,
  brandName = "",
  specs = {},
  imageUrl,
  size = "md",
}: ProductVisualProps) {
  const lowerName = name.toLowerCase();
  const [failedImage, setFailedImage] = useState<string>();
  const isRealUrl =
    imageUrl && imageUrl !== failedImage &&
    (imageUrl.startsWith("https://") || imageUrl.startsWith("/") && !imageUrl.startsWith("//")) &&
    !imageUrl.includes("cdn.example.com");

  const heightClass =
    size === "lg" ? "h-72 sm:h-80" : size === "sm" ? "h-28" : "h-48";

  if (isRealUrl) {
    return (
      <div
        className={`store-photo relative flex w-full items-center justify-center overflow-hidden rounded-2xl bg-slate-50 ${heightClass}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={imageUrl} src={imageUrl}
          alt={name} loading={size === "lg" ? "eager" : "lazy"} referrerPolicy="no-referrer" onError={() => setFailedImage(imageUrl)}
          className="h-full w-full object-contain p-4 transition-transform duration-300 group-hover:scale-105"
        />
      </div>
    );
  }

  // Determine visual theme based on product
  const isIphonePro =
    lowerName.includes("iphone") && lowerName.includes("pro");
  const isIphoneStd = lowerName.includes("iphone") && !isIphonePro;
  const isSamsung =
    lowerName.includes("samsung") || lowerName.includes("galaxy") || lowerName.includes("s24");
  const isXiaomi = lowerName.includes("xiaomi");

  const accType = String(specs?.type || "").toLowerCase();
  const isCase =
    accType === "case" || lowerName.includes("ốp lưng") || lowerName.includes("bao da");
  const isGlass =
    accType === "screen_protector" || lowerName.includes("kính cường lực");
  const isCharger =
    accType === "charger" || lowerName.includes("sạc") || lowerName.includes("adapter");
  const isEarbuds =
    accType === "earbuds" ||
    lowerName.includes("tai nghe") ||
    lowerName.includes("airpods") ||
    lowerName.includes("buds");

  let gradientBg = "from-slate-100 via-slate-50 to-indigo-50/60";
  if (isIphonePro) gradientBg = "from-amber-50/80 via-stone-100 to-slate-100";
  else if (isIphoneStd) gradientBg = "from-blue-50 via-indigo-50/60 to-slate-50";
  else if (isSamsung) gradientBg = "from-slate-200/70 via-zinc-100 to-amber-50/40";
  else if (isXiaomi) gradientBg = "from-zinc-200/70 via-slate-100 to-red-50/40";
  else if (isCharger) gradientBg = "from-emerald-50/70 via-teal-50/40 to-slate-50";
  else if (isEarbuds) gradientBg = "from-purple-50/70 via-indigo-50/40 to-slate-50";

  const scaleClass =
    size === "lg" ? "scale-125" : size === "sm" ? "scale-75" : "scale-100";

  return (
    <div
      className={`store-illustration relative flex w-full items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br ${gradientBg} ${heightClass} select-none`}
    >
      {/* Subtle decorative glow */}
      <div className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full bg-white/60 blur-xl" />
      <div className="pointer-events-none absolute -bottom-6 -left-6 h-28 w-28 rounded-full bg-indigo-200/20 blur-xl" />

      {/* Brand pill */}
      {brandName && size !== "sm" && (
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-700 shadow-sm backdrop-blur">
          {brandName}
        </span>
      )}

      {/* Device / Accessory SVG Illustration */}
      <div
        className={`transition-transform duration-300 group-hover:scale-105 ${scaleClass}`}
      >
        {productType === "PHONE" ? (
          isSamsung ? (
            /* Samsung S-Ultra sharp titanium rectangular phone + S-Pen */
            <div className="relative flex items-end gap-2">
              <div className="relative h-36 w-20 rounded-md border-[2.5px] border-zinc-700 bg-gradient-to-br from-zinc-700 via-zinc-800 to-zinc-900 p-1.5 shadow-xl">
                {/* Punch hole */}
                <div className="mx-auto h-1 w-1 rounded-full bg-zinc-400" />
                {/* Quad camera rings hint on back/corner */}
                <div className="mt-2 grid grid-cols-2 gap-1 w-8">
                  <div className="h-3 w-3 rounded-full border border-amber-300/80 bg-zinc-950" />
                  <div className="h-2.5 w-2.5 rounded-full border border-zinc-500 bg-zinc-950 self-center" />
                  <div className="h-3 w-3 rounded-full border border-amber-300/80 bg-zinc-950" />
                  <div className="h-2.5 w-2.5 rounded-full border border-rose-400/70 bg-zinc-950 self-center" />
                </div>
                <div className="mt-1 h-3 w-3 rounded-full border border-amber-300/80 bg-zinc-950" />
                <div className="absolute bottom-2 left-0 right-0 text-center text-[8px] font-black tracking-widest text-zinc-300">
                  GALAXY AI
                </div>
              </div>
              {/* S-Pen stylus */}
              <div className="h-28 w-1.5 rounded-t-full rounded-b-sm bg-gradient-to-b from-amber-400 via-zinc-700 to-zinc-900 shadow-md" />
            </div>
          ) : isXiaomi ? (
            /* Xiaomi Ultra with iconic circular Leica camera island */
            <div className="relative h-36 w-20 rounded-2xl border-[2.5px] border-zinc-700 bg-gradient-to-b from-zinc-800 to-zinc-950 p-1.5 shadow-xl flex flex-col items-center">
              <div className="mt-1 flex h-14 w-14 items-center justify-center rounded-full border-2 border-amber-400/80 bg-zinc-900 shadow-inner">
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="h-3 w-3 rounded-full bg-zinc-950 ring-1 ring-zinc-600" />
                  <div className="h-3 w-3 rounded-full bg-zinc-950 ring-1 ring-zinc-600" />
                  <div className="h-3 w-3 rounded-full bg-zinc-950 ring-1 ring-zinc-600" />
                  <div className="flex h-3 w-3 items-center justify-center rounded-full bg-red-600 text-[5px] font-bold text-white">
                    L
                  </div>
                </div>
              </div>
              <div className="mt-auto mb-1.5 text-[7px] font-bold tracking-widest text-zinc-400">
                LEICA
              </div>
            </div>
          ) : (
            /* iPhone 16 Pro Max / iPhone 16 */
            <div
              className={`relative h-36 w-20 rounded-[18px] border-[2.5px] ${
                isIphonePro
                  ? "border-stone-500 bg-gradient-to-br from-stone-300 via-stone-400 to-stone-500"
                  : "border-indigo-400 bg-gradient-to-br from-blue-400 via-indigo-500 to-indigo-600"
              } p-1.5 shadow-xl`}
            >
              {/* Camera Plateau */}
              <div
                className={`h-11 w-11 rounded-xl ${
                  isIphonePro ? "bg-stone-400/90" : "bg-indigo-400/80"
                } p-1 shadow-inner border border-white/40`}
              >
                <div className="grid grid-cols-2 gap-1">
                  <div className="h-3.5 w-3.5 rounded-full border border-stone-200 bg-zinc-900" />
                  {isIphonePro ? (
                    <div className="h-3.5 w-3.5 rounded-full border border-stone-200 bg-zinc-900 mt-2" />
                  ) : (
                    <div className="h-2 w-2 rounded-full bg-amber-100 self-center justify-self-center" />
                  )}
                  <div className="h-3.5 w-3.5 rounded-full border border-stone-200 bg-zinc-900" />
                </div>
              </div>
              {/* MagSafe Ring subtle hint */}
              <div className="mx-auto mt-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/40">
                <div className="h-2 w-2 rounded-full bg-white/70" />
              </div>
              <div className="absolute bottom-2 left-0 right-0 text-center text-[7px] font-extrabold uppercase tracking-wider text-white/90">
                {isIphonePro ? "Pro Max" : "iPhone 16"}
              </div>
            </div>
          )
        ) : isCase ? (
          /* MagSafe / Rugged Case */
          <div className="relative flex h-34 w-20 flex-col items-center justify-between rounded-[18px] border-2 border-indigo-400/70 bg-white/80 p-2 shadow-lg backdrop-blur">
            <div className="self-start h-8 w-8 rounded-lg border-2 border-slate-300 bg-slate-100/80" />
            <div className="flex h-11 w-11 flex-col items-center justify-center rounded-full border-[2.5px] border-indigo-500">
              <div className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
            </div>
            <div className="h-3 w-0.5 rounded-full bg-indigo-500" />
            <span className="text-[7px] font-bold uppercase tracking-wider text-slate-500">
              MagSafe
            </span>
          </div>
        ) : isGlass ? (
          /* 3D Tempered Glass */
          <div className="relative h-34 w-20">
            <div className="absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-[16px] border border-slate-300 bg-slate-200/70" />
            <div className="relative flex h-34 w-20 flex-col items-center justify-between rounded-[16px] border-2 border-sky-400 bg-gradient-to-tr from-sky-100/80 via-white/90 to-sky-50/90 p-2 shadow-lg backdrop-blur">
              <div className="h-1 w-6 rounded-full bg-slate-700" />
              <div className="rounded-md bg-sky-500/15 px-2 py-1 text-[10px] font-black text-sky-700 border border-sky-300">
                9H 3D
              </div>
              <span className="text-[7px] font-bold uppercase text-sky-700">
                Glass Shield
              </span>
            </div>
          </div>
        ) : isCharger ? (
          /* GaN Fast Charger Adapter */
          <div className="flex flex-col items-center">
            <div className="flex gap-3">
              <div className="h-4 w-1.5 rounded-t bg-slate-400" />
              <div className="h-4 w-1.5 rounded-t bg-slate-400" />
            </div>
            <div className="flex h-24 w-20 flex-col items-center justify-between rounded-2xl border-2 border-slate-700 bg-gradient-to-b from-slate-800 to-slate-950 p-2.5 text-white shadow-xl">
              <div className="flex w-full justify-center gap-1.5">
                <div className="h-1.5 w-4 rounded-full bg-amber-400" />
                {specs?.wattage >= 60 && (
                  <div className="h-1.5 w-4 rounded-full bg-amber-400" />
                )}
              </div>
              <div className="text-center">
                <div className="text-sm font-black text-emerald-400">
                  {specs?.wattage ? `${specs.wattage}W` : "GaN"}
                </div>
                <div className="text-[7px] font-semibold uppercase tracking-wider text-slate-300">
                  Fast PD
                </div>
              </div>
              <div className="text-[7px] font-bold text-slate-400">USB-C</div>
            </div>
          </div>
        ) : isEarbuds ? (
          /* Wireless ANC Earbuds & Charging Case */
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex gap-3">
              <div className="h-6 w-5 rounded-t-full rounded-b-md border border-slate-300 bg-white shadow-sm flex items-center justify-center">
                <div className="h-1.5 w-1.5 rounded-full bg-slate-800" />
              </div>
              <div className="h-6 w-5 rounded-t-full rounded-b-md border border-slate-300 bg-white shadow-sm flex items-center justify-center">
                <div className="h-1.5 w-1.5 rounded-full bg-slate-800" />
              </div>
            </div>
            <div className="flex h-16 w-22 flex-col items-center justify-between rounded-[20px] border-2 border-slate-200 bg-gradient-to-b from-white to-slate-100 px-5 py-2 shadow-lg">
              <div className="h-0.5 w-12 bg-slate-200" />
              <div className="h-2 w-2 rounded-full bg-emerald-400 shadow-sm" />
              <span className="text-[7px] font-bold uppercase tracking-widest text-slate-400">
                ANC PRO
              </span>
            </div>
          </div>
        ) : (
          /* Generic Accessory */
          <div className="flex h-24 w-24 items-center justify-center rounded-2xl border border-indigo-200 bg-white shadow-md">
            <span className="text-xs font-extrabold text-indigo-600">
              ACCESSORY
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

