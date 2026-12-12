# Q.E.D. UI: 풀이의 근거를 읽는 학습 서비스

## 브랜드와 화면 원칙

흰색과 밝은 회색 위에 네이비·차분한 블루를 사용한다. 차분하고 전문적인 인상을 유지하면서 다음 행동과 평가 상태를 명확하게 보여 준다. 시각 요소를 일괄 금지하지 않고, 읽기·탐색·피드백의 목적에 맞게 사용한다.

| 역할 | 규칙 |
| --- | --- |
| 배경 | 흰색 `#fff`, 학습 공간·보조 면 `#f5f7fa` |
| 브랜드 | 네이비 `#16345a`, 블루 `#306bb3` |
| 본문·보조문 | `#24354a`, `#5c6d82`; 크기·행간·간격으로 위계 구성 |
| 주요 행동 | 블루 채움·흰색 문구, hover·키보드 초점·비활성 상태 구분 |
| 보조 행동 | 흰 배경·옅은 테두리·네이비 문구 |
| 평가 상태 | 기준 충족 초록, 보완 필요 황토색, 점수 미획득 빨강. 반드시 상태 문구 병기 |
| 면과 경계 | 연회색 테두리, 목적에 맞는 8–14px 곡률과 작은 그림자 |
| 글꼴 | Pretendard Variable v1.3.9, 자체 호스팅; 수식은 수학 표기에 맞는 serif |
| 본문 | 풀이·총평 16px, 문항별 피드백 15px 이상, 넉넉한 행간 |
| 레이아웃 | 데스크톱 풀이·첨삭 좌우 배치 유지, 모바일은 읽는 순서대로 쌓기 |
| 동작 | 본문 진입과 밑줄 그리기, 작은 첨삭 노트 이동. reduced-motion에서는 정지 |

Toss의 한국어 위계와 명확한 버튼, Desmos의 수학 중심 화면, Khan Academy의 학습 구조와 의미 기반 상태색을 참고했다. 로고·문구·자체 작성한 풀이 사례는 Q.E.D.의 맥락으로 구성한다. 브루탈리즘·신문 표제·과도한 흑백 미니멀리즘은 지향하지 않는다.

