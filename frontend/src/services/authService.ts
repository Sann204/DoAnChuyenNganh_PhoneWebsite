import { getOrCreateSessionId } from "@/hooks/useBehaviorTracker";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";

export async function syncGuestBehaviorAfterLogin(jwtAccessToken: string) {
  const guestSessionId = getOrCreateSessionId();

  const response = await fetch(`${API_BASE_URL}/api/v1/auth/merge-session`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${jwtAccessToken}`,
    },
    body: JSON.stringify({ session_id: guestSessionId }),
  });

  if (response.ok) {
    const data = await response.json();
    window.dispatchEvent(new CustomEvent("ai-recommendations-refresh"));
    return data;
  }
  return null;
}
