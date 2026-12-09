"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

type ProductLink = { id: number; name: string };
type ChatTurn = { role: "user" | "assistant"; content: string; products?: ProductLink[] };
type ChatConfig = { enabled: boolean; cloud: boolean; provider?: "gemini" };
const API = process.env.NEXT_PUBLIC_API_URL || "";
const suggestions = ["Điện thoại dưới 10 triệu", "So sánh các mẫu iPhone mới", "Tìm tai nghe không dây"];

export default function ShoppingChat({ onOpenProduct, hidden }: {
  onOpenProduct: (id: number) => void;
  hidden: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [config, setConfig] = useState<ChatConfig | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [configError, setConfigError] = useState(false);
  const log = useRef<HTMLDivElement | null>(null);
  const launch = useRef<HTMLButtonElement | null>(null);
  const input = useRef<HTMLTextAreaElement | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open || hidden) return;
    const controller = new AbortController();
    fetch(`${API}/api/v1/chat/status`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) setConfig(result);
      })
      .catch(() => { if (!controller.signal.aborted) setConfigError(true); });
    return () => controller.abort();
  }, [open, hidden]);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (open && config?.enabled && !hidden) input.current?.focus();
  }, [open, config?.enabled, hidden]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, busy]);

  const submit = async (message: string) => {
    const question = message.trim();
    if (!question || request.current || !config?.enabled) return;
    const controller = new AbortController();
    request.current = controller;
    setDraft("");
    setError("");
    setBusy(true);
    setTurns([...turns, { role: "user", content: question }]);
    try {
      const response = await fetch(`${API}/api/v1/chat/message`, {
        signal: controller.signal, method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question, history: turns.slice(-6).map(({ role, content }) => ({ role, content })) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "Chưa gửi được câu hỏi.");
      setTurns((value) => [...value, { role: "assistant", content: result.answer, products: result.products }]);
    } catch (failure) {
      if (controller.signal.aborted) return;
      setTurns(turns);
      setDraft(question);
      setError(failure instanceof Error ? failure.message : "Chưa gửi được câu hỏi.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  };

  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => launch.current?.focus());
  };
  const send = (event: FormEvent) => { event.preventDefault(); void submit(draft); };

  if (hidden) return null;
  return (
    <div className="store-chat">
      {open && <section role="dialog" id="store-chat-panel" aria-labelledby="store-chat-title" className="store-chat-panel store-glass"
        onKeyDown={(event) => { if (event.key === "Escape") close(); }}>
        <header className="store-chat-header">
          <h2 id="store-chat-title">Tư vấn AI</h2>
          <button type="button" aria-label="Đóng tư vấn AI" onClick={close}>✕</button>
        </header>
        <div ref={log} className="store-chat-log" role="log" aria-label="Tin nhắn tư vấn">
          {configError ? <p>Không tải được dịch vụ tư vấn. Đóng và mở lại để thử.</p>
            : !config ? <p role="status">Đang kiểm tra dịch vụ…</p>
            : !config.enabled ? <p>Tư vấn AI đang chờ cửa hàng cấu hình API.</p>
            : turns.length === 0 ? <>
                <p>Bạn đang tìm sản phẩm nào?</p>
                <div className="store-chat-suggestions">{suggestions.map((idea) => (
                  <button key={idea} type="button" onClick={() => void submit(idea)} disabled={busy}>{idea}</button>
                ))}</div>
              </> : turns.map((turn, index) => <div key={index} className={`store-chat-turn ${turn.role}`}>
                <p>{turn.content}</p>
                {turn.products?.map((product) => <a key={product.id} href={`/?san-pham=${product.id}`} onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                  event.preventDefault(); setOpen(false); onOpenProduct(product.id);
                }}>{product.name} ↗</a>)}
              </div>)}
          {busy && <p role="status">Đang soạn câu trả lời…</p>}
        </div>
        {error && <p className="store-chat-error" role="alert">{error}</p>}
        {config?.enabled && <form className="store-chat-form" onSubmit={send}>
          <textarea ref={input} aria-label="Câu hỏi tư vấn" placeholder="Hỏi về sản phẩm…" rows={2} maxLength={700} value={draft}
            disabled={busy} onChange={(event) => setDraft(event.target.value)} />
          <button type="submit" disabled={busy || !draft.trim()}>Gửi</button>
          {config.cloud && <p>Tin nhắn được gửi tới {config.provider === "gemini" ? "Google Gemini" : "OpenAI"} để xử lý. Tránh nhập thông tin cá nhân.</p>}
        </form>}
      </section>}
      {!open && <button ref={launch} type="button" className="store-chat-launch" aria-expanded={false} aria-controls="store-chat-panel"
        onClick={() => { setConfigError(false); setOpen(true); }}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 19 3 21v-6A9 9 0 1 1 7 20H5Zm4-6h.01m3 0h.01m3 0h.01" /></svg> Tư vấn AI
      </button>}
    </div>
  );
}
