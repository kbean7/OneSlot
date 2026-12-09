// 공통 API 호출 (담당: 박경빈)
// - 로그인 토큰을 Authorization 헤더에 자동으로 붙입니다.
// - 401 이 오면 토큰을 지우고 로그인 화면으로 돌아갑니다.
// - 서버 오류 응답 { status, error, message, errors } 의 message 를 그대로 보여 줍니다.

const TOKEN_KEY = "accessToken";
const USER_KEY = "loginUser";
export const LOGOUT_EVENT = "oneslot:logout";

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function getToken() {
  return storage()?.getItem(TOKEN_KEY) || null;
}

export function getSavedUser() {
  try {
    const raw = storage()?.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(loginResponse) {
  storage()?.setItem(TOKEN_KEY, loginResponse.accessToken);
  storage()?.setItem(USER_KEY, JSON.stringify(loginResponse.user));
}

export function saveUser(user) {
  storage()?.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  storage()?.removeItem(TOKEN_KEY);
  storage()?.removeItem(USER_KEY);
}

/** 예전 fetch 코드에 붙이기 쉽도록 헤더만 따로 제공 */
export function authHeader() {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export class ApiError extends Error {
  constructor(status, message, errors = {}) {
    super(message);
    this.status = status;
    this.errors = errors || {};
  }
}

function buildQuery(query) {
  if (!query) return "";
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    params.append(key, String(value));
  });
  const text = params.toString();
  return text ? `?${text}` : "";
}

const DEFAULT_MESSAGES = {
  400: "입력값을 다시 확인해 주세요.",
  401: "로그인이 필요합니다.",
  403: "접근 권한이 없습니다.",
  404: "요청한 정보를 찾을 수 없습니다.",
  409: "이미 처리되었거나 다른 데이터와 충돌했습니다.",
};

/**
 * request("/spaces", { query: { page: 0 } })
 * request("/admin/spaces", { method: "POST", body: {...} })
 * request(`/admin/spaces/${id}/images`, { method: "POST", form: formData })
 */
export async function request(path, { method = "GET", query, body, form } = {}) {
  const headers = { ...authHeader() };
  let payload;
  if (form) {
    payload = form; // multipart: Content-Type 은 브라우저가 정함
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`/api${path}${buildQuery(query)}`, { method, headers, body: payload });
  } catch {
    throw new ApiError(0, "서버에 연결할 수 없습니다. Spring Boot(8080) 실행 여부를 확인하세요.");
  }

  if (response.status === 204) return null;

  let data = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && getToken()) {
      clearSession();
      window.dispatchEvent(new Event(LOGOUT_EVENT));
    }
    const message = data?.message || DEFAULT_MESSAGES[response.status] || `요청 실패 (HTTP ${response.status})`;
    throw new ApiError(response.status, message, data?.errors);
  }
  return data;
}
