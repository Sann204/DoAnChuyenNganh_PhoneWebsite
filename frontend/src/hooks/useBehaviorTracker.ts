"use client";

import { useEffect, useRef, useCallback, useState } from "react";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";
const SESSION_STORAGE_KEY = "phone_store_session_id";

export type BehaviorEventType =
  | "SEARCH"
  | "VIEW_DETAIL"
  | "DWELL_30S"
  | "COMPARE"
  | "WISHLIST"
  | "ADD_TO_CART";

export function getOrCreateSessionId(): string {
  if (typeof window === "undefined") return "ssr_session_placeholder";
  let sessionId = localStorage.getItem(SESSION_STORAGE_KEY);
  if (!sessionId) {
    sessionId = `sess_${crypto.randomUUID().replace(/-/g, "")}`;
    localStorage.setItem(SESSION_STORAGE_KEY, sessionId);
  }
  return sessionId;
}

export function resetTrackingSession() {
  localStorage.removeItem(SESSION_STORAGE_KEY);
}

export function useBehaviorTracker(token?: string | null) {
  const trackEvent = useCallback(
    async (
      eventType: BehaviorEventType,
      productId?: number | null,
      metadata: Record<string, any> = {}
    ) => {
      try {
        const sessionId = getOrCreateSessionId();
        const payload = {
          session_id: sessionId,
          product_id: productId || null,
          event_type: eventType,
          event_metadata: {
            ...metadata,
            url_path: typeof window !== "undefined" ? window.location.pathname : "",
            client_timestamp: new Date().toISOString(),
          },
        };

        const response = await fetch(`${API_BASE_URL}/api/v1/events/track`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify(payload),
          keepalive: true,
        });

        if (response.ok && ["SEARCH", "ADD_TO_CART", "COMPARE", "WISHLIST", "DWELL_30S", "VIEW_DETAIL"].includes(eventType)) {
          window.dispatchEvent(new CustomEvent("ai-recommendations-refresh"));
        }
      } catch (error) {
        console.warn("[BehaviorTracker] Không thể gửi log hành vi:", error);
      }
    },
    [token]
  );

  return { trackEvent, getOrCreateSessionId };
}

export function useProductDwellTracker(
  productId: number,
  token?: string | null
) {
  const { trackEvent } = useBehaviorTracker(token);
  const accumulatedSecondsRef = useRef<number>(0);
  const hasFiredDwellRef = useRef<boolean>(false);
  const [dwellSeconds, setDwellSeconds] = useState<number>(0);
  const [hasFiredDwell, setHasFiredDwell] = useState<boolean>(false);

  useEffect(() => {
    if (!productId) return;

    accumulatedSecondsRef.current = 0;
    hasFiredDwellRef.current = false;
    setDwellSeconds(0);
    setHasFiredDwell(false);

    trackEvent("VIEW_DETAIL", productId, { source: document.referrer || "direct" });

    const intervalId = setInterval(() => {
      if (document.visibilityState === "visible" && !hasFiredDwellRef.current) {
        accumulatedSecondsRef.current += 1;
        setDwellSeconds(accumulatedSecondsRef.current);

        if (accumulatedSecondsRef.current >= 30) {
          hasFiredDwellRef.current = true;
          setHasFiredDwell(true);
          trackEvent("DWELL_30S", productId, {
            dwell_seconds: accumulatedSecondsRef.current,
          });
          clearInterval(intervalId);
        }
      }
    }, 1000);

    return () => clearInterval(intervalId);
  }, [productId, trackEvent]);

  return { dwellSeconds, hasFiredDwell };
}
