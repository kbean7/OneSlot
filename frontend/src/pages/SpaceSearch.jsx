// RSV_UI_005 공간 목록·검색 + RSV_UI_006 공간 상세 (담당: 박경빈)
import { useEffect, useState } from "react";
import SpaceCard from "../components/SpaceCard.jsx";
import { request } from "../lib/api.js";
import { timeOptions, todayString } from "../lib/format.js";
import SpaceDetail from "./SpaceDetail.jsx";

const TIMES = timeOptions(6, 24);
const PAGE_SIZE = 12;
const EMPTY_FILTER = { date: "", start: "", end: "", people: "", location: "", sort: "" };

function checkFilter(f) {
  if ((f.start || f.end) && !f.date) return "시간으로 검색하려면 날짜를 먼저 선택하세요.";
  if ((f.start && !f.end) || (!f.start && f.end)) return "시작·종료 시간을 모두 선택하세요.";
  if (f.start && f.end && f.start >= f.end) return "종료 시간은 시작 시간보다 늦어야 합니다.";
  if (f.people && (Number(f.people) < 1 || Number(f.people) > 100)) return "인원은 1~100명으로 입력하세요.";
  return "";
}

export default function SpaceSearch({ initialSpaceId = null, onReserve }) {
  const [draft, setDraft] = useState(EMPTY_FILTER); // 입력 중인 조건
  const [filter, setFilter] = useState(EMPTY_FILTER); // 실제로 검색한 조건
  const [page, setPage] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detailId, setDetailId] = useState(initialSpaceId);

  useEffect(() => {
    let live = true;
    request("/spaces", { query: { ...filter, page, size: PAGE_SIZE } })
      .then((data) => {
        if (!live) return;
        setResult(data);
        setError("");
      })
      .catch((err) => live && setError(err.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [filter, page]);

  const set = (key) => (e) => setDraft((d) => ({ ...d, [key]: e.target.value }));

  const search = (e) => {
    e.preventDefault();
    const message = checkFilter(draft);
    if (message) {
      setError(message);
      return;
    }
    setLoading(true);
    setFilter({ ...draft, location: draft.location.trim() });
    setPage(0);
  };

  const reset = () => {
    setDraft(EMPTY_FILTER);
    setLoading(true);
    setFilter(EMPTY_FILTER);
    setPage(0);
  };

  const changeSort = (e) => {
    const sort = e.target.value;
    setDraft((d) => ({ ...d, sort }));
    setLoading(true);
    setFilter((f) => ({ ...f, sort }));
    setPage(0);
  };

  const goPage = (n) => {
    setLoading(true);
    setPage(n);
  };

  if (detailId != null) {
    return (
      <SpaceDetail
        spaceId={detailId}
        date={filter.date}
        onBack={() => setDetailId(null)}
        onReserve={onReserve}
      />
    );
  }

  const spaces = result?.content ?? [];
  const searchedByTime = filter.date && filter.start;

  return (
    <>
      <section className="content-card">
        <div className="section-header">
          <div>
            <span className="eyebrow">FIND YOUR SPACE</span>
            <h2>공간 검색</h2>
            <p>날짜와 시간을 고르면 그 시간에 예약 가능한 공간만 보여 드려요.</p>
          </div>
        </div>

        <form className="os-search" onSubmit={search}>
          <label className="os-field">
            <span>날짜</span>
            <input type="date" min={todayString()} value={draft.date} onChange={set("date")} />
          </label>
          <label className="os-field">
            <span>시작</span>
            <select value={draft.start} onChange={set("start")}>
              <option value="">선택 안 함</option>
              {TIMES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="os-field">
            <span>종료</span>
            <select value={draft.end} onChange={set("end")}>
              <option value="">선택 안 함</option>
              {TIMES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="os-field">
            <span>인원</span>
            <input
              type="number"
              min="1"
              max="100"
              placeholder="명"
              value={draft.people}
              onChange={set("people")}
            />
          </label>
          <label className="os-field os-grow">
            <span>지역</span>
            <input placeholder="예) 강남, 본관" value={draft.location} onChange={set("location")} />
          </label>
          <div className="os-search-actions">
            <button type="button" className="secondary-button" onClick={reset}>
              초기화
            </button>
            <button className="primary-button">검색</button>
          </div>
        </form>
        {error && <div className="os-alert os-alert-error">{error}</div>}
      </section>

      <section className="content-card">
        <div className="section-header">
          <div>
            <h2>
              검색 결과 <span className="os-count">{result?.totalElements ?? 0}</span>
            </h2>
            <p>
              {searchedByTime
                ? `${filter.date} ${filter.start}~${filter.end}에 예약 가능한 공간입니다.`
                : filter.date
                ? `${filter.date}에 운영하는 공간입니다.`
                : "운영 중인 모든 공간입니다."}
            </p>
          </div>
          <select className="os-sort" value={filter.sort} onChange={changeSort}>
            <option value="">최신 등록순</option>
            <option value="price_asc">낮은 가격순</option>
            <option value="price_desc">높은 가격순</option>
            <option value="capacity">수용 인원순</option>
          </select>
        </div>

        {loading && <div className="empty-message">불러오는 중…</div>}
        {!loading && spaces.length === 0 && (
          <div className="empty-state">
            <div>⌕</div>
            <h3>조건에 맞는 공간이 없어요.</h3>
            <p>날짜·시간이나 인원 조건을 바꿔 보세요.</p>
          </div>
        )}
        {!loading && spaces.length > 0 && (
          <div className="room-grid">
            {spaces.map((s) => (
              <SpaceCard key={s.id} space={s} onOpen={setDetailId} />
            ))}
          </div>
        )}

        {result && result.totalPages > 1 && (
          <Pagination page={result.page} totalPages={result.totalPages} onChange={goPage} />
        )}
      </section>
    </>
  );
}

export function Pagination({ page, totalPages, onChange }) {
  return (
    <div className="os-pagination">
      <button disabled={page === 0} onClick={() => onChange(page - 1)}>
        ‹ 이전
      </button>
      {Array.from({ length: totalPages }, (_, i) => (
        <button key={i} className={i === page ? "active" : ""} onClick={() => onChange(i)}>
          {i + 1}
        </button>
      ))}
      <button disabled={page >= totalPages - 1} onClick={() => onChange(page + 1)}>
        다음 ›
      </button>
    </div>
  );
}
