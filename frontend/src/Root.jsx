// 로그인 상태 관리 (담당: 박경빈)
// 토큰이 없으면 로그인/회원가입 화면, 있으면 기존 App 을 보여 줍니다.
import { useCallback, useEffect, useState } from "react";
import App from "./App.jsx";
import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";
import {
  LOGOUT_EVENT,
  clearSession,
  getSavedUser,
  getToken,
  request,
  saveSession,
  saveUser,
} from "./lib/api.js";
import "./oneslot.css";

export default function Root() {
  const [user, setUser] = useState(() => (getToken() ? getSavedUser() : null));
  const [checking, setChecking] = useState(() => Boolean(getToken()));
  const [authPage, setAuthPage] = useState("login");
  const [flash, setFlash] = useState("");

  // 새로고침 후 토큰이 아직 유효한지 서버에 확인
  useEffect(() => {
    if (!getToken()) return;
    let live = true;
    request("/users/me")
      .then((me) => {
        if (!live) return;
        saveUser(me);
        setUser(me);
      })
      .catch(() => {
        if (!live) return;
        clearSession();
        setUser(null);
      })
      .finally(() => live && setChecking(false));
    return () => {
      live = false;
    };
  }, []);

  // 어느 API 에서든 401 이 오면 로그아웃
  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setAuthPage("login");
      setFlash("로그인이 만료되었습니다. 다시 로그인해 주세요.");
    };
    window.addEventListener(LOGOUT_EVENT, onExpired);
    return () => window.removeEventListener(LOGOUT_EVENT, onExpired);
  }, []);

  const handleLogin = useCallback((loginResponse) => {
    saveSession(loginResponse);
    setUser(loginResponse.user);
    setFlash("");
  }, []);

  const handleLogout = useCallback(() => {
    clearSession();
    setUser(null);
    setAuthPage("login");
    setFlash("로그아웃되었습니다.");
  }, []);

  if (checking) {
    return <div className="os-auth-loading">로그인 정보를 확인하는 중…</div>;
  }

  if (!user) {
    return authPage === "signup" ? (
      <Signup
        onDone={(loginId) => {
          setAuthPage("login");
          setFlash(`${loginId} 님, 가입이 완료되었습니다. 로그인해 주세요.`);
        }}
        onGoLogin={() => {
          setFlash("");
          setAuthPage("login");
        }}
      />
    ) : (
      <Login
        notice={flash}
        onLogin={handleLogin}
        onGoSignup={() => {
          setFlash("");
          setAuthPage("signup");
        }}
      />
    );
  }

  return <App user={user} onLogout={handleLogout} />;
}
