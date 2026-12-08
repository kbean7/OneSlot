// 로그인·회원가입 공통 레이아웃
export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="os-auth-page">
      <section className="os-auth-intro">
        <div className="os-auth-brand">
          <span className="brand-symbol">◩</span>
          <strong>OneSlot</strong>
        </div>
        <h1>
          공간은 자유롭게,
          <br />
          시간은 필요한 만큼.
        </h1>
        <p>10분 단위로 원하는 공간을 예약하세요.</p>
      </section>
      <section className="os-auth-card">
        <span className="eyebrow">ONESLOT ACCOUNT</span>
        <h2>{title}</h2>
        {subtitle && <p className="os-muted">{subtitle}</p>}
        {children}
      </section>
    </div>
  );
}
