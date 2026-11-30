/* eslint-disable @next/next/no-html-link-for-pages */
import type { ProductState } from "@/lib/product-types";
import { AdminCenterLink } from "./admin-center-link";
import { Plans } from "./product-plans";

export function Landing({ error, data, demo }: { error: string; data: ProductState; demo: boolean }) {
  const workspace = demo ? "/workspace?demo=1" : "/workspace";
  return <div className="p-landing qed-home">
    <a className="qed-skip" href="#home-content">본문으로 건너뛰기</a>
    <header className="qed-masthead">
      <a href="/" className="p-logo" aria-label="Q.E.D. 홈"><strong>Q.E.D.</strong><span className="qed-proof" aria-hidden="true" /></a>
      <span className="qed-brand-description">수리논술 첨삭과 학습 기록</span>
      <nav aria-label="주 메뉴"><a href="#feedback-example">첨삭 예시</a><a href="#how">이용 방법</a><a href="#plans">계정 안내</a></nav>
      <div className="qed-header-account">{!demo && <AdminCenterLink />}{data.user
        ? <a className="button secondary" href={demo ? "/account?demo=1" : "/account"}>내 계정</a>
        : <a className="button secondary" href="/login">로그인 · 회원가입</a>}</div>
    </header>
    <main id="home-content" tabIndex={-1}>
      {error && <p className="p-error" role="alert">{error}</p>}
      <section className="qed-intro" aria-labelledby="qed-title">
        <div>
          <p className="qed-kicker">풀이를 읽고, 다음 생각으로.</p>
          <h1 id="qed-title">정답에 이르는<br />생각까지, <em>또렷하게.</em></h1>
        </div>
        <div className="qed-intro-aside">
          {data.user && <p className="qed-greeting">{data.profile?.displayName || data.user.name} 님, 반가워요.</p>}
          <p>맞았는지에서 끝나지 않도록.<br />손으로 쓴 풀이를 올리고, 어느 대목을<br className="p-desktop" /> 더 설명해야 할지 확인하세요.</p>
          <div className="actions"><a className="button primary" href={data.user ? workspace : "/login"}>{data.user ? "내 작업대 열기" : "내 풀이 첨삭받기"}</a><a className="qed-text-link" href="/?demo=1">예시 작업대 둘러보기</a></div>
          <p className="qed-intro-note">전화번호 인증 후 무료 첨삭 1회<br />제공 여부는 계정의 인증·이용 상태에서 확인할 수 있어요.</p>
        </div>
      </section>

      <section id="feedback-example" className="qed-example" aria-labelledby="example-title">
        <div className="qed-example-heading"><h2 id="example-title">한 줄의 차이가 만드는, 더 단단한 풀이</h2><span>설명을 위해 만든 첨삭 예시</span></div>
        <div className="qed-example-spread">
          <article className="qed-answer-sheet" aria-label="제출한 풀이 예시">
            <div className="qed-sheet-top"><span>미분 활용 · 부등식의 증명</span><span>문제와 풀이</span></div>
            <p className="qed-problem">0 &lt; x &lt; 1일 때, ln(1 + x) &lt; x임을 보이시오.</p>
            <div className="qed-working">
              <p>g(x) = x − ln(1 + x)라 하자.</p>
              <p className="qed-equation" role="math" aria-label="g 프라임 x는 1 빼기 1 나누기 괄호 1 더하기 x이며, x 나누기 괄호 1 더하기 x와 같고 0보다 큽니다.">g′(x) = 1 − <span className="qed-fraction"><span>1</span><span>1 + x</span></span> = <span className="qed-fraction"><span>x</span><span>1 + x</span></span> &gt; 0</p>
              <p>따라서 g는 주어진 구간에서 증가한다.</p>
              <p><mark>g′(x) &gt; 0이므로 g(x) &gt; 0이다.</mark></p>
              <p>즉, ln(1 + x) &lt; x이다.</p>
            </div>
            <div className="qed-margin-note"><span aria-hidden="true">↳</span><p>증가한다는 것과 양수라는 것 사이에,<br /><strong>기준이 되는 함수값</strong>이 필요해요.</p></div>
            <div className="qed-sheet-bottom"><span>내가 쓴 풀이에서 확인할 부분을 찾습니다.</span><span className="qed-proof" aria-hidden="true" /></div>
          </article>
          <aside className="qed-feedback" aria-label="첨삭 내용 예시">
            <div className="qed-feedback-title"><span>첨삭 노트</span><span>논리 전개</span></div>
            <h3>좋은 접근이에요.<br />기준값을 한 줄 더 써 볼까요?</h3>
            <p>보조함수를 만들고 도함수를 구한 과정은 좋아요. 다만 증가함수라는 사실만으로 함수값이 양수라고 결론 낼 수는 없어요.</p>
            <dl className="qed-criteria"><div><dt>보조함수 설정</dt><dd>충족</dd></div><div><dt>도함수 계산</dt><dd>충족</dd></div><div><dt>기준값과 결론 연결</dt><dd className="qed-needs-work">보완 필요</dd></div></dl>
            <div className="qed-revision"><h4>이렇게 이어 써 보세요</h4><p>g(0) = 0이고, x &gt; 0에서 g′(x) &gt; 0이므로 g(x) &gt; g(0) = 0이다.</p></div>
            <p className="qed-example-caption">실제 대학의 기출·채점 결과가 아닙니다. AI 검토 결과와 선생님이 확인한 내용은 작업대에서 구분해 표시합니다.</p>
          </aside>
        </div>
      </section>

      <section id="how" className="qed-method" aria-labelledby="method-title">
        <div className="qed-section-intro"><h2 id="method-title">종이 위에서 시작해,<br />다음 풀이에 남도록.</h2><p>문제와 답안, 첨삭과 질문을<br />하나의 시험 기록에 모읍니다.</p></div>
        <dl className="qed-method-list">
          <div><dt>쓰던 그대로 제출</dt><dd>문제와 손글씨 답안을 사진이나 PDF로 올리세요. 풀이를 다시 타이핑할 필요 없이, 궁금한 점만 덧붙이면 됩니다.</dd></div>
          <div><dt>문항별로 읽는 첨삭</dt><dd>채점 기준과 문항별 피드백을 함께 확인하세요. 학원에서는 선생님이 AI 검토 내용을 살펴보고 수정할 수 있습니다.</dd></div>
          <div><dt>다시 꺼내 보는 기록</dt><dd>시험 기록 안에서 질문을 이어가고, 첨삭 내용을 PDF로 내려받으세요. 지난 풀이와 최신 결과를 함께 확인할 수 있습니다.</dd></div>
        </dl>
      </section>
      <section id="plans" className="qed-accounts" aria-label="계정별 이용 안내"><Plans data={data} landing /></section>
      <section className="qed-closing" aria-label="시작하기"><p>다음 풀이의 시작은,<br /><strong>지금 쓴 풀이에서.</strong></p><a className="button primary" href={data.user ? workspace : "/login"}>{data.user ? "내 작업대 열기" : "Q.E.D. 시작하기"}</a></section>
    </main>
  </div>;
}
