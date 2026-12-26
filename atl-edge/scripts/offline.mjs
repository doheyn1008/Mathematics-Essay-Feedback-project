// Emergency first-cutover fallback. No data binding or upstream request is used.
export default {
  fetch(request) {
    return new Response(request.method === "HEAD" ? null : "ATL 서비스 전환이 보류되었습니다. 기존 접속 주소를 이용하세요.",{
      status:503,headers:{
        "Content-Type":"text/plain; charset=utf-8",
        "Cache-Control":"private, no-store",
        "Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'",
        "X-Content-Type-Options":"nosniff",
        "Retry-After":"300",
      },
    });
  },
};
