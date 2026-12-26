# ATL 조회 전용 Worker 이전 준비

현재 QED의 운영 앱은 `mathgrade-studio`다. 이 폴더는 [ATL](https://github.com/doheyn1008/AI-Trading-Lab)의 공개 사이트와 관리자 조회 기능을 다른 Worker에 설치하기 위한 후보이다. **실제 도메인, 배포, DB 생성, 키 등록과 서비스 전환은 승인 전까지 보류한다.** QED 기본 명령과 배포 설정은 변경하지 않는다.

## 운영 경계

QED는 `qed.it.kr`에서 Next.js·React·Vinext 기반 앱을 Cloudflare Workers로 제공한다. 기존 [배포 문서](../mathgrade-studio/docs/CLOUDFLARE_DEPLOYMENT.md)에 따르면 Git 연결 대상은 main이고 원격 설정은 별도 확인 대상이다. GitHub의 [기존 CI](../.github/workflows/ci.yml)는 빌드와 배포 모의 검사만 한다. `netlify.toml`은 Netlify 운영 빌드를 건너뛴다. QED의 Git 연결, 도메인, Sites 설정을 ATL 대상에 재사용하지 않는다. [ATL 전용 PR 검사](../.github/workflows/atl-edge.yml)에는 배포 자격 증명이 없다.

| 후보 | 비용과 성능 | 인증·장애 격리 | 관리 |
| --- | --- | --- | --- |
| A. `qed.it.kr/atl` | 기존 라우팅을 공유하지만 메인 앱 빌드와 캐시 정책에 의존 | 동일 원점에서 QED의 루트 쿠키가 전달될 수 있음 | 루트 경로와 로그인 규칙 충돌 위험 |
| B. 전용 서브도메인, QED Worker 공유 | 도메인 별도 구매 없이 가능 | 원점은 분리되지만 런타임, 배포, 바인딩을 공유 | 호스트별 검증과 릴리스 동기화 필요 |
| C. `atl.qed.it.kr` + 별도 Worker `atl-read-edge` | 같은 계정의 무료 할당량을 공유. 요청은 Azure와 독립 | 별도 원점, 코드, 바인딩과 인증. QED 결함과 ATL 배포의 상호 영향 최소화 | 전용 배포·복구 명령 필요 |

C를 선택했다. 같은 계정의 요청 할당량까지 격리되지는 않는다. 안정성을 확인한 뒤 전환해야 한다.

| 항목 | QED 그대로 유지 | ATL 전용 |
| --- | --- | --- |
| 로그인 | `mg_session` 회원 세션과 기존 관리자 권한 | 무작위 32자리 숫자 코드와 `__Host-atl-edge` 쿠키 |
| 세션 DB | `DB`, 기존 Drizzle 마이그레이션 | `ATL_AUTH`, `atl-read-auth` D1 |
| 이미지·데이터 | `BUCKET`, `mathgrade-studio-uploads` | `ATL_PUBLIC` 및 `ATL_ADMIN` 각각 별도 비공개 R2 |
| 비밀 값 | 기존 QED 키와 채점 설정 | 공개 송신 키, 관리자 송신 키, 로그인 검증 전용 비밀 값과 검증값 네 종류 |
| 접근 | QED 별도 회원·교사·관리자 | 공개 자료 조회 및 인증된 관리자 조회. 주문·편집·워커 제어 API 없음 |

Azure에는 시장 수집, 모의투자, 의회 의사결정, 원본 원장과 워커 임대의 단일 기록 주체를 둔다. Azure의 발행기가 정해진 시각에 공개용 검증 결과와 관리자용 페이지 변동분만 각각 밀어 넣는다. 방문자의 요청이나 갱신 버튼은 Azure 조회를 발생시키지 않는다. Worker에는 원본 데이터베이스 URL, 브로커 키, AI 키, QED 바인딩이 필요 없다. Worker에서 다른 서버를 조회하는 경로는 없다. 정적 파일 조회에는 같은 Worker의 `ATL_ASSETS` 바인딩만 쓴다.

## 화면과 인증

- 공개 7개 화면은 `/`, `/performance`, `/organization`, `/council`, `/research`, `/history`, `/about`이다. `/api/public/snapshot`과 `/status`는 공개 범위만 응답한다. 서로 다른 모의 계좌의 원금은 합산하지 않는다.
- 관리자 8개 화면은 `/admin`과 하위 `portfolio`, `council`, `research`, `strategies`, `models`, `resources`, `logs`다. 여기에 `/admin/workers`에서 기기별 CPU·GPU·온도·발열 단계·기여도·에너지 등을 읽는다. 화면은 15초마다 로컬 사본을 다시 확인한다. 마지막 수신 후 25초를 넘기면 온라인으로 간주하지 않는다. Azure 발행 주기가 길면 표본 사이에는 워커가 오프라인으로 보일 수 있다.
- 로그인, 로그아웃과 전체 로그아웃은 같은 원점에서만 허용한다. 코드 평문은 저장하지 않는다. 32자리 균등 난수는 약 106비트이며 일반 비밀번호나 기존 Azure 코드를 재사용하지 않는다. 별도 키를 쓴 HMAC-SHA-256 검증값을 Web Crypto로 검증한다. D1에는 기한이 있는 세션의 해시와 제한용 식별자만 기록한다.
- 세션은 최대 24시간, 32개이며 `Secure`, `HttpOnly`, `SameSite=Strict`, `Path=/`를 사용한다. `Domain`을 지정하지 않는다. 관리자 로그인 전에는 API와 소유자용 자산을 읽을 수 없다. 관리자 응답은 `private, no-store`이고 로그아웃 후 이전 세션을 다시 쓸 수 없다.
- D1의 일괄 SQL로 60초 안에 로그인 시도는 IP당 8회, 전체 240회까지 허용한다. 실패가 5회 누적되면 같은 시간창에서 다른 지역의 요청도 차단한다. 원본 IP는 저장하지 않는다. 만료된 집계용 행은 다음 요청에서 제거한다. [지역별 요청 제한](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)은 근사치로만 사용한다. 위치별 분당 한도는 로그인 8회, 공개 조회 60회, 다른 웹 요청 240회다.

## 동기화와 실패 처리

[발행 도구](https://github.com/doheyn1008/AI-Trading-Lab/blob/codex/atl-worker-fleet/src/edge_export.py)와 다음 계약을 사용한다. 보안상 HTTPS와 고정 경로를 사용하고 쿠키·인증 헤더·DB 파일을 전송하지 않는다.

1. `PUT /_atl/public`과 `PUT /_atl/admin`에서 각각 별도의 32바이트 키를 쓴다. 본문은 UTF-8 JSON이다. `X-ATL-Digest`는 원문 SHA-256 소문자 16진수다. `X-ATL-Signature`는 각 키를 바이트로 디코딩한 뒤 `atl-v1:<scope>:<digest>`에 계산한 HMAC-SHA-256 소문자 16진수다. 서명된 경로와 바이트를 모두 확인한 뒤에만 JSON을 적용한다.
2. 본문에는 `generated_at`, `base`, `changes`만 있다. 시각은 UTC ISO 8601이고 마이크로초까지 비교한다. 최초 또는 원격 기준점 복구 때만 `base=null`로 전체 사본을 보낸다. 이후에는 직전 성공 시각을 기준으로 바뀐 항목만 보낸다. 같은 바이트 재시도는 204다. 오래된 사본·잘못된 기준점·동시 쓰기 충돌은 409, 150초 초과 또는 30초 이상 미래이거나 규격에 어긋난 갱신은 422, 크기 초과는 413이다. 후속 시각의 전체 재동기화도 계좌 평가일을 되돌릴 수 없다.
3. 공개는 [v1 허용 목록](validate.mjs)에 맞는 전체 공개 자료에서 변경된 최상위 필드와 생성 시각만 받는다. 1 MiB가 한도다. 전량 청산 뒤 최소 24시간, 계좌 전체의 현재 보유 종목 비공개 조건은 원본을 읽을 수 있는 Azure 발행기가 판정한다. Worker에서 24시간 미만 정책, 잘못된 시장·종목·공개 항목과 시간상 공개 불가능한 날짜를 거부한다. 청산 시각이나 보유 종목 자체를 Worker에 전달하지 않아 해당 조건의 정확한 재계산은 Azure의 책임이다.
4. 관리자는 `<section>/<all|XNYS|XKRX>/<page>`별 완성된 페이지를 받는다. 키의 값이 `null`이면 삭제한다. 워커 상태는 `workers/all/1`이다. 기본 9개가 모두 있어야 하며 최대 1,024개, 송신 본문과 보관 페이지 합계는 각각 2 MiB로 제한한다. 64 KiB 색인으로 필요한 페이지만 범위 조회한다. 한도를 넘기면 임의로 페이지를 자르지 않고 이전 정상 세대를 유지한다.
5. 관리자 `as_of` 갱신은 전체 페이지의 성공적 비교를 의미한다. 원장 일부를 읽지 못하면 발행기가 그 관리자 세대를 보내지 않아야 한다. 공개와 관리자 갱신이 독립적이므로 같은 시각을 가정하지 않는다. R2 조건부 쓰기를 사용해 페이지 묶음을 원자적으로 교체한다. 복구 시 두 채널의 최신 성공 시각과 응답을 각각 확인한다.
6. 공개 응답만 최대 30초간 서버 측 캐시에 보관한다. 데이터 생성 10분이 지나면 기존 성과는 유지하고 종목 이력과 실시간 시장 상태를 숨긴다. 관리자 화면도 동기화 시각과 지연 경고를 표시한다. Azure 중단 시에도 남은 정상 사본을 읽는다. R2 자체 장애나 첫 발행 전에는 503을 반환하며 Azure로 우회 조회하지 않는다.

## 관리자 주문 이력

원장 크기가 관리자 사본 한도를 넘을 때도 최신 40건과 과거 페이지를 유지한다. 이 규격은 공개 채널과 분리한다.

- 발행기는 오래된 순서로 주문 행을 최대 128건씩 묶는다. 마지막 묶음만 128건 미만일 수 있다. 각 UTF-8 JSON 배열은 256 KiB 이하이며 원본 바이트의 SHA-256 소문자 16진수 값을 `X-ATL-Digest` 및 `PUT /_atl/history/<digest>`의 경로에 넣는다. `X-ATL-Signature`는 관리자 키로 `atl-v1:history:<digest>`를 서명한 HMAC-SHA256이다.
- Worker는 읽기 전용 주문 열과 상세 값의 형식, 시각 순서, 계좌의 거래소를 점검해 전용 비공개 R2의 `history/v1/<digest>`에 한 번만 쓴다. 같은 바이트의 재전송은 204다. 모든 묶음이 성공한 뒤에만 관리자 세대를 발행한다.
- `portfolio/<all|XNYS|XKRX>/1`의 마지막 그룹은 `주문과 체결 이력`이며 `rows`가 비어 있어야 한다. 여기에 최상위 `_history` 필드로 `{"total":0,"size":128,"chunks":[]}` 형식의 전체 건수, 묶음 크기와 오래된 순서의 해시 목록을 넣는다. 거래소별 최대 1,024묶음, 131,072건이다. 동일 필터의 예전 2페이지 이상은 발행 시 삭제한다. 목록이 없는 기존 방식도 지원한다.
- 인증 조회 시 색인과 해당 사본에 더해 겹치는 묶음을 최대 두 개 읽는다. 해시·개수·시각·거래소를 재확인하고 최신순으로 최대 40건, 페이지 번호와 다음 페이지 유무만 복원한다. 목록은 반환하지 않는다. 찾을 수 없는 페이지는 404, 누락·변조 등 데이터 오류는 503이다. 모든 과거 묶음을 발행할 때마다 재조회하지 않으므로 장애 복구 시 발행기가 원본에서 누락분을 먼저 복원해야 한다.

## 로컬 검증

Node.js 24를 권장한다. QED 잠금 파일에 고정된 Wrangler와 Miniflare를 개발 도구로만 공유한다. QED 앱을 ATL에 번들하지 않는다. 저장소 루트에서 실행한다.

```sh
npm --prefix mathgrade-studio ci --ignore-scripts
npm --prefix atl-edge test
npm --prefix atl-edge run deploy:check
npm --prefix atl-edge run stage
npm --prefix atl-edge run switch
npm --prefix atl-edge run rollback
node atl-edge/tests/growth.mjs
npm --prefix atl-edge run demo
```

`http://localhost:8789/`를 연다. `/admin`에 사용할 합성 코드가 콘솔에 표시된다. 이 코드는 메모리 내 시험에서만 유효하다. 데모는 루프백에서만 실행되고 15초마다 가상 사본을 생성한다. 외부 요청은 차단한다. Ctrl+C 또는 60분 후에 종료한다. 패키지 설치를 제외한 검사는 운영 계정이나 실제 키를 사용하지 않는다.

ATL Python 의존성을 준비한 로컬 개발 환경에서는 `node atl-edge/tests/contract.mjs ../AI-Trading-Lab`으로 실제 발행 직렬화·서명과 Worker 수신을 대조한다. 마지막 인수는 `src/edge_export.py`가 포함된 체크아웃이다. 가상 환경을 활성화하거나 `PYTHON`에 해당 인터프리터 경로를 지정한다. 임시 디렉터리, 합성 주문과 새 시험용 키로 공개·관리자·이력 채널을 실행한다. 외부 전송은 없다.

[비용과 합성 시험](verification.md), [전환·복구 절차](release.md), [이력 보존 검토와 누락 복구](retention.md)를 확인한다.
