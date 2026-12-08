// 화면 공통 포맷 도우미
export const DAY_NAMES = ["", "월", "화", "수", "목", "금", "토", "일"]; // 1=월 … 7=일

export const won = (n) => (n == null ? "-" : `${Number(n).toLocaleString("ko-KR")}원`);

/** "09:00:00" → "09:00" */
export const hhmm = (t) => (t ? String(t).slice(0, 5) : "");

const pad = (n) => String(n).padStart(2, "0");

/** from~to 사이 10분 단위 시각 목록 ("06:00" … "23:50") */
export function timeOptions(fromHour = 0, toHour = 24, step = 10) {
  const list = [];
  for (let m = fromHour * 60; m < toHour * 60; m += step) {
    list.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
  }
  return list;
}

export const todayString = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** 사진이 없을 때 카드 배경색 (공간 id 로 고정) */
const COLORS = ["#8fb987", "#a1c9b8", "#bdc59a", "#d6bea5", "#9fb8c9", "#c4a9c0"];
export const placeholderColor = (id) => COLORS[Math.abs(Number(id) || 0) % COLORS.length];
