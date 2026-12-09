import { useEffect, useMemo, useState } from "react";
import { loadTossPayments, ANONYMOUS } from "@tosspayments/tosspayments-sdk";
import "./App.css";
import { authHeader } from "./lib/api.js";
import PopularSpaces from "./pages/PopularSpaces.jsx";
import SpaceSearch from "./pages/SpaceSearch.jsx";
import AdminSpaces from "./pages/admin/AdminSpaces.jsx";
import BookingCalendar from "./components/BookingCalendar.jsx";
import NotificationBell from "./components/NotificationBell.jsx";

const STEP = 10;

// ========================================
// 결제 (토스페이먼츠 결제창, 담당: 양가연)
// ========================================
// 토스페이먼츠 클라이언트 키 (frontend/.env.local 의 VITE_TOSS_CLIENT_KEY)
// 개발자센터 > API 키 > "API 개별 연동 키" 의 클라이언트 키 (test_ck_ 로 시작)
const TOSS_CLIENT_KEY = import.meta.env.VITE_TOSS_CLIENT_KEY;

// 토스 결제창에서 돌아오는 주소 (라우터 없이 App이 주소를 읽어 처리)
const PAY_SUCCESS_PATH = "/payment/success";
const PAY_FAIL_PATH = "/payment/fail";

// 개발 모드(StrictMode)에서 effect가 두 번 실행돼도 승인 요청은 한 번만 보내기 위한 표시
let paymentReturnHandled = false;

async function api(path, options = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      headers: { "Content-Type": "application/json", ...authHeader(), ...options.headers },
    });
  } catch {
    throw new Error("Spring Boot 서버에 연결할 수 없습니다. 8080 포트를 확인하세요.");
  }
  if (!response.ok) {
    const messages = {
      400: "예약 날짜와 시간을 다시 확인해 주세요.",
      403: "본인의 예약만 변경하거나 취소할 수 있습니다.",
      404: "해당 공간 또는 예약을 찾을 수 없습니다.",
      409: "이미 예약된 시간이거나 다른 예약과 충돌했습니다.",
    };
    const body = await response.json().catch(() => null);
    if (response.status === 401) localStorage.removeItem("accessToken");
    const error = new Error(body?.message || messages[response.status] || `서버 요청 실패 (HTTP ${response.status})`);
    error.status = response.status;
    throw error;
  }
  if (response.status === 204) return null;
  return response.json();
}

function minutesFromClock(time) {
  const [h, m] = String(time).slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}
const isOccupied = (b) =>
  b.status === "PENDING_PAYMENT" || b.status === "CONFIRMED";

function fromServerReservation(r) {
  const startAt = r.startAt;
  const endAt = r.endAt;
  return {
    id: r.reservationId ?? r.id,
    roomId: Number(r.spaceId ?? r.space?.id),
    day: startAt.slice(0, 10),
    start: minutesFromClock(startAt.slice(11)),
    end: minutesFromClock(endAt.slice(11)),
    mine: true,
    status: r.effectiveStatus ?? r.status,
    expiresAt: r.expiresAt ?? null,
    totalPrice: Number(r.totalPrice ?? 0),
    purpose: "예약",
  };
}
function combineBusySlots(slots, roomId, day, mine) {
  const sorted = [...(slots || [])]
    .map(slot => ({start: minutesFromClock(slot.start), end: minutesFromClock(slot.end)}))
    .filter(slot => !mine.some(b => b.roomId === roomId && b.day === day && isOccupied(b) && overlaps(slot, b)))
    .sort((a, b) => a.start - b.start);
  const merged = [];
  for (const slot of sorted) {
    const last = merged[merged.length - 1];
    if (last && last.end >= slot.start) last.end = Math.max(last.end, slot.end);
    else merged.push({...slot});
  }
  return merged.map((r, i) => ({
    id: `occupied-${roomId}-${day}-${i}`, roomId, day,
    start: r.start, end: r.end, mine: false, status: "CONFIRMED",
  }));
}

const SPACE_COLORS = ["#8fb987", "#a1c9b8", "#bdc59a", "#d6bea5"];

async function loadSpaces() {
  const first = await api("/spaces?page=0&size=50");
  const pages = await Promise.all(
    Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) =>
      api(`/spaces?page=${i + 1}&size=50`)
    )
  );
  const rooms = [first, ...pages].flatMap(p => p.content).map((space, i) => ({
    ...space,
    id: Number(space.id),
    color: SPACE_COLORS[i % SPACE_COLORS.length],
  }));
  return { rooms, total: first.totalElements };
}

function getRoomHours(hours, roomId) {
  const h = hours[roomId];
  if (!h || h.closed) return null;
  const open = minutesFromClock(h.openTime);
  const close = minutesFromClock(h.closeTime);
  return Number.isFinite(open) && Number.isFinite(close) && close > open
    ? { open, close } : null;
}

function roomLabel(rooms, id) {
  return rooms.find(r => r.id === id) ?? {
    id, name: `공간 #${id} (현재 목록에 없음)`, color: "#a1c9b8"
  };
}

const MENU = [
  { id: "home", icon: "⌂", label: "대시보드" },
  { id: "booking", icon: "▦", label: "공간 예약" },
  { id: "spaces", icon: "▤", label: "공간 둘러보기" },
  { id: "mine", icon: "▣", label: "나의 예약" },
  { id: "stats", icon: "◫", label: "이용 현황" },
  { id: "settings", icon: "⚙", label: "설정" },
];

const pad = (n) => String(n).padStart(2, "0");

const won = (n) => `${Number(n || 0).toLocaleString("ko-KR")}원`;

// 결제 마감까지 남은 시간 "9:41" (마감이 지났으면 null)
function remainingText(expiresAt, nowMs) {
  if (!expiresAt) return null;
  const left = Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000);
  if (left <= 0) return null;
  return `${Math.floor(left / 60)}:${pad(left % 60)}`;
}

