// RSV_UI_004 회원가입 (담당: 박경빈)
// 검증 규칙은 백엔드 SignupRequest 와 같게 맞췄습니다.
import { useState } from "react";
import { request } from "../lib/api.js";
import AuthLayout from "./AuthLayout.jsx";

const RULES = {
  loginId: [/^[a-zA-Z0-9]{4,20}$/, "아이디는 영문·숫자 4~20자입니다."],
  password: [
    /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,64}$/,
    "비밀번호는 영문·숫자·특수문자를 포함해 8자 이상입니다.",
  ],
  email: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "이메일 형식이 올바르지 않습니다."],
  phone: [/^$|^01\d-?\d{3,4}-?\d{4}$/, "연락처 형식이 올바르지 않습니다. 예) 010-1234-5678"],
};

const EMPTY = { loginId: "", password: "", passwordConfirm: "", name: "", email: "", phone: "" };

export default function Signup({ onDone, onGoLogin }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  // null: 확인 안 함, true/false: 확인 결과 (확인한 아이디 기준)
  const [idCheck, setIdCheck] = useState({ loginId: "", available: null });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const change = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const idChecked = idCheck.available === true && idCheck.loginId === form.loginId;

  const checkId = async () => {
    const [rule, message] = RULES.loginId;
    if (!rule.test(form.loginId)) {
      setErrors((prev) => ({ ...prev, loginId: message }));
      return;
    }
    try {
      const res = await request("/users/check-id", { query: { loginId: form.loginId } });
      setIdCheck({ loginId: form.loginId, available: res.available });
      setErrors((prev) => ({
        ...prev,
        loginId: res.available ? undefined : "이미 사용 중인 아이디입니다.",
      }));
    } catch (err) {
      setError(err.message);
    }
  };

  const validate = () => {
    const next = {};
    ["loginId", "password", "email", "phone"].forEach((key) => {
      const [rule, message] = RULES[key];
      if (!rule.test(form[key].trim())) next[key] = message;
    });
    if (!form.loginId) next.loginId = "아이디를 입력하세요.";
    if (!form.password) next.password = "비밀번호를 입력하세요.";
    if (form.password !== form.passwordConfirm) next.passwordConfirm = "비밀번호가 일치하지 않습니다.";
    if (!form.name.trim()) next.name = "이름을 입력하세요.";
    else if (form.name.trim().length > 50) next.name = "이름은 50자 이하입니다.";
    if (!form.email.trim()) next.email = "이메일을 입력하세요.";
    if (!next.loginId && !idChecked) next.loginId = "아이디 중복확인을 해 주세요.";
    return next;
  };

  const submit = async (e) => {
    e.preventDefault();
    const next = validate();
    setErrors(next);
    setError("");
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    try {
      await request("/users", {
        method: "POST",
        body: {
          loginId: form.loginId,
          password: form.password,
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
        },
      });
      onDone(form.loginId);
    } catch (err) {
      setError(err.message);
      if (err.errors) setErrors(err.errors);
      if (err.status === 409) setIdCheck({ loginId: "", available: null });
    } finally {
      setBusy(false);
    }
  };

  const field = (key, label, props = {}) => (
    <label className="os-field">
      <span>{label}</span>
      <input value={form[key]} onChange={change(key)} {...props} />
      {errors[key] && <small className="os-field-error">{errors[key]}</small>}
    </label>
  );

  return (
    <AuthLayout title="회원가입" subtitle="필수 항목(*)을 입력해 주세요.">
      <form className="os-form" onSubmit={submit} noValidate>
        <label className="os-field">
          <span>아이디 *</span>
          <div className="os-inline">
            <input
              autoFocus
              value={form.loginId}
              onChange={change("loginId")}
              placeholder="영문·숫자 4~20자"
              autoComplete="username"
            />
            <button type="button" className="secondary-button" onClick={checkId}>
              중복확인
            </button>
          </div>
          {errors.loginId ? (
            <small className="os-field-error">{errors.loginId}</small>
          ) : (
            idChecked && <small className="os-field-ok">사용할 수 있는 아이디입니다.</small>
          )}
        </label>
        {field("password", "비밀번호 *", {
          type: "password",
          placeholder: "영문·숫자·특수문자 포함 8자 이상",
          autoComplete: "new-password",
        })}
        {field("passwordConfirm", "비밀번호 확인 *", { type: "password", autoComplete: "new-password" })}
        {field("name", "이름 *", { maxLength: 50 })}
        {field("email", "이메일 *", { type: "email", placeholder: "name@example.com" })}
        {field("phone", "연락처", { placeholder: "010-1234-5678 (선택)" })}
        {error && <div className="os-alert os-alert-error">{error}</div>}
        <button className="primary-button os-block" disabled={busy}>
          {busy ? "가입 중…" : "가입하기"}
        </button>
      </form>
      <p className="os-auth-switch">
        이미 계정이 있으신가요?{" "}
        <button type="button" className="text-button" onClick={onGoLogin}>
          로그인
        </button>
      </p>
    </AuthLayout>
  );
}