- [Toss Design System](https://toss.tech/article/toss-design-system), [TDS Typography](https://tossmini-docs.toss.im/tds-mobile/foundation/typography/)
- [Khan Academy 공식 색상 시스템 개편 글](https://blog.khanacademy.org/how-we-rebuilt-khan-academys-color-system-from-the-ground-up/): 배경·경계·전경과 성공·주의·오류의 의미 분리
- [Desmos](https://www.desmos.com/), [접근성 안내](https://www.desmos.com/accessibility) 및 사용자가 제공한 제품 화면

Pretendard는 빌드 시 공식 v1.3.9 자산을 가져와 Git blob SHA를 검증하고 자체 정적 자산으로 배포한다. 브라우저는 외부 폰트 CDN에 의존하지 않는다. OFL 라이선스는 `public/fonts/Pretendard-LICENSE.txt`에 포함한다.

## 조사한 글과 적용점

2026-11-30에 웹 검색 후 원문을 열어 확인했다. 각 행의 적용점은 원문의 복제가 아닌 이번 구현의 해석이다.

| 자료 | Q.E.D.에 적용한 판단 |
| --- | --- |
| [Ahmad Shadeed — The web is losing its personality](https://ishadeed.com/article/web-personality/) | 영문 장식 제목 대신 실제 메뉴와 수학 풀이를 보여 준다. |
| [Vitaly Friedman — Bringing Personality Back To The Web](https://www.smashingmagazine.com/2018/06/bringing-personality-back-to-the-web/) | 정보의 종류에 맞춰 메뉴·표·구분선으로 구성한다. |
| [Aarron Walter — Redesigning With Personality](https://www.smashingmagazine.com/2012/03/redesigning-with-personality/) | 브랜드 표현을 수리논술이라는 맥락에 맞춘다. 로고·문구·화면 구조를 함께 조정한다. |
| [NN/g — 5 Principles of Visual Design in UX](https://www.nngroup.com/articles/principles-visual-design/) | 제목, 실제 작업, 보조 정보의 크기와 대비를 구분한다. |
| [NN/g — Aesthetic and Minimalist Design](https://www.nngroup.com/articles/aesthetic-minimalist-design/) | 기능과 정보를 유지하면서 작업과 경쟁하는 장식을 줄인다. |
| [NN/g — The Characteristics of Minimalism in Web Design](https://www.nngroup.com/articles/characteristics-minimalism/) | 면과 효과를 줄여도 메뉴·상태·다음 행동은 찾을 수 있어야 한다. |
| [Alma Hoffmann — Typographic Hierarchies](https://www.smashingmagazine.com/2022/10/typographic-hierarchies/) | 본문·작업 라벨·메타데이터의 크기와 행간을 따로 정한다. |
| [Steph Hay — Content-First Design](https://alistapart.com/blog/post/content-first-design/) | 문항, 풀이, 지적할 문장, 보완 예시를 먼저 쓰고 레이아웃을 구성한다. |
| [A List Apart — Priority Guides](https://alistapart.com/article/priority-guides-a-content-first-alternative-to-wireframes/) | 모바일에서 서비스 이해 → 첨삭 예시 → 이용 방법 → 계정 안내 순서로 읽힌다. |
| [Linear 제작팀 — How we redesigned the Linear UI](https://linear.app/now/how-we-redesigned-the-linear-ui) | 작업대의 탐색 영역을 낮은 대비로 정리하고 기록과 검토 내용에 시선이 가게 한다. |
| [토스 박수현 — 토스 디자이너가 제품에만 집중할 수 있는 방법](https://toss.tech/article/toss-design-system) | 작은 화면, 긴 텍스트, 키보드 초점과 화면 읽기까지 공통 스타일에서 다룬다. |
| [토스 김자유 — UX 라이팅의 새로운 기준](https://toss.tech/article/toss-people-2) | 문장 하나의 수식보다 화면 전체의 흐름을 보고, 작업 메뉴를 한국어로 정리한다. |
| [GOV.UK — Writing for user interfaces](https://www.gov.uk/service-manual/design/writing-for-user-interfaces) | 버튼에 실제 행동을 적고, 긴 보충 설명은 펼쳐 볼 수 있게 배치한다. |
| [Joshua Snoddy — Why do AI-generated websites all look the same?](https://www.joshuasnoddy.com/blog/why-ai-websites-look-the-same/) | 반복되는 카드·그라데이션·추상적 카피에 대한 디자이너의 관찰을 비교했다. 이를 사용자 조사 결과나 제작 주체 판별법으로 사용하지 않았다. |
| [Iordanis Passas — Why AI-Generated Websites Look the Same](https://ipassas.com/graphic_design_and_typography/why-every-ai-made-website-looks-the-same/) | 기본 컴포넌트 조합에 디자인 결정을 맡기지 않고, 글자·면·레이아웃의 규칙을 명시한다. |
| [Falia — How to spot an AI-built website](https://falia.co/en/insights/web-design/spot-ai-built-website/) | 디자인 스튜디오의 관찰을 보조 자료로 비교했다. 기사에 등장하는 통계·인과 주장을 제품 근거로 채택하지 않았다. |

## 실제 서비스의 공개 페이지에서 참고한 점

페이지의 공개 콘텐츠와 정보 구조를 확인했다. 브라우저로 외부 사이트를 직접 조작하거나 화면 크기별 스크린샷을 비교한 조사는 아니다.

| 서비스 | 확인한 페이지와 참고점 |
| --- | --- |
| [Overleaf](https://www.overleaf.com/) | 문서 작성이라는 구체적인 작업과 결과물을 먼저 설명한다. Q.E.D.도 풀이와 피드백을 먼저 보여 준다. |
| [Brilliant](https://brilliant.org/) | 학습의 구체적인 과정과 대상에 따라 설명을 나눈다. Q.E.D.도 추상적인 AI 성능 홍보 대신 어떤 피드백을 받는지 설명한다. |
| [Are.na](https://www.are.na/) | 사용 목적과 이용 방식을 직접 설명한다. 계정 안내를 짧고 비교 가능한 구조로 정리한다. |
| [Basecamp](https://basecamp.com/) | 실제 프로젝트 사례로 도구의 쓰임을 설명한다. Q.E.D.에서는 자체 작성한 수학 예시가 이 역할을 한다. |
| [Notion](https://www.notion.com/) | 제품이 다루는 실제 콘텐츠와 작업 맥락을 제시한다. 소개와 예시 작업대 사이의 연결을 유지한다. |
| [GOV.UK 서비스 디자인 안내](https://www.gov.uk/service-manual/design) | 사용자가 해야 할 일에 따라 내용을 묶는다. 작업대의 제출·기록·관리 메뉴를 유지하면서 강조만 정리한다. |

Q.E.D. 운영 주소는 웹 열람 경로로 접근하지 못해 `main` 소스(`8b8fc024`)를 기준으로 수정했다. 이후 사용자가 제공한 Toss·Desmos·Khan Academy 화면과 아래 공식 자료를 최종 방향의 참고로 삼았다.

## 구현과 검증 범위

공통 테마는 `globals.css` → `product.css` → `qed-theme.css` 순서로 적용된다. 홈·작업대·로그인·계정·관리 화면에 같은 색상 역할을 사용한다. 기존 인증·권한·채점·결제·데이터 저장 로직은 유지한다. 채점 상태 라벨은 이미 저장된 점수에서 계산하는 표시이며 점수를 변경하지 않는다.

홈에는 자체 작성한 부등식 증명과 누락된 근거를 보완한 예시를 표시한다. 대학 기출이나 실제 검토 결과로 오해하지 않도록 설명용임을 명시한다. 가상 작업대는 기존 ProductDemo를 그대로 사용한다.

### 미리보기

`build:preview`는 실제 UI 컴포넌트로 정적 홈과 클라이언트 작업대를 묶는다. 운영용 Worker와 분리된 프리뷰 진입점에서만 실제 쓰기 API와 외부 요청을 차단한다. 커밋 표식을 포함하고 CI의 주소 검사는 PR head SHA와 비교한다. Netlify 주소는 HTTP 401 접근 제한이 있어 별도의 소유자 전용 미리보기를 사용한다. 접근 정책을 변경하지 않는다.

CI는 기존 회귀 테스트, TypeScript, Cloudflare 빌드·배포 드라이런, Sites 빌드와 정적 프리뷰 빌드를 실행한다. 빌드한 프리뷰를 아티팩트로 보관해 브라우저 시각 검토에 사용한다. Chromium에서 실제 `dist-preview`를 열어 홈·시험 목록·학생 목록·첨삭 상세·로그인·회원가입을 캡처했다. 1440px 데스크톱과 320/390/768px에서 Pretendard 로드, 페이지 가로 넘침, 런타임 오류, 주요 버튼 색상, 스크롤 진행과 reduced-motion 동작을 확인했다. 결과 파일은 CI의 `qed-ui-browser-review` 아티팩트에 보관한다.

첫 스크린샷 검토에서 모바일 홈 메뉴를 숨기는 이전 스타일 충돌, 작업대 상단의 과한 높이, 본문을 가리는 고정 미리보기 안내를 발견해 수정했다. 메뉴는 가로 탐색으로 유지하고, 계정·브랜드를 한 줄로 정리했으며, 프리뷰 안내는 문서 흐름 안으로 옮겼다. 320px에서는 수식 크기·간격을 조정해 부등호가 다음 줄로 떨어지지 않도록 했다. 최종 변경 후 같은 브라우저 검토를 다시 실행한다.

주요 텍스트 대비 계산: 블루 버튼/흰색 5.41:1, 네이비/흰색 12.55:1, 보조 글씨/흰색 5.30:1, 상태 라벨 5.15:1 이상. 실제 브라우저에서 버튼 색상과 Pretendard 로드를 함께 확인했다. 이는 모든 화면과 보조기술을 포괄한 접근성 인증을 의미하지 않는다.

브라우저는 Chromium을 사용하며, 운영 데이터가 아닌 기존 가상 체험 데이터로 검토했다. 실제 서버 인증·결제·AI 호출의 종단 검증은 이 UI 변경의 검증 범위에 포함하지 않는다.
