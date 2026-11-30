export const examTypes = {
  essay: { label: "일반 수리논술", guidance: "핵심 조건 해석과 단계 간 논리 연결을 평가한다. 결론이 같아도 증명이 빠진 핵심 단계의 점수는 주지 않는다." },
  short_essay: { label: "약술형 논술", guidance: "필수 식과 짧은 근거가 충분하면 인정한다. 서술 길이나 불필요한 중간 계산 생략으로 감점하지 않는다." },
  middle_school: { label: "중학교 내신 서술형", guidance: "중학교 과정의 개념과 표현으로 설명한다. 식 세우기, 대입, 검산에 독립 부분점수를 준다." },
  high_school: { label: "고등학교 내신 서술형", guidance: "고등학교 교육과정에서 요구하는 조건·정의역·풀이를 본다. 타당한 다른 접근과 단순 계산 실수를 분리한다." },
  university: { label: "대학 수학 서술형", guidance: "정의와 정리의 적용 가정, 논증의 엄밀성, 조건 검증과 수식의 정확성을 평가한다." },
  olympiad: { label: "경시대회·증명형", guidance: "증명의 완결성, 빠짐없는 경우 분류, 필요·충분조건을 엄격히 본다. 유효한 보조정리와 의미 있는 중간 성과를 인정한다." },
  custom: { label: "사용자 정의 시험", guidance: "등록한 문항·배점·기준과 허용된 풀이 범위를 먼저 적용한다. 근거가 비어 있으면 일반 수학 논증 기준을 사용한다." },
} as const;

export type ExamType = keyof typeof examTypes;
export const examTypeIds = Object.keys(examTypes) as ExamType[];
export function isExamType(value: unknown): value is ExamType {
  return typeof value === "string" && Object.hasOwn(examTypes, value);
}
