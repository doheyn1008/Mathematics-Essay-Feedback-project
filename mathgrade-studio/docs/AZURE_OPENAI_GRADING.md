# Azure OpenAI 채점 운영

Q.E.D.는 Cloudflare Worker에서 Azure OpenAI Responses API를 호출합니다. 기본 배포 이름은 `qed-mini`이며 Azure 모델은 `gpt-5-mini`입니다. 제출 자료를 저장할 때에는 Azure를 호출하지 않습니다. 회원이 성적표에서 **AI 첨삭 요청**을 선택하면 해당 자료를 전송합니다.

## Worker 설정

| 설정 | 값 |
| --- | --- |
| `AZURE_OPENAI_API_KEY` | Azure 리소스 `qed-it-kr-ai`의 키. Cloudflare Worker Secret 또는 서버 런타임 환경변수로 등록합니다. |
| `AZURE_OPENAI_BASE_URL` | 선택. 기본값 `https://qed-it-kr-ai.openai.azure.com/openai/v1/` |
| `AZURE_OPENAI_DEPLOYMENT` | 선택. 기본값 `qed-mini`. Azure에서 등록한 배포 이름을 사용합니다. |
| `AI_GRADING_PROVIDER` | 선택. 기본값 `azure-openai` |
| `AI_INPUT_TOKEN_LIMIT` | 선택. 기본값 `272000`. 배포의 최대 입력 토큰으로 설정합니다. 호출 전 예상 최대 비용을 예약할 때 사용합니다. |
| `AI_INPUT_USD_PER_MILLION` | 선택. 입력 토큰 100만 개당 USD. 기본값 `0.25` |
| `AI_CACHED_INPUT_USD_PER_MILLION` | 선택. 캐시 입력 토큰 100만 개당 USD. 기본값 `0.025` |
| `AI_OUTPUT_USD_PER_MILLION` | 선택. 출력 토큰 100만 개당 USD. 기본값 `2` |
| `ADMIN_OWNER_USER_ID`, `ADMIN_SITE_ORIGIN` | [관리자 설정](ADMIN.md)에 따라 기존 Workers 소유자 ID와 정확한 HTTPS 원점을 사용합니다. |

기본 단가는 GPT-5-mini Global Standard 기준입니다. Azure 포털에서 실제 배포 유형과 단가를 확인하고 차이가 있으면 위 변수를 맞춥니다. 키는 GitHub, `wrangler.json`, 브라우저 빌드 변수, 명령 인수에 넣지 않습니다. 로컬에서 직접 연결이 필요한 경우 Git이 무시하는 `mathgrade-studio/.dev.vars`를 사용합니다. [Azure 단가](https://azure.microsoft.com/pricing/details/azure-openai/) · [Cloudflare Secret](https://developers.cloudflare.com/workers/configuration/secrets/)

## 배포와 활성화

1. `mathgrade-studio/`에서 아래 명령을 실행합니다. D1과 R2를 처음 준비하는 경우 [Cloudflare 배포 안내](CLOUDFLARE_DEPLOYMENT.md)를 먼저 따릅니다. Git 자동 배포를 사용해도 운영 D1에는 `0012_ai_grading.sql`과 이후 대기 중인 채점 마이그레이션을 먼저 적용합니다.

   ```sh
   npm ci
   npm run db:migrate:remote
   npm run deploy
   npx wrangler secret put AZURE_OPENAI_API_KEY --config wrangler.json
   ```

2. Wrangler가 묻는 프롬프트에 Azure 키를 입력합니다. 소유자 계정으로 `/admin`에 접속해 **AI 사용 관리**에서 공급자 설정이 인식되었는지 확인합니다. 초기 정책은 중지 상태입니다. 사용자당 하루 3회, 사이트 전체 하루 25회, 일일 예상 비용 $2, 누적 예상 비용 $90이 기본값입니다.
3. 첫 실연결 확인은 별도 테스트 Worker와 D1에서 합성 답안으로 진행합니다. 하루 전체 요청 횟수를 `1`로 낮추고, `AI 첨삭 중지`를 해제해 저장한 다음 소유자의 개인 학습 모드에서 채점을 한 번 요청합니다. 성적표와 `/admin`의 호출, 토큰, 예상 비용을 확인하고 **AI 긴급 중지**로 닫습니다. `npm test`는 Azure 응답을 모의 처리하므로 키와 크레딧을 사용하지 않습니다.
4. 실제 학생 자료를 보내기 전에 Q.E.D.의 개인정보 안내에 Microsoft Azure 처리와 배포의 데이터 처리 조건을 반영합니다. 앱은 `store: false`로 요청하고 이름·이메일·원본 파일명 같은 계정 메타데이터를 요청에서 제외합니다. 제출 원문에 적힌 정보는 자료와 함께 전송됩니다. [Azure 데이터 처리 안내](https://learn.microsoft.com/azure/foundry/responsible-ai/openai/data-privacy)

## 채점과 비용 집계

- 문제와 답안은 텍스트, JPG·PNG·WEBP, PDF로 제출할 수 있습니다. 텍스트는 문제와 답안 각각 20,000자까지 입력할 수 있습니다. AI 호출은 문제·답안·참고 자료를 합쳐 최대 24개와 50MB(50,000,000바이트)를 지원합니다. 두 역할로 참조하는 같은 파일은 한 번만 전송합니다. 등록된 문항·배점과 채점기준을 사용하며, 기준이 없으면 일반 평가로 표시합니다.
- 학생과 요청자 각각의 일일 횟수를 한국 시간 자정에 갱신합니다. 선생님이 대신 요청하면 두 계정의 한도에 반영합니다. 호출 실패도 일일 요청 횟수에 포함합니다. 기존 유료 이용권과 전화번호 무료 체험은 검증된 결과가 저장될 때 차감합니다. 반의 공개 방식과 선생님 검토는 기존 흐름을 따릅니다. 수정 자료의 재첨삭은 기존 정책대로 보류됩니다.
- 요청 종료까지 45초로 제한하고 자동 재시도는 하지 않습니다. Azure의 429 응답에 재시도 시간이 있으면 `Retry-After`로 전달합니다. 요청이 실패하거나 중단되어 토큰 사용량을 알 수 없는 경우, 이미 전송한 요청은 상한 비용을 예약액으로 유지합니다. 명시적으로 거절된 429의 비용은 0으로 처리합니다.
- D1은 현재 사용액과 동시 요청의 예약액을 합산해 새 호출을 허용합니다. 비용은 Azure 응답의 입력·캐시 입력·출력 토큰과 설정 단가로 산출한 추정치입니다. Azure 청구액과 리소스의 다른 사용량은 Azure에서 확인합니다. 재배포나 한국 시간 자정은 누적 장부를 초기화하지 않습니다.
- **AI 긴급 중지**는 새 요청의 승인을 즉시 차단합니다. 이미 승인되어 진행 중인 API 호출은 완료되고 과금될 수 있습니다. 중지 후 다시 열려면 최신 설정에서 `AI 첨삭 중지`를 해제해 저장합니다.
- 다른 모델은 배포 이름과 입력 한도, 단가를 함께 변경합니다. 새 공급자는 `lib/server/ai-provider.ts`의 `GradingProvider`에 연결해 결과·사용량을 같은 형식으로 반환합니다. 현재 구현의 모델 전환 범위는 이미지와 PDF 입력, Structured Outputs, 설정한 추론 옵션을 지원하는 Responses 배포입니다. [Azure Responses API](https://learn.microsoft.com/azure/foundry/openai/how-to/responses)

## 고도화 채점과 문제은행

새 기능은 Worker 환경변수의 문자열 `true`로 각각 활성화합니다. 기본값은 비활성입니다.

| 설정 | 역할 |
| --- | --- |
| `AI_GRADING_V2` | Responses의 전사·독립 풀이·기준 생성·채점·재검증을 사용합니다. |
| `AI_LEARNING_DATA_ENABLED` | 새 학습·품질 평가 동의와 후보 등록을 엽니다. 기존 동의는 플래그를 꺼도 철회할 수 있습니다. |
| `AI_DATA_EXPORT_ENABLED` | 학습 또는 평가 목적의 자료를 소유자가 명시적으로 승인하여 열람·다운로드할 수 있습니다. 학습 플래그도 켜야 합니다. |

1. 코드 배포 전 대상 환경의 D1에 `0013_grading_data_foundation.sql`, `0014_learning_group_partition.sql`을 적용합니다. 로컬에서는 `npm run db:migrate:local`로 적용할 수 있습니다. 운영은 별도 승인 후 실 DB 바인딩을 확인하고 `npm run db:migrate:remote`를 실행합니다. 데이터는 두 마이그레이션을 유지한 상태에서 플래그를 꺼 채점 방식을 되돌릴 수 있습니다.
2. Cloudflare 대시보드의 **Workers & Pages → 대상 Worker → Settings → Variables and Secrets**에서 Azure 키는 **Secret**으로 관리합니다. 플래그는 일반 런타임 변수입니다. Wrangler로 배포하는 경우 저장소에 비밀값을 쓰지 말고 대상 환경의 `vars`에 필요한 플래그를 선언하거나 운영 배포에서 대시보드 `vars`를 유지하도록 설정합니다. 기존 배포와 DB·R2를 사용하는지 확인합니다.
3. 실제 학생 자료가 없는 스테이징에서 `AI_GRADING_V2=true`를 먼저 켭니다. 소유자 `/admin` → **AI 사용 관리**에서 한도와 예상 비용을 확인합니다. 실제 Azure 검증이 승인되면 합성 자료로 텍스트와 첨부 경로를 나눠 확인합니다. 기존 `db:generate`, `npm test`, `deploy:check`에는 실제 모델 호출이 없습니다. 운영 자료 처리와 선택 동의 기능은 [법률 검토안](LEGAL.md)의 미확정 사항을 정리한 뒤 별도로 활성화합니다.

`EXACT`는 저장된 문제 텍스트의 보수적 정규화 결과나 단일 문제 PDF의 SHA-256이 이용 권한이 있는 공식 자료 한 건과 일치할 때 연결합니다. 공식 PDF의 SHA-256을 등록해 두면 같은 원본 파일을 전사 없이 식별합니다. 해시가 다른 PDF와 이미지 전사는 문항 누락 가능성 때문에 `CANDIDATE`까지만 사용합니다. D1 FTS5는 후보 발췌만 반환하며 상수·조건이 다른 유사 기출에는 공식 기준이 적용되지 않습니다. 공식 자료가 없거나 개인 채점기준을 등록한 경우 기존 시험 배점과 기준을 우선하고, 독립 풀이 단계에서 채점 기준을 구조화합니다. 배점이 없는 경우 문항별 평가용 10점을 명시합니다. 검증에 이견이 있으면 반 과제 결과는 교사 확정 전까지 비공개이고 개인 결과는 잠정으로 표시합니다. 잠정 점수와 평가용 배점 점수는 대학 라인 통계에서 제외합니다. [Cloudflare D1 SQL 및 FTS5](https://developers.cloudflare.com/d1/sql-api/sql-statements/)

고도화 경로는 PDF 파일당 8MB·12쪽과 전체 24쪽(이미지 포함)을 검사합니다. 기존 파일 접근 권한과 전체 바이트 제한을 사용합니다. Azure 키와 계정 메타데이터는 결과·로그에서 제외합니다. 원문 속 이름이나 학교는 파일 전송 전에 가려야 합니다. 원문 필적·문맥 또는 그림 조건을 자동으로 완전히 익명화할 수는 없습니다.

소유자 화면의 **공식 문제은행 및 학습 후보**에서 아래 요청을 실행할 수 있습니다. 자료를 일괄 가져오거나 학생 제출을 공용 색인에 등록하는 동작은 별도 권리 검토가 필요합니다.

- `GET /api/admin/problem-bank`는 등록 목록을 표시합니다. `POST /api/admin/problem-bank`는 `title`, `examType`, `problemText`, `sourceUrl`(HTTPS), `sourceVersion`, `rightsEvidence`, `confirmOfficial: true`, `confirmAiRights: true`, `items`가 필요합니다. 문항은 `itemId`, `label`, `maxScore`, `solution`, `alternatives: []`, `criteria: [{id,title,points,description}]`로 입력합니다. 공식 문항은 배점이 필수이며 하위 기준 합과 같아야 합니다. `university`, `academicYear`, `track`, `examKey`, `figures: [{itemId,sourcePage,description}]`, `rightsUntil`(한국 시간의 `YYYY-MM-DD`), `originalPdfSha256`(검증된 원본의 64자리 해시)은 선택입니다. Windows에서는 `Get-FileHash -Algorithm SHA256 -LiteralPath <파일 경로>`로 공식 원본의 해시를 확인합니다. `previousId`를 주면 기존 버전을 종료하고 새 버전을 적용합니다. `POST /api/admin/problem-bank/retire`는 `{ "id": "등록된 버전 ID" }`를 받습니다.
- `POST /api/admin/learning-data/candidates`는 `teacherVersionId`(담당 선생님 성적표의 학습 후보 검토용 첨삭 ID), `purpose`(`training` 또는 `evaluation`), `problemFamily`, `rightsEvidence`, `redactedProblem`, `redactedAnswer`, `redactedCorrection`, `confirmAnonymized: true`, `confirmRights: true`, `confirmGroup: true`를 받습니다. `rightsUntil`은 선택이며 UTC ISO 8601 밀리초 형식입니다. 같은 자료 버전의 AI 기록, 공개된 교사 수정, 학생 목적별 최신 동의, 이용 근거가 있어야 합니다. 문제군과 같은 시험 원문은 두 목적에 중복 배정할 수 없습니다. 이미지 유사 문제군은 검토자가 공통 `problemFamily`를 써야 합니다.
- `POST /api/admin/learning-data/remove`는 `{ "id": "후보 ID" }`로 후보를 제거합니다. `POST /api/admin/learning-data/export`는 `{ "purpose": "evaluation", "confirmExport": true }`를 받습니다. 결과는 페이지당 20개이고 추가 페이지는 반환된 `next`를 `after`에 전달합니다. 관리자 화면은 JSONL로 내려받습니다. 이 교정 자료는 공급자 독립 형식이고, 파인튜닝에 사용하려면 별도 변환 및 승인이 필요합니다. 이미 내려받은 사본은 별도 회수·폐기 절차로 관리합니다. 공식 지원표에서 `gpt-5-mini` 파인튜닝 지원은 이 검토에서 확인되지 않았습니다. [Microsoft Foundry 파인튜닝 지원 모델](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/fine-tuning?tabs=command-line)

### 비용과 평가

| 경로 | 모델 호출 | 코드 기본 단가 기준 사전 예약액 |
| --- | --- | --- |
| 검증된 원문과 일치하는 텍스트 | 채점·검증 최대 2회 | $0.253152 |
| 검증된 원본과 해시가 일치하는 단일 PDF | 채점·검증 최대 2회 | $0.337536 |
| 기준이 없는 텍스트 | 독립 풀이·채점·검증 최대 3회 | $0.253152 |
| 문제지 또는 혼합 첨부 | 전사·독립 풀이·채점·검증 최대 4회 | $0.337536 |

예약액은 호출당 입력 한도 272,000 토큰 × $0.25/백만과 출력 한도 8,192 토큰 × $2/백만을 가정합니다. 사용량을 확인하면 응답의 토큰을 합산해 정산합니다. 호출당 캐시를 제외한 입력 4,000토큰과 출력 1,000토큰을 쓰는 경우 한 건의 예시 비용은 2회 $0.006, 3회 $0.009, 4회 $0.012입니다. PDF·이미지 페이지 처리와 공급자 단가에 따라 달라지며 실제 청구는 Azure에서 확인합니다. 단계별 타임아웃 45초에 자동 재시도는 0회입니다. 관리자 중지는 다음 v2 호출과 결과 저장을 차단합니다. 이미 Azure에 전송한 호출은 과금될 수 있습니다. [Azure 가격](https://azure.microsoft.com/pricing/details/azure-openai/)

합성 답안 반복 테스트는 서버의 일관성만 확인합니다. 실제 모델 성능 검증 승인 시 동일 문제군을 평가 전용으로 두고 교사 점수 대비 MAE, 완전 일치율, 허용 오차 내 일치율, 과대·과소 채점, 공식 기준 매칭 오류, 10회 반복 편차, 전사 실패율, 비용·지연을 집계합니다. 실제 학생 원본·유료 호출·모델 학습에는 각각 별도 승인과 근거를 확인합니다.
