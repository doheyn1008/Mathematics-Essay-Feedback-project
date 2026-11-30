"use client";
/* eslint-disable @next/next/no-html-link-for-pages */
import type { ProductState } from "@/lib/product-types";
import { AdminCenterLink } from "./admin-center-link";
import { Plans } from "./product-plans";
import { useHomeMotion } from "./use-home-motion";

export function Landing({ error, data, demo }: { error: string; data: ProductState; demo: boolean }) {
  const workspace = demo ? "/workspace?demo=1" : "/workspace";
  const motion = useHomeMotion();
  return <div className="p-landing qed-home" ref={motion}>
    <div className="qed-scroll-track" aria-hidden="true"><span /></div>
    <a className="qed-skip" href="#home-content">본문으로 건너뛰기</a>
    <div className="qed-utility"><span>수리논술 첨삭 서비스</span><nav aria-label="계정 메뉴">{!demo && <AdminCenterLink />}{data.user ? <a href={demo ? "/account?demo=1" : "/account"}>내 계정</a> : <a href="/login">로그인 · 회원가입</a>}</nav></div>
    <header className="qed-masthead">
      <span className="qed-brand-description">문제 · 답안 · 첨삭 기록</span>
      <a href="/" className="p-logo" aria-label="Q.E.D. 홈"><strong>Q.E.D.</strong><span className="qed-proof" aria-hidden="true" /></a>
      <a className="button secondary" href="/?demo=1">예시 작업대</a>
    </header>
    <nav className="qed-primary-nav" aria-label="주 메뉴"><a href={data.user ? workspace : "/login"}>첨삭 작업대</a><a href="#feedback-example">첨삭 예시</a><a href="#how">이용 안내</a><a href="#plans">계정 · 이용권</a></nav>
    <main id="home-content" tabIndex={-1}>
      {error && <p className="p-error" role="alert">{error}</p>}
      <section className="qed-intro" aria-labelledby="qed-title">
        <div><span className="qed-kicker">풀이를 쓰고, 이해를 넓히다</span><h1 id="qed-title">풀이의 근거까지 살펴보는<br />수리논술 첨삭</h1><p className="qed-intro-description">문제와 손글씨 답안을 제출하고, 문항별 점수와 피드백을 확인하세요. 시험별 첨삭 기록에서 질문을 이어가고 결과를 PDF로 받을 수 있습니다.</p></div>
        <aside className="qed-start" aria-label="이용 시작"><h2>{data.user ? `${data.profile?.displayName || data.user.name} 님` : "Q.E.D. 이용하기"}</h2><p>{data.user ? "작업대에서 제출한 답안과 첨삭 기록을 확인하세요." : "전화번호 인증 후 무료 첨삭 1회. 제공 여부는 계정의 인증·이용 상태에서 확인하세요."}</p><div className="actions"><a className="button primary" href={data.user ? workspace : "/login"}>{data.user ? "내 작업대" : "로그인 · 회원가입"}</a><a className="qed-text-link" href="/?demo=1">예시 작업대 둘러보기</a></div></aside>
      </section>
      <div className="qed-home-columns">
      <section id="feedback-example" className="qed-example" aria-labelledby="example-title">
        <div className="qed-example-heading" data-qed-reveal><h2 id="example-title">첨삭 예시</h2><span>설명을 위해 만든 첨삭 예시</span></div>
        <div className="qed-example-spread">
          <article className="qed-answer-sheet" aria-label="제출한 풀이 예시">
            <div className="qed-sheet-top"><span>미분 활용 · 부등식의 증명</span><span>문제와 풀이</span></div>
            <p className="qed-problem">0 &lt; x &lt; 1일 때, ln(1 + x) &lt; x임을 보이시오.</p>
            <div className="qed-working">
              <p data-qed-reveal data-qed-order="0">g(x) = x − ln(1 + x)라 하자.</p>
              <p className="qed-equation" data-qed-reveal data-qed-order="1" role="math" aria-label="g 프라임 x는 1 빼기 1 나누기 괄호 1 더하기 x이며, x 나누기 괄호 1 더하기 x와 같고 0보다 큽니다.">g′(x) = 1 − <span className="qed-fraction"><span>1</span><span>1 + x</span></span> = <span className="qed-fraction"><span>x</span><span>1 + x</span></span> &gt; 0</p>
              <p data-qed-reveal data-qed-order="2">따라서 g는 주어진 구간에서 증가한다.</p>
              <p data-qed-reveal data-qed-order="3"><mark>g′(x) &gt; 0이므로 g(x) &gt; 0이다.</mark></p>
              <p data-qed-reveal data-qed-order="4">즉, ln(1 + x) &lt; x이다.</p>
            </div>
            <p className="qed-margin-note">함수의 증가와 양수 여부를 연결하려면 기준이 되는 함수값이 필요합니다.</p>
            <div className="qed-sheet-bottom"><span>내가 쓴 풀이에서 확인할 부분을 찾습니다.</span><span className="qed-proof" aria-hidden="true" /></div>
          </article>
          <aside className="qed-feedback" aria-label="첨삭 내용 예시">
            <div className="qed-feedback-title"><span>첨삭 노트</span><span>논리 전개</span></div>
            <h3 data-qed-reveal>기준값 확인이 필요합니다</h3>
            <p>보조함수 설정과 도함수 계산은 맞습니다. 증가함수라는 사실만으로 함수값이 양수라고 결론 낼 수는 없습니다.</p>
            <dl className="qed-criteria"><div><dt>보조함수 설정</dt><dd className="qed-status-success">충족</dd></div><div><dt>도함수 계산</dt><dd className="qed-status-success">충족</dd></div><div><dt>기준값과 결론 연결</dt><dd className="qed-needs-work">보완 필요</dd></div></dl>
            <div className="qed-revision" data-qed-reveal><h4>보완 예시</h4><p>g(0) = 0이고, x &gt; 0에서 g′(x) &gt; 0이므로 g(x) &gt; g(0) = 0이다.</p></div>
            <p className="qed-example-caption">실제 대학의 기출·채점 결과가 아닙니다. AI 검토 결과와 선생님이 확인한 내용은 작업대에서 구분해 표시합니다.</p>
          </aside>
        </div>
      </section>

      <section id="how" className="qed-method" aria-labelledby="method-title">
        <div className="qed-section-intro" data-qed-reveal><h2 id="method-title">이용 안내</h2><p>답안 제출부터 결과 확인까지</p></div>
        <dl className="qed-method-list">
          <div><dt>답안 제출</dt><dd>문제와 손글씨 답안을 사진이나 PDF로 올리세요. 풀이를 다시 타이핑할 필요 없이, 궁금한 점만 덧붙이면 됩니다.</dd></div>
          <div><dt>첨삭 확인</dt><dd>채점 기준과 문항별 피드백을 함께 확인하세요. 학원에서는 선생님이 AI 검토 내용을 살펴보고 수정할 수 있습니다.</dd></div>
          <div><dt>기록 · PDF</dt><dd>시험 기록 안에서 질문을 이어가고, 첨삭 내용을 PDF로 내려받으세요. 지난 풀이와 최신 결과를 함께 확인할 수 있습니다.</dd></div>
        </dl>
      </section>
      </div>
      <section id="plans" className="qed-accounts" aria-label="계정별 이용 안내"><Plans data={data} landing /></section>
    </main>
  </div>;
}
