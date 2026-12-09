import { useEffect, useState } from "react";
import "./booking-extras.css";

// ========================================
// 월간 예약 달력 + 선택한 날의 공간별 시작 시간 (담당: 양가연)
// 색: 여유(초록) · 거의 참 70%↑(노랑) · 마감(빨강) · 휴무/지난 날(회색)
// ========================================

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const STATUS_TEXT = { FREE: "여유", BUSY: "거의 찼음", FULL: "마감", CLOSED: "휴무", PAST: "" };
const pad = (n) => String(n).padStart(2, "0");
const toTime = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const monthOf = (day) => day.slice(0, 7);
const todayText = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

function shiftMonth(month, amount) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + amount, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

// 운영 시간 안에서 정시마다 1시간짜리 시작 시간 칸을 만든다
function buildChips(window, bookings, day, nowMs) {
  if (!window) return [];
  const chips = [];
  const first = Math.ceil(window.open / 60) * 60;
  for (let s = first; s + 60 <= window.close; s += 60) {
    const e = s + 60;
    const startMs = new Date(`${day}T${toTime(s)}:00`).getTime();
    const hit = bookings.find((b) => b.start < e && s < b.end);
    let state = "free";
    if (startMs <= nowMs) state = "past";
    else if (hit?.mine) state = "mine";
    else if (hit) state = "taken";
    chips.push({ start: s, end: e, state });
  }
  return chips;
}

