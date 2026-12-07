const API_BASE_KEY = "lingua-quest-api-base-url";

export function getApiBaseUrl(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(API_BASE_KEY)?.trim().replace(/\/+$/, "") ?? "";
}

export function saveApiBaseUrl(value: string): void {
  if (typeof window === "undefined") return;
  const trimmed = value.trim().replace(/\/+$/, "");
  if (!trimmed) {
    window.localStorage.removeItem(API_BASE_KEY);
    return;
  }
  const parsed = new URL(trimmed);
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") {
    throw new Error("برای سرور واقعی باید از آدرس HTTPS استفاده کنی.");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("آدرس سرور نباید نام کاربری، رمز، query یا fragment داشته باشد.");
  }
  window.localStorage.setItem(API_BASE_KEY, parsed.origin + parsed.pathname.replace(/\/+$/, ""));
}

export function installApiFetchRouting(): void {
  if (typeof window === "undefined" || window.__linguaQuestFetchPatched) return;
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl = input instanceof Request ? input.url : String(input);
    let parsed: URL;
    try {
      parsed = new URL(rawUrl, window.location.href);
    } catch {
      return originalFetch(input, init);
    }
    if (!parsed.pathname.startsWith("/_api/")) return originalFetch(input, init);

    const base = getApiBaseUrl();
    if (!base) return originalFetch(input, init);

    const target = new URL(parsed.pathname + parsed.search, base).toString();
    const request = input instanceof Request ? new Request(target, input) : target;
    return originalFetch(request, { ...init, credentials: "include" });
  };
  window.__linguaQuestFetchPatched = true;
}

declare global {
  interface Window {
    __linguaQuestFetchPatched?: boolean;
  }
}
