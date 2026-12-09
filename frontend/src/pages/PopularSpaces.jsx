// RSV_UI_002 메인 - 인기 공간 (담당: 박경빈)
import { useEffect, useState } from "react";
import SpaceCard from "../components/SpaceCard.jsx";
import { request } from "../lib/api.js";

export default function PopularSpaces({ onOpenSpace, onSeeAll }) {
  const [spaces, setSpaces] = useState([]);
  const [state, setState] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    request("/spaces/popular", { query: { limit: 4 } })
      .then((list) => {
        if (!live) return;
        setSpaces(list || []);
        setState("ready");
      })
      .catch((err) => {
        if (!live) return;
        setError(err.message);
        setState("error");
      });
    return () => {
      live = false;
    };
  }, []);

  return (
    <section className="content-card">
      <div className="section-header">
        <div>
          <span className="eyebrow">POPULAR SPACES</span>
          <h2>인기 공간</h2>
          <p>최근 30일 동안 예약이 많았던 공간이에요.</p>
        </div>
        <button className="text-button" onClick={onSeeAll}>
          전체 공간 검색 →
        </button>
      </div>

      {state === "loading" && <div className="empty-message">불러오는 중…</div>}
      {state === "error" && <div className="os-alert os-alert-error">{error}</div>}
      {state === "ready" && spaces.length === 0 && (
        <div className="empty-message">아직 등록된 공간이 없습니다.</div>
      )}
      {state === "ready" && spaces.length > 0 && (
        <div className="room-grid">
          {spaces.map((s, i) => (
            <SpaceCard key={s.id} space={s} badge={`TOP ${i + 1}`} onOpen={onOpenSpace} />
          ))}
        </div>
      )}
    </section>
  );
}
