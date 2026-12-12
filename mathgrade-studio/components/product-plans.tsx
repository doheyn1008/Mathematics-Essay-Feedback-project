import type { AccountType, ProductState } from "@/lib/product-types";

const roleNames: Record<AccountType, string> = { teacher: "선생님", academy_student: "학원 학생", personal: "개인 학습자" };
const plans = [
  { name: "선생님", description: "반과 시험을 관리하는 선생님", features: "반·과제 관리, 학생 답안 업로드, 첨삭 검토와 PDF 출력", price: "요금 정책 준비 중" },
  { name: "학원 학생", description: "선생님과 함께 공부하는 학생", features: "참여 코드로 반 가입, 답안 제출, 성적표와 선생님 답변 확인", price: "학생 별도 결제 없음" },
  { name: "개인용 일반", description: "가져온 문제로 스스로 공부할 때", features: "문제와 손글씨 풀이 첨삭, 시험별 결과·학습 기록, 추가 질문", price: "요금 정책 준비 중" },
  { name: "개인용 프리미엄", description: "제공되는 문제로 학습을 넓힐 때", features: "개인용 일반 기능과 자체 제작·제공 권한이 확인된 기여 문제", price: "요금 정책 준비 중" },
];

export function Plans({ data, landing = false }: { data: ProductState; landing?: boolean }) {
  return <section className="p-plans qed-plans">
    <div className="qed-plans-heading" data-qed-reveal={landing || undefined}><h2>{landing ? "계정별 이용 안내" : "계정과 이용권 안내"}</h2><p>선생님·학원 학생·개인 학습자의 이용 범위를 확인하세요.</p></div>
    {!landing && data.profile && <p className="p-note">내 계정: <strong>{roleNames[data.profile.accountType]}</strong> · {data.profile.accountType === "academy_student" ? "학생 별도 결제 없음" : data.entitlement?.status === "active" ? `${data.entitlement.plan === "teacher" ? "선생님" : data.entitlement.plan === "personal_premium" ? "개인용 프리미엄" : "개인용 일반"} 이용권 활성` : "활성 이용권 없음"}.{data.ownerAccess && " 관리자는 추가 결제 없이 선택한 모드의 유료 기능을 이용할 수 있습니다."}</p>}
    <div className="qed-plan-list">{plans.map(plan => <article className="qed-plan-row" key={plan.name}><div><h3>{plan.name}</h3><p>{plan.description}</p></div><p>{plan.features}</p><strong>{plan.price}</strong></article>)}</div>
    <p className="qed-plan-note">현재 결제는 연결되어 있지 않아 구매나 자동 결제가 실행되지 않습니다. 학원 학생의 AI 사용량은 반에 지정된 선생님의 이용권에 귀속하는 방향입니다.</p>
    <details className="qed-plan-details"><summary>준비 중인 기능과 이용 정책</summary><p>성적 추이·취약 유형 분석·오답 정리는 개발 중이며 현재 이용할 수 없습니다. 분석 범위와 정확성은 추후 검증합니다. 본인 기록·성적표·PDF 열람은 기존 권한으로 유지합니다.</p><p>첨삭은 포인트 단독 이용, 요금제는 기본 횟수 포함과 소진 후 할인 포인트 이용을 제공하는 방향입니다. 가격·횟수·차감량·기간·갱신·해지·환불과 포인트 정책은 미정이며 법·상품 검토 전 실제 운영은 보류합니다. 학원 학생은 별도 결제하지 않습니다.</p></details>
  </section>;
}