const toTime = (minutes) =>
  `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

const toDate = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const addDays = (day, amount) => {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() + amount);
  return toDate(date);
};

const durationText = (start, end) => {
  const minutes = end - start;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  if (!hours) return `${rest}분`;
  if (!rest) return `${hours}시간`;
  return `${hours}시간 ${rest}분`;
};

const overlaps = (a, b) =>
  a.start < b.end && b.start < a.end;

const isFuture = (day, start) =>
  new Date(`${day}T${toTime(start)}:00`).getTime() > Date.now();


const tomorrow = addDays(toDate(new Date()), 1);

function RoomIcon({ room }) {
  return (
    <div
      className="room-icon"
      style={{ backgroundColor: room.color }}
    >
      {"▦"}
    </div>
  );
}

function ReservationTimeline({
  room,
  bookings,
  day,
  onSelect,
  hours,
  timelineOpen,
  timelineClose,
  ready,
}) {
  const OPEN = timelineOpen;
  const CLOSE = timelineClose;
  const window = getRoomHours(hours, room.id);
  const shade = (from, to) => ({ position: "absolute", top: 0, bottom: 0, left: `${(from - OPEN) / (CLOSE - OPEN) * 100}%`, width: `${(to - from) / (CLOSE - OPEN) * 100}%`, background: "rgba(100,100,100,.22)", pointerEvents: "none" });
  const items = bookings.filter(
    (b) =>
      b.roomId === room.id &&
      b.day === day &&
      isOccupied(b)
  );

  const handleClick = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(
      0,
      Math.min(0.99999, (event.clientX - rect.left) / rect.width)
    );

    const start =
      OPEN +
      Math.floor(
        (ratio * (CLOSE - OPEN)) / STEP
      ) * STEP;

    if (ready && window && start >= window.open && start + STEP <= window.close && isFuture(day, start) && !items.some(b => overlaps({ start, end: start + STEP }, b))) onSelect(room.id, start);
  };

  return (
    <div className="timeline-row">
      <div className="timeline-room">
        <RoomIcon room={room} />
        <div>
          <strong>{room.name}</strong>
          <small>
            {room.capacity}명 · {room.location}
          </small>
        </div>
      </div>

      <div
        className="timeline-track"
        onClick={handleClick}
        title="빈 시간대를 클릭하여 예약"
      >
        {Array.from({ length: (CLOSE - OPEN) / 60 + 1 }, (_, i) => (
          <span
            key={i}
            className="timeline-line"
            style={{ left: `${(i / ((CLOSE - OPEN) / 60)) * 100}%` }}
          />
        ))}

        {!ready || !window ? <div style={shade(OPEN, CLOSE)} /> : <>
          {window.open > OPEN && <div style={shade(OPEN, window.open)} />}
          {window.close < CLOSE && <div style={shade(window.close, CLOSE)} />}
          {day === toDate(new Date()) && <div style={shade(OPEN, Math.max(OPEN, Math.min(CLOSE, new Date().getHours() * 60 + new Date().getMinutes())))} />}
        </>}
        {items.filter(item => item.end > OPEN && item.start < CLOSE).map((item) => (
          <div
            key={item.id}
            className={
              item.mine
                ? "timeline-block mine-block"
                : "timeline-block busy-block"
            }
            style={{
              left: `${
                ((Math.max(item.start, OPEN) - OPEN) / (CLOSE - OPEN)) * 100
              }%`,
              width: `${
                ((Math.min(item.end, CLOSE) - Math.max(item.start, OPEN)) /
                  (CLOSE - OPEN)) *
                100
              }%`,
            }}
            title={`${toTime(item.start)} ~ ${toTime(item.end)}`}
          />
        ))}
      </div>

      <button
        className="small-outline"
        disabled={!ready || !window}
        onClick={() => onSelect(room.id)}
      >
        예약
      </button>
    </div>
  );
}

export default function App({ user, onLogout }) {
  // 토스 결제창에서 돌아온 경우 바로 "나의 예약" 화면을 보여준다
  const [page, setPage] = useState(() =>
    [PAY_SUCCESS_PATH, PAY_FAIL_PATH].includes(window.location.pathname) ? "mine" : "home"
  );
  // 메인 인기 공간에서 누른 공간을 공간 검색 화면의 상세로 바로 열기
  const [spaceFocus, setSpaceFocus] = useState({ id: null, n: 0 });
  const [day, setDay] = useState(tomorrow);
  const [bookings, setBookings] = useState([]);
  const [myServerBookings, setMyServerBookings] = useState([]);
  const [syncVersion, setSyncVersion] = useState(0);
  const [apiReady, setApiReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [roomId, setRoomId] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [spaceTotal, setSpaceTotal] = useState(null);
  const [hours, setHours] = useState({});
  const [loadedKey, setLoadedKey] = useState(null);
  const [start, setStart] = useState(610);
  const [end, setEnd] = useState(670);
  const [purpose, setPurpose] = useState("팀 회의");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [notice, setNotice] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [payingId, setPayingId] = useState(null);
  const [refundQuote, setRefundQuote] = useState(null);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setApiReady(false);
    async function loadFromBackend() {
      try {
        const [raw, spaces] = await Promise.all([api("/reservations/me"), loadSpaces()]);
        if (!live) return;
        setRooms(spaces.rooms);
        setSpaceTotal(spaces.total);
        setRoomId(prev => spaces.rooms.some(r => r.id === prev) ? prev : (modalOpen && prev != null ? prev : (spaces.rooms[0]?.id ?? null)));
        const list = Array.isArray(raw) ? raw : raw.reservations ?? raw.items ?? [];
        const mine = list.map(fromServerReservation);
        setMyServerBookings(mine);
        const results = await Promise.all(spaces.rooms.map(async r => {
          const [availability, h] = await Promise.all([
            api(`/reservations/spaces/${r.id}/availability?date=${day}`),
            api(`/spaces/${r.id}/hours?date=${day}`)
          ]);
          return { id: r.id, availability, h };
        }));
        const busy = results.flatMap(({id, availability}) =>
          combineBusySlots(availability.reservedSlots, id, day, mine)
        );
        if (!live) return;
        setMyServerBookings(mine);
        setBookings([...mine, ...busy]);
        setHours(Object.fromEntries(results.map(r => [r.id, r.h])));
        setLoadedKey(`${day}:${syncVersion}:${page}`);
        setApiReady(true);
      } catch (error) {
        if (!live) return;
        setBookings([]);
        setHours({});
        setLoadedKey(null);
        setApiReady(false);
        setNotice(error.message + " 예약 기능을 사용할 수 없습니다.");
        if (error.status === 401) onLogout?.();
      } finally {
        if (live) setLoading(false);
      }
    }
    loadFromBackend();
    return () => {live = false;};
  }, [day, syncVersion, user?.id, page]);

  const refreshBookings = () => setSyncVersion(n => n + 1);

  // ========================================
  // 결제 (토스페이먼츠 결제창, 담당: 양가연)
  // ========================================

  // 토스 결제창에서 돌아왔을 때: 성공이면 서버에 승인 요청, 실패면 사유 안내
  useEffect(() => {
    const path = window.location.pathname;
    if (path !== PAY_SUCCESS_PATH && path !== PAY_FAIL_PATH) return;
    if (paymentReturnHandled) return;
    paymentReturnHandled = true;

    const params = new URLSearchParams(window.location.search);
    // 새로고침해도 다시 승인 요청을 보내지 않도록 주소를 먼저 정리
    window.history.replaceState(null, "", "/");

    if (path === PAY_FAIL_PATH) {
      const message = params.get("message") || "결제가 완료되지 않았습니다.";
      queueMicrotask(() =>
        setNotice(`결제 실패: ${message} (결제 마감 전이면 다시 결제할 수 있어요)`)
      );
      return;
    }

    const paymentKey = params.get("paymentKey");
    const orderId = params.get("orderId");
    const amount = Number(params.get("amount"));
    if (!paymentKey || !orderId || !amount) {
      queueMicrotask(() =>
        setNotice("결제 정보가 올바르지 않습니다. 나의 예약에서 다시 결제해 주세요.")
      );
      return;
    }

    queueMicrotask(() => setNotice("결제를 승인하는 중입니다..."));
    // 사용자는 로그인 토큰으로 서버가 확인 (userId를 보내지 않음)
    api("/payments/confirm", {
      method: "POST",
      body: JSON.stringify({ paymentKey, orderId, amount }),
    })
      .then((res) => {
        setNotice(`결제가 완료되어 예약이 확정되었습니다. (${won(res.amount)})`);
      })
      .catch((error) => setNotice(error.message))
      .finally(() => setSyncVersion(n => n + 1));
  }, []);

  // 나의 예약 화면에서 결제 남은 시간을 1초마다 갱신
  useEffect(() => {
    if (page !== "mine") return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [page]);

  const startPayment = async (booking) => {
    if (payingId) return;
    if (!TOSS_CLIENT_KEY) {
      setNotice("토스 클라이언트 키가 없습니다. frontend/.env.local 에 VITE_TOSS_CLIENT_KEY를 넣고 npm run dev를 다시 실행하세요.");
      return;
    }
    setPayingId(booking.id);
    try {
      // 1) 서버에서 주문번호·금액 발급 (금액은 서버가 계산한 값만 사용)
      const ready = await api("/payments", {
        method: "POST",
        body: JSON.stringify({ reservationId: booking.id }),
      });

      // 2) 토스 결제창 열기 → 끝나면 successUrl / failUrl 로 이동
      const tossPayments = await loadTossPayments(TOSS_CLIENT_KEY);
      const payment = tossPayments.payment({ customerKey: ANONYMOUS });
      await payment.requestPayment({
        method: "CARD",
        amount: { currency: "KRW", value: ready.amount },
        orderId: ready.orderId,
        orderName: ready.orderName,
        successUrl: window.location.origin + PAY_SUCCESS_PATH,
        failUrl: window.location.origin + PAY_FAIL_PATH,
      });
    } catch (error) {
      if (error?.code === "USER_CANCEL") {
        setNotice("결제창을 닫았습니다. 결제 마감 전까지 다시 결제할 수 있어요.");
      } else {
        console.error("토스 결제 오류", error?.code, error);
        setNotice(`${error?.code ? `[${error.code}] ` : ""}${error?.message || "결제를 시작하지 못했습니다."}`);
        if (error?.status === 401) onLogout?.();
      }
      refreshBookings();
    } finally {
      setPayingId(null);
    }
  };

  // 취소 팝업 열기: 결제 완료 예약이면 예상 환불 금액을 먼저 조회
  const openCancel = async (booking) => {
    setCancelTarget(booking);
    setRefundQuote(null);
    if (booking.status !== "CONFIRMED") return;
    try {
      const quote = await api(`/payments/reservations/${booking.id}/refund-quote`);
      setRefundQuote(quote);
    } catch (error) {
      setRefundQuote({ error: error.message });
    }
  };

  const room = rooms.find(r => r.id === roomId);
  const ready = apiReady && !loading && loadedKey === `${day}:${syncVersion}:${page}`;
  const selectedHours = ready ? getRoomHours(hours, roomId) : null;
  const OPTIONS = selectedHours
    ? Array.from({length: Math.floor((selectedHours.close - selectedHours.open) / STEP) + 1}, (_, i) => selectedHours.open + i * STEP)
    : [];
  const windows = (ready ? rooms : []).map(r => getRoomHours(hours, r.id)).filter(Boolean);
  const timelineOpen = windows.length ? Math.floor(Math.min(...windows.map(w => w.open)) / 60) * 60 : 9 * 60;
  const timelineClose = windows.length ? Math.ceil(Math.max(...windows.map(w => w.close)) / 60) * 60 : 21 * 60;
  useEffect(() => {
    if (!modalOpen || !selectedHours) return;
    const first = Math.max(selectedHours.open, day === toDate(new Date()) ? Math.ceil((new Date().getHours() * 60 + new Date().getMinutes() + 1) / STEP) * STEP : selectedHours.open);
    const last = selectedHours.close - STEP;
    if (first > last) return;
    setStart(prev => Math.max(first, Math.min(last, prev)));
    setEnd(prev => Math.min(selectedHours.close, Math.max(Math.max(first, Math.min(last, start)) + STEP, prev)));
  }, [modalOpen, roomId, day, ready, selectedHours?.open, selectedHours?.close]);

  const activeBookings = ready ? bookings.filter(isOccupied) : [];

  const myBookings = useMemo(
    () =>
      myServerBookings
        .filter(
          (b) => b.mine && ["PENDING_PAYMENT", "CONFIRMED"].includes(b.status)
        )
        .sort((a, b) =>
          `${a.day}${pad(a.start)}`.localeCompare(
            `${b.day}${pad(b.start)}`
          )
        ),
    [myServerBookings]
  );

  const cancelledBookings = myServerBookings.filter(
    (b) => b.status === "CANCELLED" || b.status === "EXPIRED"
  );

  const visibleRooms = rooms.filter((r) => {
    const matchesSearch =
      `${r.name} ${r.location}`
        .toLowerCase()
        .includes(search.toLowerCase());

    return matchesSearch;
  });

  const validRange =
    !!selectedHours &&
    start >= selectedHours.open &&
    end <= selectedHours.close &&
    start < end &&
    start % STEP === 0 &&
    end % STEP === 0;

  const conflict = activeBookings.find(
    (b) =>
      b.roomId === roomId &&
      b.day === day &&
      // 예약 변경 시 자기 자신의 시간은 중복 검사에서 제외
      (!editingBooking || String(b.id) !== String(editingBooking.id)) &&
      overlaps({ start, end }, b)
  );

  const canReserve =
    validRange &&
    isFuture(day, start) &&
    !conflict &&
    ready &&
    !saving &&
    !!room;

  const todayBookings = activeBookings.filter(
    (b) => b.day === day
  );

  const showMessage = (message) => {
    setNotice(message);
  };

  const goPage = (nextPage) => {
    setPage(nextPage);
    setModalOpen(false);
    setCancelTarget(null);
    setEditingBooking(null);
  };

  const openReservation = (
    nextRoomId = roomId,
    nextStart = null
  ) => {
    const selectedRoom = Number(nextRoomId ?? rooms[0]?.id);
    if (!rooms.some(r => r.id === selectedRoom)) {
      showMessage("예약할 수 있는 공간을 먼저 확인해 주세요.");
      return;
    }
    const window = getRoomHours(hours, selectedRoom);
    const selectedStart = nextStart ?? window?.open ?? 540;
    setRoomId(selectedRoom);
    setStart(selectedStart);
    setEnd(Math.min(window?.close ?? selectedStart + 60, selectedStart + 60));
    setPurpose("팀 회의");
    setEditingBooking(null);
    refreshBookings();
    setModalOpen(true);
  };

  const openEditReservation = (booking) => {
    if (booking.status !== "PENDING_PAYMENT") {
      showMessage("현재 상태에서는 예약을 변경할 수 없습니다.");
      return;
    }
    if (!rooms.some(r => r.id === booking.roomId)) {
      showMessage("현재 운영 중이지 않은 공간의 예약은 변경할 수 없습니다.");
      return;
    }
    setEditingBooking(booking);
    setRoomId(booking.roomId);
    setDay(booking.day);
    setStart(booking.start);
    setEnd(booking.end);
    setPurpose(booking.purpose || "회의");
    setModalOpen(true);
  };

  const createReservation = async () => {
    if (!canReserve) {
      showMessage("예약 가능 여부 및 서버 연결 상태를 확인해 주세요.");
      return;
    }
    setSaving(true);
    try {
      if (editingBooking) {
        await api(`/reservations/${editingBooking.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            startAt: `${day}T${toTime(start)}:00`,
            endAt: `${day}T${toTime(end)}:00`,
          }),
        });
      } else {
        await api("/reservations", {
          method: "POST",
          body: JSON.stringify({
            spaceId: roomId,
            startAt: `${day}T${toTime(start)}:00`,
            endAt: `${day}T${toTime(end)}:00`,
          }),
        });
      }
      const wasEditing = Boolean(editingBooking);
      setModalOpen(false);
      setEditingBooking(null);
      setPage("mine");
      refreshBookings();
      showMessage(`${room.name} ${toTime(start)}~${toTime(end)} ${wasEditing ? "예약 변경" : "예약 생성"}이 서버에 저장되었습니다.`);
    } catch (error) {
      refreshBookings();
      showMessage(error.message);
      if (error.status === 401) onLogout?.();
    } finally {
      setSaving(false);
    }
  };

  const cancelReservation = async () => {
    if (!cancelTarget || saving) return;
    setSaving(true);
    try {
      // 결제 전·후 모두 결제 쪽 취소 API 사용 (결제 완료 예약은 환불까지 처리)
      const res = await api(`/payments/reservations/${cancelTarget.id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: "고객 요청 취소" }),
      });
      setCancelTarget(null);
      setRefundQuote(null);
      refreshBookings();
      showMessage(
        res.refundAmount > 0
          ? `예약이 취소되었습니다. ${won(res.refundAmount)}(${res.refundRate}%)이 환불됩니다.`
          : "예약이 취소되었습니다. 해당 시간이 다시 예약 가능해집니다."
      );
    } catch (error) {
      showMessage(error.message);
      if (error.status === 401) onLogout?.();
    } finally {
      setSaving(false);
    }
  };

  const roomUsage = (targetRoomId) =>
    todayBookings
      .filter((b) => b.roomId === targetRoomId)
      .reduce(
        (sum, b) => {
          const window = getRoomHours(hours, targetRoomId);
          return sum + (window ? Math.max(0, Math.min(b.end, window.close) - Math.max(b.start, window.open)) : 0);
        },
        0
      );

  const refreshServerData = () => {
    refreshBookings();
    showMessage("서버 예약 정보를 다시 불러왔습니다. 실제 예약은 삭제되지 않습니다.");
  };

  const PAGE_TITLES = {
    home: "대시보드",
    booking: "공간 예약",
    spaces: "공간 둘러보기",
    mine: "나의 예약",
    stats: "이용 현황",
    settings: "설정",
    admin: "공간 관리",
  };

  const isAdmin = user?.role === "ADMIN";
  const menus = isAdmin ? [...MENU, { id: "admin", icon: "⚒", label: "공간 관리" }] : MENU;

  const openSpace = (spaceId) => {
    setSpaceFocus((f) => ({ id: spaceId, n: f.n + 1 }));
    goPage("spaces");
  };

  const browseSpaces = () => {
    setSpaceFocus((f) => ({ id: null, n: f.n + 1 }));
    goPage("spaces");
  };

  // 공간 상세의 "예약하기" → 선택 공간과 날짜를 예약 화면으로 전달
  const reserveSpace = (space, selectedDay) => {
    if (selectedDay) setDay(selectedDay);
    goPage("booking");
    const id = Number(space.id);
    setRoomId(id);
    setStart(540);
    setEnd(600);
    setEditingBooking(null);
    setModalOpen(true);
    refreshBookings();
  };

  // ========================================
  // 달력·빈자리 알림 (담당: 양가연)
  // ========================================

  // 달력의 시작 시간 / 🔔 빈자리 알림 → 공간·날짜·시간이 채워진 예약 창 열기
  const openPrefilled = (spaceId, date, startMin, endMin) => {
    const id = Number(spaceId);
    if (!rooms.some((r) => r.id === id)) {
      showMessage("지금은 예약할 수 없는 공간이에요.");
      return;
    }
    setDay(date);
    setPage("booking");
    setCancelTarget(null);
    setEditingBooking(null);
    setRoomId(id);
    setStart(startMin);
    setEnd(endMin ?? startMin + 60);
    setPurpose("팀 회의");
    setModalOpen(true);
    refreshBookings();
  };

  const openSlotFromNotification = (spaceId, startAt, endAt) =>
    openPrefilled(
      spaceId,
      startAt.slice(0, 10),
      minutesFromClock(startAt.slice(11)),
      endAt ? minutesFromClock(endAt.slice(11)) : null
    );

  const subscribeWaitlist = async (targetRoom, date, startMin, endMin) => {
    try {
      await api("/waitlist", {
        method: "POST",
        body: JSON.stringify({
          spaceId: targetRoom.id,
          startAt: `${date}T${toTime(startMin)}:00`,
          endAt: `${date}T${toTime(endMin)}:00`,
        }),
      });
      showMessage(`🔔 ${targetRoom.name} ${toTime(startMin)}~${toTime(endMin)} 빈자리 알림을 신청했어요. 자리가 나면 위쪽 종으로 알려 드려요.`);
    } catch (error) {
      showMessage(error.message);
      if (error.status === 401) onLogout?.();
    }
  };

  // 예약 창에 보여줄 금액 (서버와 같은 계산: 시간당 요금 × 분 / 60, 원 단위 버림)
  const estimatedPrice = Math.floor(((room?.pricePerHour ?? 10000) * Math.max(0, end - start)) / 60);

  return (
    <div className="app-shell">
      {/* 사이드바 */}
      <aside className="sidebar">
        <button
          className="brand"
          onClick={() => goPage("home")}
        >
          <span className="brand-symbol">◩</span>
          <span>
            <strong>OneSlot</strong>
            <small>Space for your time</small>
          </span>
        </button>

        <div className="workspace">
          <span className="workspace-avatar">O</span>
          <div>
            <strong>OneSlot Workspace</strong>
            <small>공간 예약 서비스</small>
          </div>
          <span className="workspace-check">✓</span>
        </div>

        <div className="menu-label">
          WORKSPACE
        </div>

        <nav className="sidebar-menu">
          {menus.map((menu) => (
            <button
              key={menu.id}
              className={
                page === menu.id ? "active" : ""
              }
              onClick={() => (menu.id === "spaces" ? browseSpaces() : goPage(menu.id))}
            >
              <span className="menu-icon">
                {menu.icon}
              </span>
              {menu.label}

              {menu.id === "mine" &&
                myBookings.length > 0 && (
                  <span className="menu-count">
                    {myBookings.length}
                  </span>
                )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-promo">
            <div className="promo-symbol">▦</div>
            <h3>필요한 공간, 필요한 만큼</h3>
            <p>
              10분 단위로 자유롭게
              <br />
              시간을 선택하세요.
            </p>
            <button
              onClick={() => {
                goPage("booking");
                openReservation();
              }}
            >
              예약하러 가기 →
            </button>
          </div>

          <div className="profile">
            <span className="profile-avatar">{user?.name?.slice(0, 1) ?? "ON"}</span>
            <div>
              <strong>{user?.name ?? "OneSlot 사용자"}</strong>
              <small>{isAdmin ? "관리자" : user?.loginId}</small>
            </div>
            <button className="os-logout" onClick={onLogout}>
              로그아웃
            </button>
          </div>
        </div>
      </aside>

      {/* 메인 */}
      <div className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace
            <span>›</span>
            <strong>{PAGE_TITLES[page]}</strong>
          </div>

          <div className="topbar-right">
            <span className="demo-badge">
              ● {user?.name ?? "사용자"} 님{isAdmin ? " · 관리자" : ""}
            </span>

            <NotificationBell
              api={api}
              refreshKey={syncVersion}
              onOpenSlot={openSlotFromNotification}
              onGoMine={() => goPage("mine")}
            />

            <button
              className="icon-button"
              title="도움말"
              onClick={() =>
                setShowHelp(!showHelp)
              }
            >
              ?
            </button>

            <span className="top-avatar">{user?.name?.slice(0, 1) ?? "ON"}</span>
          </div>
        </header>

        <main className="main-content">


          {!ready && (
            <div className="help-banner">
              <strong>{loading ? "서버 예약 데이터 불러오는 중" : "서버 연결 확인 필요"}</strong>
              <span>Spring Boot(8080) 실행 및 Vite /api 프록시를 확인하세요. 연결 전에는 예약할 수 없습니다.</span>
              <button onClick={refreshBookings}>다시 시도</button>
            </div>
          )}
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                ONESLOT WORKSPACE
              </div>
              <h1>{PAGE_TITLES[page]}</h1>
              <p>
                {page === "booking"
                  ? "원하는 공간과 이용 시간을 직접 선택해 보세요."
                  : page === "mine"
                  ? "예약 내역을 확인하고 취소할 수 있습니다."
                  : page === "spaces"
                  ? "날짜·시간·인원·지역으로 예약 가능한 공간을 찾아보세요."
                  : page === "admin"
                  ? "공간 정보, 운영 시간, 사진을 관리합니다."
                  : "효율적인 공간 이용을 위한 OneSlot 서비스"}
              </p>
            </div>

            {page !== "admin" && (
              <button
                className="primary-button"
                onClick={() => {
                  goPage("booking");
                  openReservation();
                }}
              >
                + 새 예약
              </button>
            )}
          </div>

          {/* 홈 (배너·요약은 대시보드에서만) */}
          {page === "home" && (
            <>
              <section className="hero-card">
                <div className="hero-text">
                  <span className="hero-tag">
                    SMART SPACE BOOKING
                  </span>
                  <h2>
                    공간은 자유롭게,
                    <br />
                    시간은 필요한 만큼.
                  </h2>
                  <p>
                    1시간 단위가 아닌 10분 단위로
                    <br />
                    시작과 종료 시간을 직접 선택하세요.
                  </p>
                  <button
                    onClick={() =>
                      openReservation()
                    }
                  >
                    원하는 시간 예약하기 →
                  </button>
                </div>

                <div className="hero-visual">
                  <div className="visual-circle" />
                  <div className="visual-card">
                    <span>✓ 예약 예시</span>
                    <strong>
                      09:00 — 10:10
                    </strong>
                    <small>
                      예약 예시 · 1시간 10분
                    </small>
                  </div>
                  <div className="visual-tag">
                    10분 단위 자유 예약 ✦
                  </div>
                </div>
              </section>

              <section className="summary-grid">
                <div className="summary-card">
                  <span className="summary-icon">▦</span>
                  <div>
                    <small>운영 중인 공간</small>
                    <strong>{spaceTotal === null ? "—" : `${spaceTotal}개`}</strong>
                  </div>
                </div>

                <div className="summary-card">
                  <span className="summary-icon">▣</span>
                  <div>
                    <small>선택 날짜 예약</small>
                    <strong>
                      {todayBookings.length}건
                    </strong>
                  </div>
                </div>

                <div className="summary-card">
                  <span className="summary-icon">✓</span>
                  <div>
                    <small>나의 예약</small>
                    <strong>
                      {myBookings.length}건
                    </strong>
                  </div>
                </div>
              </section>

              {/* RSV_UI_002 메인 인기 공간 */}
              <PopularSpaces onOpenSpace={openSpace} onSeeAll={browseSpaces} />
            </>
          )}

          {/* 공간 예약: 월간 달력 + 선택한 날의 시작 시간 (양가연) */}
          {page === "booking" && (
            <BookingCalendar
              api={api}
              rooms={rooms}
              day={day}
              onSelectDay={setDay}
              bookings={activeBookings}
              windows={Object.fromEntries(rooms.map((r) => [r.id, ready ? getRoomHours(hours, r.id) : null]))}
              ready={ready}
              refreshKey={syncVersion}
              onPickSlot={openPrefilled}
              onWaitlist={subscribeWaitlist}
            />
          )}

          {/* 예약 시간표 */}
          {(page === "home" ||
            page === "booking") && (
            <section className="content-card">
              <div className="section-header">
                <div>
                  <span className="eyebrow">
                    AVAILABILITY
                  </span>
                  <h2>공간별 예약 현황</h2>
                  <p>
                    초록색은 서버에 저장된 예약 시간입니다.
                    빈 공간을 클릭하면 예약할 수 있어요.
                  </p>
                </div>

                <button
                  className="text-button"
                  onClick={() =>
                    goPage("mine")
                  }
                >
                  나의 예약 보기 →
                </button>
              </div>

              <div className="toolbar">
                <div className="date-controls">
                  <button
                    onClick={() =>
                      setDay(addDays(day, -1))
                    }
                  >
                    ‹
                  </button>

                  <input
                    type="date"
                    value={day}
                    min={toDate(new Date())}
                    onChange={(e) =>
                      setDay(e.target.value)
                    }
                  />

                  <button
                    onClick={() =>
                      setDay(addDays(day, 1))
                    }
                  >
                    ›
                  </button>

                  <button
                    className="today-btn"
                    onClick={() =>
                      setDay(toDate(new Date()))
                    }
                  >
                    오늘
                  </button>
                </div>

                <div className="search-controls">
                  <input
                    placeholder="공간 이름 또는 위치 검색"
                    value={search}
                    onChange={(e) =>
                      setSearch(e.target.value)
                    }
                  />

                </div>
              </div>

              <div className="timeline-scroll">
                <div className="timeline-header">
                  <span>공간 / 시간</span>

                  <div className="timeline-hours">
                    {Array.from(
                      { length: (timelineClose - timelineOpen) / 60 + 1 },
                      (_, i) => (
                        <span key={i}>
                          {toTime(timelineOpen + i * 60)}
                        </span>
                      )
                    )}
                  </div>

                  <span />
                </div>

                {visibleRooms.map((r) => (
                  <ReservationTimeline
                    key={r.id}
                    room={r}
                    bookings={activeBookings}
                    day={day}
                    onSelect={openReservation}
                    hours={hours}
                    timelineOpen={timelineOpen}
                    timelineClose={timelineClose}
                    ready={ready}
                  />
                ))}

                {visibleRooms.length === 0 && (
                  <div className="empty-message">
                    검색 결과가 없습니다.
                  </div>
                )}
              </div>

              <div className="timeline-legend">
                <span>
                  <i className="legend-dot busy" />
                  예약 중
                </span>

                <span>
                  <i className="legend-dot my" />
                  내 예약
                </span>

                <span>
                  <i className="legend-dot free" />
                  예약 가능
                </span>

                <span className="legend-note">
                  회색: 운영시간 외·지난 시간
                  · 10분 단위
                </span>
              </div>
            </section>
          )}

          {/* RSV_UI_005·006 공간 검색·상세 (실제 API) */}
          {page === "spaces" && (
            <SpaceSearch
              key={spaceFocus.n}
              initialSpaceId={spaceFocus.id}
              onReserve={reserveSpace}
            />
          )}

          {/* RSV_UI_009 관리자 공간 관리 */}
          {page === "admin" && isAdmin && <AdminSpaces onMessage={showMessage} />}

          {/* 나의 예약 */}
          {page === "mine" && (
            <section className="content-card">
              <div className="section-header">
                <div>
                  <span className="eyebrow">
                    MY RESERVATIONS
                  </span>
                  <h2>예약 내역</h2>
                  <p>
                    예약을 취소하면 해당 시간이
                    다시 예약 가능해집니다.
                  </p>
                </div>

                <button
                  className="text-button"
                  onClick={() =>
                    goPage("booking")
                  }
                >
                  + 예약 추가
                </button>
              </div>

              {myBookings.length === 0 ? (
                <div className="empty-state">
                  <div>▦</div>
                  <h3>아직 예약 내역이 없어요.</h3>
                  <p>
                    필요한 시간만큼 자유롭게
                    예약해 보세요.
                  </p>
                  <button
                    className="primary-button"
                    onClick={() =>
                      goPage("booking")
                    }
                  >
                    공간 예약하기
                  </button>
                </div>
              ) : (
                <div className="reservation-list">
                  {myBookings.map((b) => {
                    const targetRoom =
                      roomLabel(rooms, b.roomId);

                    return (
                      <div
                        className="reservation-item"
                        key={b.id}
                      >
                        <RoomIcon
                          room={targetRoom}
                        />

                        <div className="reservation-info">
                          <strong>
                            {targetRoom.name}
                          </strong>

                          <span>
                            {b.day}
                            {" · "}
                            {toTime(b.start)}
                            ~
                            {toTime(b.end)}
                          </span>

                          <small>
                            {durationText(
                              b.start,
                              b.end
                            )}
                            {" · "}
                            {won(b.totalPrice)}
                            {b.status === "PENDING_PAYMENT" && (
                              remainingText(b.expiresAt, nowMs)
                                ? ` · 결제 남은 시간 ${remainingText(b.expiresAt, nowMs)}`
                                : " · 결제 시간 만료"
                            )}
                          </small>
                        </div>

                        <span className="status-label">
                          {b.status === "PENDING_PAYMENT" ? "결제 대기"
                            : b.status === "CONFIRMED" ? "예약 확정"
                            : b.status === "EXPIRED" ? "예약 만료"
                            : b.status === "COMPLETED" ? "이용 완료" : b.status}
                        </span>

                        {b.status === "PENDING_PAYMENT" && (
                          <button
                            className="primary-button"
                            disabled={
                              Boolean(payingId) ||
                              !remainingText(b.expiresAt, nowMs)
                            }
                            onClick={() => startPayment(b)}
                          >
                            {payingId === b.id ? "결제창 여는 중..." : "결제하기"}
                          </button>
                        )}

                        <button
                          className="small-outline"
                          disabled={saving || b.status !== "PENDING_PAYMENT"}
                          onClick={() => openEditReservation(b)}
                        >
                          예약 변경
                        </button>

                        <button
                          className="cancel-button"
                          onClick={() =>
                            openCancel(b)
                          }
                        >
                          예약 취소
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {cancelledBookings.length > 0 && (
                <details className="cancelled-section">
                  {/* 평소엔 접어 두고, 누르면 펼쳐짐 */}
                  <summary style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ color: "#93a298", fontSize: 12 }}>▸</span>
                    <h3 style={{ margin: 0 }}>취소·만료된 예약 ({cancelledBookings.length})</h3>
                    <span style={{ fontSize: 11, color: "#a5b1a8" }}>눌러서 펼치기·접기</span>
                  </summary>

                  {[...cancelledBookings]
                    .sort((a, b) => `${b.day}${pad(b.start)}`.localeCompare(`${a.day}${pad(a.start)}`))
                    .map((b) => (
                    <div
                      className="cancelled-item"
                      key={b.id}
                    >
                      <span>
                        {
                          roomLabel(rooms, b.roomId).name
                        }
                        {" · "}
                        {b.day}
                        {" · "}
                        {toTime(b.start)}
                        ~
                        {toTime(b.end)}
                      </span>
                      <strong>{b.status === "EXPIRED" ? "예약 만료" : "취소 완료"}</strong>
                    </div>
                  ))}
                </details>
              )}
            </section>
          )}

          {/* 이용 현황 */}
          {page === "stats" && (
            <section className="content-card">
              <div className="section-header">
                <div>
                  <span className="eyebrow">
                    SPACE INSIGHTS
                  </span>
                  <h2>공간 이용 현황</h2>
                  <p>
                    선택한 날짜의 예약 시간을
                    확인할 수 있습니다.
                  </p>
                </div>

                <input
                  type="date"
                  value={day}
                  onChange={(e) =>
                    setDay(e.target.value)
                  }
                  className="stats-date"
                />
              </div>

              <div className="usage-list">
                {rooms.map((r) => {
                  const used =
                    roomUsage(r.id);
                  const window = ready ? getRoomHours(hours, r.id) : null;
                  const percent = window ? Math.min(100, Math.round(used / (window.close - window.open) * 100)) : 0;

                  return (
                    <div
                      className="usage-item"
                      key={r.id}
                    >
                      <div className="usage-name">
                        <strong>{r.name}</strong>
                        <small>
                          {durationText(
                            0,
                            used
                          )}{" "}
                          예약됨
                        </small>
                      </div>

                      <div className="usage-track">
                        <div
                          style={{
                            width: `${percent}%`,
                            backgroundColor:
                              r.color,
                          }}
                        />
                      </div>

                      <strong>{percent}%</strong>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 설정 */}
          {page === "settings" && (
            <section className="content-card">
              <div className="section-header">
                <div>
                  <span className="eyebrow">
                    BOOKING RULES
                  </span>
                  <h2>예약 서비스 설정</h2>
                  <p>
                    공간별 실제 운영 기준입니다.
                  </p>
                </div>
              </div>

              <div className="setting-grid">
                <div>
                  <span>◷</span>
                  <strong>운영 시간</strong>
                  <small>공간별·요일별 운영시간</small>
                </div>

                <div>
                  <span>▦</span>
                  <strong>예약 단위</strong>
                  <small>10분 간격</small>
                </div>

                <div>
                  <span>✓</span>
                  <strong>중복 예약</strong>
                  <small>겹치는 시간 차단</small>
                </div>

                <div>
                  <span>×</span>
                  <strong>예약 취소</strong>
                  <small>나의 예약에서 취소</small>
                </div>
              </div>

              <div className="setting-alert">
                  <strong>백엔드 API 연동 안내</strong>

                <p>
                  예약 생성·조회·취소는 MariaDB에 저장됩니다.
                  로그인한 사용자 정보를 기준으로 예약을 처리합니다.
                  결제·환불은 별도 연동 대상입니다.
                </p>

                <button
                  className="small-outline"
                  onClick={refreshServerData}
                >
                  서버 데이터 새로고침
                </button>
              </div>
            </section>
          )}

          <footer className="footer">
            <span>© 2026 OneSlot</span>
            <span>
              Space for your time
            </span>
          </footer>
        </main>
      </div>

{/* 상세 이용 안내 팝업 */}
{showHelp && (
  <div
    className="modal-backdrop"
    onMouseDown={(e) => {
      if (e.target === e.currentTarget) {
        setShowHelp(false);
      }
    }}
  >
    <div
      className="guide-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-title"
    >
      <div className="guide-header">
        <div>
          <span className="eyebrow">ONESLOT USER GUIDE</span>
          <h2 id="guide-title">OneSlot 이용 가이드</h2>
          <p>
            공간 검색부터 예약, 이용 현황 확인,
            예약 취소까지 안내해 드립니다.
          </p>
        </div>

        <button
          className="modal-close"
          aria-label="도움말 닫기"
          onClick={() => setShowHelp(false)}
        >
          ✕
        </button>
      </div>

      <div className="guide-body">
        <section className="guide-section">
          <h3>01. 공간 예약하기</h3>
          <ol>
            <li>
              왼쪽 메뉴에서 <strong>공간 예약</strong>을
              선택합니다.
            </li>
            <li>
              예약하려는 날짜를 선택합니다.
              날짜 좌우의 화살표로 다른 날짜를
              확인할 수도 있습니다.
            </li>
            <li>
              공간별 예약 현황에서 원하는 공간의
              <strong> 예약</strong> 버튼을 누르거나
              빈 시간대를 클릭합니다.
            </li>
            <li>
              예약 팝업에서 공간, 날짜,
              시작 시간, 종료 시간, 사용 목적을
              입력합니다.
            </li>
            <li>
              선택한 시간이 예약 가능하면
              <strong> 예약 확정하기</strong>를
              클릭합니다.
            </li>
            <li>
              예약이 완료되면
              <strong> 나의 예약</strong> 메뉴에서
              확인할 수 있습니다.
            </li>
          </ol>
        </section>

        <section className="guide-section">
          <h3>02. 예약 시간 선택 기준</h3>

          <div className="guide-rule-grid">
            <div>
              <span>운영 시간</span>
              <strong>공간별·요일별 운영시간</strong>
            </div>

            <div>
              <span>예약 시간 단위</span>
              <strong>10분 간격</strong>
            </div>

            <div>
              <span>최소 예약 시간</span>
              <strong>10분</strong>
            </div>

            <div>
              <span>예약 가능 조건</span>
              <strong>중복되지 않는 시간</strong>
            </div>
          </div>

          <p>
            시작 시간과 종료 시간을 각각 직접
            선택할 수 있습니다. 반드시 1시간 단위로
            예약할 필요는 없습니다.
          </p>

          <div className="guide-example">
            <strong>예약 예시</strong>
            <div className="guide-time-bars">
              <div className="guide-time-booked">
                09:00 ~ 10:10
                <small>기존 예약</small>
              </div>
              <div className="guide-time-free">
                10:10 ~ 11:00
                <small>새 예약 가능</small>
              </div>
            </div>
            <p>
              첫 번째 사용자가 09:00부터
              10:10까지 이용한다면, 다른 사용자는
              10:10부터 바로 예약할 수 있습니다.
            </p>
          </div>
        </section>

        <section className="guide-section">
          <h3>03. 예약 현황 시간표 보는 방법</h3>

          <div className="guide-legend">
            <span>
              <i className="guide-dot reserved" />
              다른 사용자가 예약한 시간
            </span>
            <span>
              <i className="guide-dot mine" />
              내가 예약한 시간
            </span>
            <span>
              <i className="guide-dot available" />
              예약 가능한 시간
            </span>
          </div>

          <p>
            같은 공간에서 기존 예약과 시간이
            겹치면 예약할 수 없습니다.
            예약 종료 시각과 새 예약 시작 시각이
            같은 것은 허용됩니다.
          </p>

          <p>
            오늘 날짜에 이미 지난 시간은
            예약할 수 없습니다.
          </p>
        </section>

        <section className="guide-section">
          <h3>04. 예약 내역 조회 및 취소</h3>

          <ol>
            <li>
              왼쪽 메뉴에서
              <strong> 나의 예약</strong>을 클릭합니다.
            </li>
            <li>
              예약한 공간, 날짜, 시작·종료 시간,
              이용 시간을 확인합니다. 시간 변경은 <strong>예약 변경</strong> 버튼에서 할 수 있습니다.
            </li>
            <li>
              취소할 예약의
              <strong> 예약 취소</strong> 버튼을
              누릅니다.
            </li>
            <li>
              확인 창에서
              <strong> 예약 취소</strong>를
              다시 클릭합니다.
            </li>
            <li>
              취소한 예약은 취소 내역에 표시되며
              해당 시간은 다시 예약 가능 상태가 됩니다.
            </li>
          </ol>

          <div className="guide-notice">
            실제 서비스의 결제 취소·환불 정책은 팀 결제 기능과 통합한 후 적용됩니다.
            예약은 로그인한 사용자 기준으로 처리됩니다.
          </div>
        </section>

        <section className="guide-section">
          <h3>05. 메뉴별 기능 안내</h3>

          <div className="guide-menu-table">
            <div>
              <strong>대시보드</strong>
              <span>
                전체 공간 수, 선택 날짜의 예약 현황,
                나의 예약 건수를 확인합니다.
              </span>
            </div>
            <div>
              <strong>공간 예약</strong>
              <span>
                날짜별 시간표를 확인하고
                원하는 시간을 예약합니다.
              </span>
            </div>
            <div>
              <strong>공간 둘러보기</strong>
              <span>
                공간별 위치, 수용 인원, 시설을
                확인하고 예약 화면으로 이동합니다.
              </span>
            </div>
            <div>
              <strong>나의 예약</strong>
              <span>
                현재 예약 내역을 확인하고
                예약을 변경하거나 취소합니다.
              </span>
            </div>
            <div>
              <strong>이용 현황</strong>
              <span>
                선택 날짜의 공간별 예약 시간과
                이용률을 확인합니다.
              </span>
            </div>
            <div>
              <strong>설정</strong>
              <span>
                예약 운영 기준을 확인하고
                서버 데이터를 새로고침합니다.
              </span>
            </div>
          </div>
        </section>

        <section className="guide-section">
          <h3>06. 꼭 알아두세요</h3>

          <div className="guide-notice">
            <strong>예약 API 연동 테스트 버전입니다.</strong>
            <p>예약 생성·조회·취소는 Spring Boot 및 MariaDB를 사용합니다.</p>
            <p>로그인 사용자 정보가 예약에 적용됩니다.
            결제·환불 기능은 별도 연동이 필요합니다.</p>
          </div>
        </section>
      </div>

      <div className="guide-footer">
        <span>OneSlot · 사용자 이용 안내</span>
        <button
          className="primary-button"
          onClick={() => setShowHelp(false)}
        >
          확인했습니다
        </button>
      </div>
    </div>
  </div>
)}

      {/* 예약 팝업 */}
      {modalOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (
              e.target === e.currentTarget
            ) {
              setModalOpen(false);
            }
          }}
        >
          <div className="reservation-modal">
            <div className="modal-heading">
              <div>
                <span className="eyebrow">
                  NEW BOOKING
                </span>
                <h2>{editingBooking ? "예약 시간 변경" : "공간 예약하기"}</h2>
                <p>
                  시작·종료 시간을
                  10분 단위로 선택하세요.
                </p>
              </div>

              <button
                className="modal-close"
                onClick={() =>
                  setModalOpen(false)
                }
              >
                ✕
              </button>
            </div>

            <div className="modal-body">
              <label className="form-field">
                <span>예약 공간</span>
                <select
                  value={roomId}
                  onChange={(e) =>
                    setRoomId(
                      Number(e.target.value)
                    )
                  }
                >
                  {!room && <option value={roomId ?? ""} disabled>공간을 선택하세요</option>}
                  {rooms.map((r) => (
                    <option
                      value={r.id}
                      key={r.id}
                      disabled={!!editingBooking && r.id !== editingBooking.roomId}
                    >
                      {r.name} · {r.capacity}명
                    </option>
                  ))}
                </select>
              </label>

              <label className="form-field">
                <span>이용 날짜</span>
                <input
                  type="date"
                  min={toDate(new Date())}
                  value={day}
                  onChange={(e) =>
                    setDay(e.target.value)
                  }
                />
              </label>

              {!ready ? <div className="warning-box">운영시간을 불러오는 중이거나 조회에 실패했습니다.</div> : !room ? <div className="warning-box">현재 운영 중이지 않은 공간입니다. 다른 공간을 선택해 주세요.</div> : !selectedHours ? <div className="warning-box">해당 날짜에는 운영하지 않는 공간입니다.</div> : <p>운영시간: {toTime(selectedHours.open)} ~ {toTime(selectedHours.close)}</p>}
              <div className="time-input-grid">
                <label className="form-field">
                  <span>시작 시간</span>

                  <select
                    disabled={!ready || !selectedHours}
                    value={start}
                    onChange={(e) => {
                      const nextStart =
                        Number(
                          e.target.value
                        );

                      setStart(nextStart);

                      if (
                        end <= nextStart
                      ) {
                        setEnd(
                          nextStart + STEP
                        );
                      }
                    }}
                  >
                    {OPTIONS.slice(0, -1).map(
                      (minute) => (
                        <option
                          value={minute}
                          key={minute}
                        >
                          {toTime(minute)}
                        </option>
                      )
                    )}
                  </select>
                </label>

                <label className="form-field">
                  <span>종료 시간</span>

                  <select
                    disabled={!ready || !selectedHours}
                    value={end}
                    onChange={(e) =>
                      setEnd(
                        Number(
                          e.target.value
                        )
                      )
                    }
                  >
                    {OPTIONS.filter(
                      (minute) =>
                        minute > start
                    ).map((minute) => (
                      <option
                        key={minute}
                        value={minute}
                      >
                        {toTime(minute)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="duration-panel">
                <span>◷</span>
                <div>
                  <strong>
                    {toTime(start)} ~{" "}
                    {toTime(end)}
                  </strong>
                  <small>
                    총{" "}
                    {durationText(
                      start,
                      end
                    )}{" "}
                    이용
                  </small>
                </div>
              </div>

              {!editingBooking && (
                <div className="oc-price">
                  <span>
                    예약 금액
                    <small>
                      시간당 {Number(room?.pricePerHour ?? 10000).toLocaleString("ko-KR")}원 × {durationText(start, end)}
                    </small>
                  </span>
                  <strong>{won(estimatedPrice)}</strong>
                </div>
              )}

              {conflict && (
                <div className="warning-box">
                  이미{" "}
                  {toTime(conflict.start)}
                  ~
                  {toTime(conflict.end)}
                  에 예약이 있습니다.
                  다른 시간을 선택해 주세요.
                </div>
              )}

              {!isFuture(day, start) && (
                <div className="warning-box">
                  지난 시간에는 예약할 수
                  없습니다.
                </div>
              )}

              <label className="form-field">
                <span>사용 목적</span>
                <input
                  value={purpose}
                  onChange={(e) =>
                    setPurpose(
                      e.target.value
                    )
                  }
                  placeholder="회의 목적을 입력하세요"
                  maxLength={60}
                />
              </label>

              <div className="booking-hint">
                {editingBooking
                  ? "✓ 앞 예약이 10:10에 끝나면 다음 예약은 10:10부터 가능합니다."
                  : "⏱ 예약 후 10분 안에 결제해야 확정돼요. (나의 예약 → 결제하기)"}
              </div>
            </div>

            <div className="modal-actions">
              <button
                className="secondary-button"
                onClick={() =>
                  setModalOpen(false)
                }
              >
                닫기
              </button>

              <button
                className="primary-button"
                disabled={!canReserve}
                onClick={
                  createReservation
                }
              >
                  {saving ? "저장 중..." : canReserve
                    ? (editingBooking ? "변경 저장하기" : "예약 요청하기")
                  : "예약 불가능"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 취소 확인 팝업 */}
      {cancelTarget && (
        <div className="modal-backdrop">
          <div className="cancel-modal">
            <div className="cancel-symbol">
              ×
            </div>

            <h2>예약을 취소할까요?</h2>

            <p>
              {
                roomLabel(rooms, cancelTarget.roomId).name
              }
            </p>

            <strong>
              {cancelTarget.day}
              <br />
              {toTime(
                cancelTarget.start
              )}
              {" ~ "}
              {toTime(
                cancelTarget.end
              )}
            </strong>

            {cancelTarget.status === "CONFIRMED" ? (
              <small>
                {!refundQuote
                  ? "예상 환불 금액을 확인하는 중..."
                  : refundQuote.error
                    ? refundQuote.error
                    : `결제 ${won(refundQuote.paidAmount)} 중 ${won(refundQuote.refundAmount)}(${refundQuote.refundRate}%) 환불 예정`}
                <br />
                이용 24시간 전까지 100%, 이후 50% 환불
              </small>
            ) : (
              <small>
                취소하면 해당 시간을
                다른 사용자가 예약할 수 있습니다.
              </small>
            )}

            <div className="cancel-actions">
              <button
                className="secondary-button"
                onClick={() => {
                  setCancelTarget(null);
                  setRefundQuote(null);
                }}
              >
                유지하기
              </button>

              <button
                className="danger-button"
                disabled={
                  saving ||
                  (cancelTarget.status === "CONFIRMED" &&
                    (!refundQuote || Boolean(refundQuote.error)))
                }
                onClick={
                  cancelReservation
                }
              >
                {saving ? "처리 중..." : "예약 취소"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 알림 */}
      {notice && (
        <div
          className="toast-message"
          role="status"
        >
          <span>✓</span>
          {notice}
          <button
            onClick={() =>
              setNotice("")
            }
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}