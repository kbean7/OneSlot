// RSV_UI_003 로그인 (담당: 박경빈)
import { useState } from "react";
import { request } from "../lib/api.js";
import AuthLayout from "./AuthLayout.jsx";

export default function Login({ notice, onLogin, onGoSignup }) {
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!loginId.trim() || !password) {
      setError("아이디와 비밀번호를 입력하세요.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const data = await request("/auth/login", {
        method: "POST",
        body: { loginId: loginId.trim(), password },
      });
      onLogin(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="로그인" subtitle="OneSlot 계정으로 공간을 예약하세요.">
      {notice && <div className="os-alert os-alert-info">{notice}</div>}
      <form className="os-form" onSubmit={submit} noValidate>
        <label className="os-field">
          <span>아이디</span>
          <input
            autoFocus
            autoComplete="username"
            value={loginId}
            onChange={(e) => setLoginId(e.target.value)}
            placeholder="아이디"
          />
        </label>
        <label className="os-field">
          <span>비밀번호</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="비밀번호"
          />
        </label>
        {error && <div className="os-alert os-alert-error">{error}</div>}
        <button className="primary-button os-block" disabled={busy}>
          {busy ? "로그인 중…" : "로그인"}
        </button>
      </form>
      <p className="os-auth-switch">
        아직 회원이 아니신가요?{" "}
        <button type="button" className="text-button" onClick={onGoSignup}>
          회원가입
        </button>
      </p>
    </AuthLayout>
  );
}
