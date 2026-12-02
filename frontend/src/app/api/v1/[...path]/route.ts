import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

async function forward(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const base = process.env.API_INTERNAL_URL || "http://127.0.0.1:8000";
  const { path } = await params;
  if (path.some((segment) => !/^[\w-]+$/.test(segment))) {
    return NextResponse.json({ detail: "Đường dẫn không hợp lệ" }, { status: 404 });
  }
  const target = new URL(`/api/v1/${path.join("/")}`, base);
  target.search = request.nextUrl.search;
  const headers = new Headers();
  for (const name of ["authorization", "content-type", "idempotency-key"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  try {
    const response = await fetch(target, {
      method: request.method,
      headers,
      body: request.method === "GET" ? undefined : await request.arrayBuffer(),
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(path[0] === "chat" ? 30000 : 15000),
    });
    const responseHeaders = new Headers({ "cache-control": "no-store" });
    for (const name of ["content-type", "content-disposition", "www-authenticate"]) {
      const value = response.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    return new Response(response.body, { status: response.status, headers: responseHeaders });
  } catch {
    return NextResponse.json({ detail: "Cửa hàng tạm thời mất kết nối. Vui lòng thử lại." }, { status: 503 });
  }
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };
