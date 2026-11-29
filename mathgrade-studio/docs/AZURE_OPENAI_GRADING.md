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

1. `mathgrade-studio/`에서 아래 명령을 실행합니다. D1과 R2를 처음 준비하는 경우 [Cloudflare 배포 안내](CLOUDFLARE_DEPLOYMENT.md)를 먼저 따릅니다. Git 자동 배포를 사용해도 운영 D1에는 `0012_ai_grading.sql`을 먼저 적용합니다.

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
