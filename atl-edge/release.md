# ATL 전환과 복구

**현재는 모의 실행까지만 허용한다.** 이 절차에서 도메인, 원격 리소스, 인증 정보 또는 운영 프로세스에 대한 변경은 각각 별도 승인을 받은 시점에만 실행한다. QED의 `npm run deploy`는 사용하지 않는다.

## 전환 전

1. [검증 문서](verification.md)의 실제 잔량과 호출당 CPU 시간을 확인한다. 추가 비용이 필요하면 중단한다. QED의 Git 연결에서 main 자동 배포와 비운영 브랜치 미리보기 범위를 확인한다. QED 현재 Worker 버전·라우팅·외부 인증 상태는 변경하지 않는다.
2. `atl.qed.it.kr`이 전용으로 비어 있는지 확인한다. 기존 DNS 레코드나 다른 Worker의 경로가 있으면 덮어쓰지 않는다. `atl-read-edge`와 두 R2 버킷, D1, 세 요청 제한 네임스페이스가 QED 및 타 서비스와 구분되는지 확인한다. R2는 Standard, 비공개, 공개 버킷 URL·사용자 도메인 없음이 조건이다. 기존 DNS와 운영 URL·버전 복구 기준은 비공개 운영 기록에 남긴다.
3. 승인 후 전용 D1 `atl-read-auth`, 버킷 `atl-edge-public`, `atl-edge-private`를 준비한다. 저장소의 예시 UUID를 사용하지 않는다. 운영 설정에서 각각 확인한 `ATL_AUTH_D1_ID`와 `QED_D1_ID`, `CLOUDFLARE_ACCOUNT_ID`, `ATL_ZONE_ID`, `CLOUDFLARE_API_TOKEN`을 승인된 환경에서만 제공한다. 최소 권한을 사용하고 수리논술 데이터베이스의 쓰기 권한을 부여하지 않는다.
4. 전용 키는 보안 관리자가 `node scripts/credentials.mjs <저장소 밖의 새 절대 경로>`로 준비할 수 있다. 개인 전용 디렉터리의 권한과 Windows ACL을 먼저 확인한다. 네 비밀 값은 각각 `wrangler secret put <이름> --name atl-read-edge`의 보안 입력으로 넣는다. 네 이름은 [예시 파일](.dev.vars.example)에 있다. 발행기에는 두 송신 키만 넣고 소유자에게는 `owner-code`만 전달한다. 키와 코드 원본은 비밀 저장소로 안전하게 옮긴다. 저장소와 로그에 넣지 않는다.
5. `node tests/contract.mjs <ATL 체크아웃 경로>`와 `npm test`로 현재 승인된 두 소스의 규격을 맞춘다. 사본에 비공개 보유 정보가 없고 체결 지연·거래소 재배포 조건이 충족되는지 별도 검토한다.

## 원격 변경 전 점검

`--apply`는 작업 승인 표시를 확인한 뒤 Cloudflare의 읽기 전용 조회로 계정·영역, [D1 이름과 실제 UUID](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/get/), [Worker 바인딩](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/script_and_version_settings/methods/get/), R2 이름과 등급, [도메인 소유 Worker](https://developers.cloudflare.com/api/resources/workers/subresources/domains/methods/list/), DNS·라우팅 충돌을 대조한다. 누락·권한 부족·불일치·결과 잘림이면 진행하지 않는다. 첫 준비 시 ATL Worker가 없어야 한다. 전환 시 이미 준비한 Worker의 D1과 R2 바인딩이 모두 일치하고 대상 호스트가 비어 있어야 한다. 복구 시 해당 호스트가 전용 Worker에만 연결되어 있어야 한다. 사전 점검과 쓰기는 원자적인 작업이 아니므로 같은 시간대에 다른 배포·설정 변경을 진행하지 않는다. 저장소 안의 시험은 가상 응답만 사용하며 실제 계정에서의 동작은 아직 검증하지 않았다.

## 승인 후에만 적용하는 명령

아래 명령은 `atl-edge` 안에서 실행한다. 인수 없는 `npm run stage`, `npm run switch`, `npm run rollback`은 계획 또는 Wrangler 모의 검사만 한다. 실제 반영에는 해당 동작과 일치하는 `ATL_RELEASE_APPROVED`, 전용 D1 ID와 `--apply`가 모두 필요하다.

| 단계 | 승인 표시 값 | 명령과 효과 |
| --- | --- | --- |
| 최초 준비 | `stage:atl.qed.it.kr` | `npm run stage -- --apply`로 전용 D1 마이그레이션과 라우팅 없는 새 Worker를 준비한다. 이미 가동 중인 Worker에 재실행하면 안 된다. 이 단계 이후 비밀 값을 등록한다. |
| 전환 | `switch:atl.qed.it.kr` | `npm run switch -- --apply`로 검증한 소스와 [전용 Custom Domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)을 연결한다. DNS·인증서가 변경되므로 별도 도메인 승인이 필요하다. |
| 복구 | `rollback:atl.qed.it.kr` | `npm run rollback -- --apply`로 아래 복구 방식을 적용한다. |

각 동작 직후 승인 표시 환경변수를 해제한다. 먼저 원본 Azure 서비스와 인증을 유지한 상태에서 전용 도메인을 연결한다. 승인된 Azure 발행기를 별도 활성화하여 공개와 관리자 양쪽의 첫 204 응답과 갱신 시각을 확인한다. 전환 전까지 방문자 안내 주소를 바꾸지 않는다. 공개·관리자·워커·모바일, 로그인·만료·로그아웃, 두 번 이상의 후속 갱신, 송신 중단 후 지연 표시, QED 기존 사용자 로그인과 첨삭 경로를 확인한다. 실패하면 전환을 취소한다.

## 복구 및 기존 웹 종료

- 이전 **ATL 전용** Worker 버전이 확인되면 `ATL_ROLLBACK_VERSION`을 해당 UUID로 설정한다. 복구 스크립트는 [Wrangler 버전 복구](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)를 수행한다. 키 회전, 바인딩과 저장 형식의 호환성을 먼저 검토한다.
- 최초 전환이라 이전 버전이 없다면 이 변수를 비워 둔다. 복구 스크립트가 새 호스트에서 민감한 자료를 내보내지 않는 503 안내용 Worker를 배포한다. 이때 기존 Azure 인증은 계속 유지하며 이용자에게 기존 주소를 안내한다. 다른 호스트로 비밀번호·쿠키·요청을 전달하지 않는다. 새 서브도메인 연결 해제는 별도 승인 후 실시한다. 두 방법 모두 QED 원본, R2·D1 기록과 Azure DB를 삭제하지 않는다.
- 잘못된 자료가 확인되면 우선 발행 예약을 보류하고 공개 노출을 차단한다. 캐시를 별도로 확인하고 원본을 수정한 후 더 최신 시각으로 전체 재동기화한다. 버전 복구만으로 DB와 R2가 되돌아가지는 않는다.
- 기존 Azure 웹 서비스 종료는 충분한 관찰 기간과 별도 승인을 거친 뒤 수행한다. 기존 웹·관리자 URL 의존성, 프록시와 TLS, 상태 검사, 백업과 발행 예약을 확인한다. 공개 포털과 관리자 웹 리스너만 분리하고 시장 수집·모의투자·의회·증분 집계·PC 워커 임대 API를 유지한다. 프록시 하나가 워커 인증도 맡는 경우 그 의존성을 먼저 분리한다. 기존 웹 설정과 인증은 복구 가능하게 보존한다.
