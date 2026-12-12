// This boundary is imported only by the standalone UI preview entrypoint.
export const publicState = {
  user: null, profile: null, entitlement: null,
  classes: [], members: [], exams: [], assignments: [], submissions: [], contributions: [], points: [],
  capabilities: { storageReady: false, aiConfigured: false, billingConfigured: false },
  policy: { pricesConfigured: false, contributionPoints: null, contributionPolicyVersion: null },
};

export function previewFetch(origin, assetFetch) {
  return async (input, init) => {
    const request = new Request(new URL(typeof input === "string" || input instanceof URL ? input : input.url, origin), input instanceof Request ? input : undefined);
    const url = new URL(request.url);
    const method = (init?.method ?? request.method).toUpperCase();
    const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
    if (url.origin !== new URL(origin).origin) return json({ error: "화면 미리보기는 외부 서비스와 연결되지 않습니다." }, 503);
    if (url.pathname.startsWith("/api/")) {
      if (method === "GET" && url.pathname === "/api/product/state") return json(publicState);
      if (method === "GET" && url.pathname === "/api/admin/access") return json({ allowed: false });
      if (method === "GET" && url.pathname === "/api/product/auth/providers") return json({ google: false, kakao: false, legacySiteAccount: false });
      return json({ error: "화면 미리보기에서는 실제 계정·제출을 처리하지 않습니다. 예시 작업대를 이용해 주세요." }, 503);
    }
    if (method !== "GET" && method !== "HEAD") return json({ error: "화면 미리보기에서는 자료를 전송하지 않습니다." }, 503);
    return assetFetch(input, init);
  };
}
