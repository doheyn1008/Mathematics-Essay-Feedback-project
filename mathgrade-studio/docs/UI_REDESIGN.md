# Q.E.D. UI 개편: 풀이를 읽는 화면

## 문제와 방향

기존 화면은 영문 소제목, 연보라색 면, 동일한 모서리의 카드, 기울어진 예시 성적표, 장식용 아이콘을 반복했다. 서비스 소개에서 실제로 어떤 풀이를 어떻게 읽어 주는지가 잘 드러나지 않았고, 작업대에서는 메뉴·통계·기록이 비슷한 강도로 강조됐다. 모바일의 작은 글씨와 숨겨지는 소개 메뉴도 개선 대상이었다.

새 방향은 **수학 풀이와 여백의 첨삭 노트**다. 흰 바탕과 검은 글씨를 중심으로, 주요 동작에 짙은 녹색, 보완할 구절에 옅은 노란 밑줄을 쓴다. Q.E.D. 워드마크와 증명 종료 기호인 사각형을 연결한다. 기존 Q.E.D. 배경 워터마크는 유지한다.

아래 자료의 관찰을 Q.E.D.에 맞게 적용한 디자인 판단이다. 특정 색이나 컴포넌트를 사용했다는 이유로 제작 주체를 판별할 수 있다는 뜻은 아니다.

## 조사한 글과 적용점

2026-11-30에 웹 검색 후 원문을 열어 확인했다. 각 행의 적용점은 원문의 복제가 아닌 이번 구현의 해석이다.

| 자료 | Q.E.D.에 적용한 판단 |
| --- | --- |
| [Ahmad Shadeed — The web is losing its personality](https://ishadeed.com/article/web-personality/) | 템플릿의 영문 눈썹 제목과 추상적인 장식 대신 실제 수학 풀이로 소개한다. |
| [Vitaly Friedman — Bringing Personality Back To The Web](https://www.smashingmagazine.com/2018/06/bringing-personality-back-to-the-web/) | 일관된 시각 언어를 만들고, 모든 섹션을 같은 카드 패턴으로 채우지 않는다. |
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

Q.E.D. 운영 주소는 이번 웹 열람 경로로 접근하지 못해 최신 `main` 소스(`8b8fc024`)를 기준으로 수정했다. Desmos·Khan Academy·EBSi 등도 열람을 시도했지만 유효한 페이지 내용을 받지 못한 경우에는 디자인 판단의 근거로 사용하지 않았다.

## 구현

| 영역 | 변경 |
| --- | --- |
| 첫 화면 | 큰 한국어 제목, 구체적인 소개, 실제 행동을 적은 시작 버튼, 모바일에서도 보이는 메뉴 |
| 첨삭 예시 | 보조함수의 증가와 양수 여부를 혼동한 풀이, 지적할 구절, 기준별 충족 여부, 보완 문장을 나란히 제시 |
| 예시의 출처 | 자체 작성한 설명용 예시임을 명시. 실제 대학의 공식 기출·성적이나 실제 교사의 검토로 표시하지 않음 |
| 계정 안내 | 카드 네 개를 비교 가능한 행으로 변경. 정책과 개발 중 기능은 기본 `details`로 제공 |
| 작업대 | 밝고 조용한 탐색 영역, 연속된 통계 줄, 읽기 쉬운 기록 목록, 한국어 작업 제목 |
| 로그인·가입 | 좁은 폼 너비, 읽기 쉬운 계정 선택, 공통 브랜드와 버튼 스타일 |
| 접근성 | 본문 바로가기, 현재 메뉴의 `aria-current`, 초점 표시, 파일 선택의 초점 강조, 수식의 읽기 설명, 동작 줄이기 설정 대응 |
| 반응형 | 1100/780/420px 구간에서 열 수와 여백 조정. 입력 글자 16px, 핵심 조작 최소 높이 44px, 작은 조작 버튼 40px |
| 스타일 | `globals.css` → `product.css` → `qed-theme.css` 순서로 루트에서 한 번 로드 |

API·인증·요금 정책·권한 검사·채점·데이터베이스는 변경하지 않는다. 새 라이브러리, 외부 폰트 요청, 생성 이미지도 추가하지 않는다. `product-landing.tsx`와 `product-plans.tsx`를 분리해 내용과 스타일을 조정할 수 있게 했다.

## 검증 기록

- 기존 테스트 중 의존성 설치 없이 실행 가능한 19개 통과: 계정 역할 마이그레이션, 입시 안정성, 입시 기준, 클라이언트 API, 배포 대상 경계.
- 설치된 Babel 파서로 변경한 TSX 5개 파일의 구문 확인. 새 소개·계정 컴포넌트는 변환 후 JSX 트리를 평가해 비로그인·선생님·학생·데모의 시작 경로, 예시 체험 링크, 본문 앵커, 제목/ID 구조를 확인했다. 이는 React 통합 실행 검증과 다르다.
- 새 CSS의 괄호·문자열·주석 경계와 `git diff --check` 통과.
- 주요 텍스트 조합의 계산상 명도 대비: 짙은 녹색/흰색 8.61:1, 보조 글씨/흰색 6.90:1, 보조 글씨/연녹색 6.09:1. 실제 전체 화면의 접근성 자동 검사 결과는 아니다.
- 전체 `npm test`는 의존성 `typescript`를 찾지 못한 8개 테스트 파일 때문에 완료하지 못했다. 실행된 19개 검사는 통과했다.
- `npm ci`가 외부 패키지 다운로드 403으로 실패했다. 따라서 `npm run check`와 Cloudflare/Sites 빌드는 로컬에서 검증하지 못했다. 전체 검증은 PR의 기존 GitHub Actions에서 확인해야 한다.
- 현재 환경에 지원되는 브라우저 실행 경로가 없어 데스크톱·모바일의 실제 렌더링, 키보드 조작, 스크린샷 검증은 미완료다. 스크린샷을 검증 증거로 첨부하지 않았다.

### Netlify 미리보기 404 수정

기존 Netlify 성공 상태는 실제 홈 페이지 응답을 검증하지 않았다. Cloudflare Worker 산출물과 정적 사이트 미리보기 구성이 달라 URL에서 404가 발생했다. 이제 Netlify의 PR 미리보기에서는 `build:preview`로 실제 UI 컴포넌트를 묶고, 홈을 사전 렌더링한 `dist-preview/index.html`과 정적 파일을 제공한다. 새로고침한 클라이언트 경로도 같은 진입점으로 연결한다.

작업대는 기존 `ProductDemo`의 가상 데이터로 실행한다. 프리뷰 전용 API 경계는 공개 상태·연결되지 않은 로그인 공급자만 반환하고, 실제 가입·제출·외부 요청은 차단한다. 운영용 진입점에는 이 경계를 가져오지 않는다. 기존 Cloudflare/Sites 빌드는 유지한다.

CI에서 프리뷰 빌드와 함께 배포 주소의 홈 본문·JS·CSS·하위 경로를 HTTP로 확인한다. 배포 성공 표시와 페이지 정상 제공 여부를 구분하기 위한 검사이며, 실제 브라우저 상호작용 검사와는 다르다.

실제 배포 주소 검사에서는 Netlify가 HTTP 401을 반환했다. 호스팅의 접근 설정은 변경하지 않았다. 이 외부 주소 검사는 접근 제한 시 실패를 경고로 기록하며, 앱 테스트·타입·빌드 결과와 구분한다. UI 확인을 위해 같은 PR UI와 기존 가상 작업대를 별도의 소유자 전용 미리보기로 준비한다.

### 브라우저 확인 항목

- 320/390/768/1280px와 200% 확대에서 홈·로그인·기록·답안 제출·첨삭 상세의 잘림과 가로 넘침 확인.
- 모바일 작업 메뉴 가로 스크롤, 긴 시험명·학생명·파일명, 반 선택과 체험 계정 선택 확인.
- Tab으로 본문 건너뛰기·검색·파일 선택·계정 정책 펼치기·모달을 탐색하고 초점 확인.
- 예시 체험에서 선생님·학원 학생·개인 일반·프리미엄을 전환하고 기록·제출·관리·첨삭·PDF 확인.
- 작업대 자체 스크롤과 푸터, 브라우저 인쇄의 연속 페이지 확인.