export default function BookingCalendar({
  api,
  rooms,
  day,
  onSelectDay,
  bookings,
  windows,
  ready,
  refreshKey,
  onPickSlot,
  onWaitlist,
}) {
  const [month, setMonth] = useState(() => monthOf(day));
  const [spaceId, setSpaceId] = useState("all");
  const [data, setData] = useState({ key: null, days: [], error: "" });
  const [nowMs] = useState(() => Date.now());

  // 다른 화면(공간 상세 등)에서 날짜가 바뀌면 달력도 그 달로 이동
  const [lastDay, setLastDay] = useState(day);
  if (day !== lastDay) {
    setLastDay(day);
    if (monthOf(day) !== month) setMonth(monthOf(day));
  }

  const queryKey = `${month}:${spaceId}:${refreshKey}`;
  useEffect(() => {
    let live = true;
    const q = spaceId === "all" ? "" : `&spaceId=${spaceId}`;
    api(`/calendar/month?month=${month}${q}`)
      .then((res) => live && setData({ key: queryKey, days: res.days ?? [], error: "" }))
      .catch((error) => live && setData({ key: queryKey, days: [], error: error.message }));
    return () => {
      live = false;
    };
  }, [api, month, spaceId, queryKey]);

  const loading = data.key !== queryKey;
  const [y, m] = month.split("-").map(Number);
  const firstDow = new Date(y, m - 1, 1).getDay();
  const cells = [...Array(firstDow).fill(null), ...data.days];
  const today = todayText();

  const panelRooms = spaceId === "all" ? rooms : rooms.filter((r) => String(r.id) === String(spaceId));
  const selected = data.days.find((d) => d.date === day);

  return (
    <section className="content-card oc-calendar">
      <div className="section-header">
        <div>
          <span className="eyebrow">CALENDAR</span>
          <h2>날짜를 고르고 바로 예약하세요</h2>
          <p>색으로 예약 상황을 보고, 날짜를 누르면 아래에 예약 가능한 시작 시간이 나와요.</p>
        </div>
        <div className="oc-cal-nav">
          <select value={spaceId} onChange={(e) => setSpaceId(e.target.value)} aria-label="공간 선택">
            <option value="all">전체 공간</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
          <button onClick={() => setMonth(shiftMonth(month, -1))} aria-label="이전 달">‹</button>
          <strong>{y}년 {m}월</strong>
          <button onClick={() => setMonth(shiftMonth(month, 1))} aria-label="다음 달">›</button>
          <button className="oc-today" onClick={() => { setMonth(monthOf(today)); onSelectDay(today); }}>오늘</button>
        </div>
      </div>

      {data.error && <div className="warning-box">달력을 불러오지 못했어요: {data.error}</div>}

      <div className={`oc-grid ${loading ? "is-loading" : ""}`}>
        {DOW.map((d, i) => (
          <div key={d} className={`oc-dow ${i === 0 ? "sun" : i === 6 ? "sat" : ""}`}>{d}</div>
        ))}
        {cells.map((c, i) =>
          c === null ? (
            <div key={`blank-${i}`} />
          ) : (
            <button
              key={c.date}
              className={`oc-day st-${c.status} ${c.date === day ? "sel" : ""} ${c.date === today ? "today" : ""}`}
              disabled={c.status === "PAST" || c.status === "CLOSED"}
              onClick={() => onSelectDay(c.date)}
              title={c.status === "PAST" ? "지난 날" : `${STATUS_TEXT[c.status]} · 예약률 ${c.rate}%`}
            >
              <span className="oc-n">{Number(c.date.slice(8))}</span>
              {c.mine && <span className="oc-mine">내 예약</span>}
              {["FREE", "BUSY", "FULL"].includes(c.status) && (
                <span className="oc-bar"><i style={{ width: `${Math.max(c.rate, 4)}%` }} /></span>
              )}
              <span className="oc-t">
                {c.status === "FREE" || c.status === "BUSY" ? `${STATUS_TEXT[c.status]} ${c.rate}%` : STATUS_TEXT[c.status]}
              </span>
            </button>
          )
        )}
      </div>

      <div className="oc-legend">
        <span><i className="st-FREE" />여유</span>
        <span><i className="st-BUSY" />거의 찼음 (70% 이상)</span>
        <span><i className="st-FULL" />마감</span>
        <span><i className="st-CLOSED" />휴무 · 지난 날</span>
        <span><b className="oc-mine static">내 예약</b>내가 예약한 날</span>
      </div>

      {/* 선택한 날짜의 공간별 시작 시간 */}
      <div className="oc-daypanel">
        <div className="oc-dp-head">
          <span className="eyebrow">{day.replaceAll("-", ". ")}</span>
          <h3>
            {selected?.status === "FULL"
              ? "이 날은 모두 찼어요"
              : "시작 시간을 누르면 예약 창이 열려요 (1시간 기준, 창에서 바꿀 수 있어요)"}
          </h3>
          <p>
            꽉 찬 시간(🔔)을 누르면 빈자리 알림을 신청할 수 있어요. 자리가 나면 위쪽 종으로 알려 드려요.
            <span className="oc-chip-legend"><i className="free" />예약 가능 <i className="bell" />꽉 참 <i className="mine" />내 예약 <i className="off" />지난 시간</span>
          </p>
        </div>

        {!ready && <p className="oc-muted">시간표를 불러오는 중...</p>}
        {ready && panelRooms.map((r) => {
          const window = windows[r.id];
          const chips = buildChips(window, bookings.filter((b) => b.roomId === r.id && b.day === day), day, nowMs);
          const free = chips.filter((c) => c.state === "free").length;
          return (
            <div className="oc-dp-row" key={r.id}>
              <div className="oc-dp-room">
                <i style={{ background: r.color }} />
                <div>
                  <b>{r.name}</b>
                  <small>
                    {window ? `${toTime(window.open)}~${toTime(window.close)}` : "휴무"}
                    {r.pricePerHour != null && ` · 시간당 ${Number(r.pricePerHour).toLocaleString()}원`}
                  </small>
                  {window && chips.length > 0 && free === 0 && chips.some((c) => c.state === "taken") && (
                    <span className="oc-fullmsg">마감</span>
                  )}
                </div>
              </div>
              <div className="oc-chips">
                {!window && <span className="oc-closed">이 날은 쉬어요</span>}
                {window && chips.length === 0 && <span className="oc-closed">예약 가능한 시간이 없어요</span>}
                {chips.map((c) =>
                  c.state === "free" ? (
                    <button key={c.start} className="oc-chip" onClick={() => onPickSlot(r.id, day, c.start, c.end)}>
                      {toTime(c.start)}
                    </button>
                  ) : c.state === "taken" ? (
                    <button
                      key={c.start}
                      className="oc-chip bell"
                      title="빈자리 알림 신청"
                      onClick={() => onWaitlist(r, day, c.start, c.end)}
                    >
                      <span className="oc-bell-mark">🔔</span>{toTime(c.start)}
                    </button>
                  ) : (
                    <span
                      key={c.start}
                      className={`oc-chip off ${c.state}`}
                      title={c.state === "mine" ? "내 예약" : "지난 시간"}
                    >
                      {toTime(c.start)}
                    </span>
                  )
                )}
              </div>
            </div>
          );
        })}
        {ready && panelRooms.length === 0 && <p className="oc-muted">운영 중인 공간이 없어요.</p>}
      </div>
    </section>
  );
}
