import { useCallback, useEffect, useRef, useState } from "react";
import "./booking-extras.css";

// ========================================
// 🔔 알림 센터 (담당: 양가연)
// 결제 완료·환불·만료·이용 30분 전·빈자리 알림을 모아 보여준다
// ========================================

const POLL_MS = 30_000;
const ICONS = {
  PAYMENT_CONFIRMED: "✓",
  REFUNDED: "↩",
  EXPIRED: "⏱",
  SLOT_OPENED: "🔔",
  REMINDER: "◷",
};
const WAITLIST_TEXT = { WAITING: "기다리는 중", NOTIFIED: "알림 보냄", CANCELED: "취소함", EXPIRED: "지난 시간" };

function ago(iso) {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return "방금";
  if (min < 60) return `${min}분 전`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour}시간 전`;
  return `${Math.floor(hour / 24)}일 전`;
}
const slotText = (s, e) =>
  `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))} ${s.slice(11, 16)}~${e.slice(11, 16)}`;

export default function NotificationBell({ api, refreshKey, onOpenSlot, onGoMine }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("all");
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState([]);
  const [waits, setWaits] = useState([]);
  const boxRef = useRef(null);

  const loadCount = useCallback(() => {
    api("/notifications/me/unread-count")
      .then((res) => setUnread(res.count ?? 0))
      .catch(() => {});
  }, [api]);

  const loadList = useCallback(() => {
    api("/notifications/me").then(setItems).catch(() => setItems([]));
    api("/waitlist/me").then(setWaits).catch(() => setWaits([]));
  }, [api]);

  // 30초마다 안 읽은 알림 수 확인 + 결제·취소 직후(refreshKey 변경)에도 확인
  useEffect(() => {
    const first = setTimeout(loadCount, 0);
    const timer = setInterval(loadCount, POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [loadCount, refreshKey]);

  // 바깥을 누르면 닫기
  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const toggle = () => {
    if (!open) loadList();
    setOpen(!open);
  };

  const readOne = async (n) => {
    if (!n.read) {
      await api(`/notifications/${n.id}/read`, { method: "PATCH" }).catch(() => {});
      setItems((list) => list.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      setUnread((c) => Math.max(0, c - 1));
    }
    setOpen(false);
    if (n.type === "SLOT_OPENED" && n.spaceId && n.slotStartAt) {
      onOpenSlot(n.spaceId, n.slotStartAt, n.slotEndAt);
    } else if (n.reservationId) {
      onGoMine();
    }
  };

  const readAll = async () => {
    await api("/notifications/me/read-all", { method: "PATCH" }).catch(() => {});
    setItems((list) => list.map((x) => ({ ...x, read: true })));
    setUnread(0);
  };

  const cancelWait = async (w) => {
    await api(`/waitlist/${w.id}`, { method: "DELETE" }).catch(() => {});
    setWaits((list) => list.map((x) => (x.id === w.id ? { ...x, status: "CANCELED" } : x)));
  };

  return (
    <div className="oc-bell" ref={boxRef}>
      <button className="icon-button oc-bell-btn" title="알림" onClick={toggle} aria-label={`알림 ${unread}개`}>
        🔔
        {unread > 0 && <span className="oc-badge">{unread > 99 ? "99+" : unread}</span>}
      </button>

      {open && (
        <div className="oc-bell-panel">
          <div className="oc-bell-head">
            <div className="oc-tabs">
              <button className={tab === "all" ? "on" : ""} onClick={() => setTab("all")}>알림</button>
              <button className={tab === "wait" ? "on" : ""} onClick={() => setTab("wait")}>
                빈자리 알림 {waits.filter((w) => w.status === "WAITING").length || ""}
              </button>
            </div>
            {tab === "all" && unread > 0 && (
              <button className="oc-link" onClick={readAll}>모두 읽음</button>
            )}
          </div>

          {tab === "all" && (
            <ul className="oc-bell-list">
              {items.length === 0 && <li className="oc-empty">아직 알림이 없어요.</li>}
              {items.map((n) => (
                <li key={n.id}>
                  <button className={`oc-noti ${n.read ? "" : "unread"} t-${n.type}`} onClick={() => readOne(n)}>
                    <span className="oc-noti-icon">{ICONS[n.type] ?? "•"}</span>
                    <span className="oc-noti-body">
                      <b>{n.title}</b>
                      <span>{n.message}</span>
                      <small>
                        {ago(n.createdAt)}
                        {n.type === "SLOT_OPENED" && " · 눌러서 바로 예약"}
                      </small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {tab === "wait" && (
            <ul className="oc-bell-list">
              {waits.length === 0 && (
                <li className="oc-empty">
                  신청한 빈자리 알림이 없어요.
                  <br />공간 예약 달력에서 꽉 찬 시간(🔔)을 눌러 신청하세요.
                </li>
              )}
              {waits.map((w) => (
                <li key={w.id} className="oc-wait">
                  <span className="oc-noti-body">
                    <b>{w.spaceName}</b>
                    <span>{slotText(w.startAt, w.endAt)}</span>
                    <small className={`ws-${w.status}`}>{WAITLIST_TEXT[w.status] ?? w.status}</small>
                  </span>
                  {w.status === "WAITING" && (
                    <button className="oc-link" onClick={() => cancelWait(w)}>신청 취소</button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

