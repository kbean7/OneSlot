// RSV_UI_009 관리자 공간 관리 (담당: 박경빈)
import { useEffect, useState } from "react";
import { request } from "../../lib/api.js";
import { placeholderColor, won } from "../../lib/format.js";
import { Pagination } from "../SpaceSearch.jsx";
import AdminSpaceForm from "./AdminSpaceForm.jsx";

const PAGE_SIZE = 10;

export default function AdminSpaces({ onMessage }) {
  const [mode, setMode] = useState({ view: "list" }); // list | form(id?)
  const [keywordDraft, setKeywordDraft] = useState("");
  const [query, setQuery] = useState({ keyword: "", active: "" });
  const [page, setPage] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [togglingId, setTogglingId] = useState(null);

  useEffect(() => {
    if (mode.view !== "list") return;
    let live = true;
    request("/admin/spaces", { query: { ...query, page, size: PAGE_SIZE } })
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
  }, [mode.view, query, page, reload]);

  const refresh = () => {
    setLoading(true);
    setReload((n) => n + 1);
  };

  const search = (e) => {
    e.preventDefault();
    setLoading(true);
    setQuery((q) => ({ ...q, keyword: keywordDraft.trim() }));
    setPage(0);
  };

  const changeActiveFilter = (e) => {
    const active = e.target.value;
    setLoading(true);
    setQuery((q) => ({ ...q, active }));
    setPage(0);
  };

  const toggleActive = async (space) => {
    const next = !space.active;
    if (!next && !window.confirm(`'${space.name}'을(를) 비활성으로 바꿀까요?\n사용자 검색에서 보이지 않게 됩니다.`)) {
      return;
    }
    setTogglingId(space.id);
    try {
      await request(`/admin/spaces/${space.id}/active`, { method: "PATCH", body: { active: next } });
      onMessage?.(`${space.name}: ${next ? "활성" : "비활성"}으로 바꿨습니다.`);
      refresh();
    } catch (err) {
      onMessage?.(err.message);
    } finally {
      setTogglingId(null);
    }
  };

  if (mode.view === "form") {
    return (
      <AdminSpaceForm
        spaceId={mode.id ?? null}
        onCreated={(id) => setMode({ view: "form", id })}
        onBack={() => {
          setMode({ view: "list" });
          refresh();
        }}
        onMessage={onMessage}
      />
    );
  }

  const spaces = result?.content ?? [];

  return (
    <section className="content-card">
      <div className="section-header">
        <div>
          <span className="eyebrow">ADMIN · SPACES</span>
          <h2>공간 관리</h2>
          <p>공간을 등록·수정하고, 운영하지 않는 공간은 비활성으로 바꿔 주세요.</p>
        </div>
        <button className="primary-button" onClick={() => setMode({ view: "form" })}>
          + 공간 등록
        </button>
      </div>

      <form className="os-admin-toolbar" onSubmit={search}>
        <input
          placeholder="공간명 또는 지역 검색"
          value={keywordDraft}
          onChange={(e) => setKeywordDraft(e.target.value)}
        />
        <select value={query.active} onChange={changeActiveFilter}>
          <option value="">전체 상태</option>
          <option value="true">활성</option>
          <option value="false">비활성</option>
        </select>
        <button className="secondary-button">검색</button>
      </form>

      {error && <div className="os-alert os-alert-error">{error}</div>}

      <div className="os-table-wrap">
        <table className="os-table">
          <thead>
            <tr>
              <th>사진</th>
              <th>공간명</th>
              <th>지역</th>
              <th>수용 인원</th>
              <th>시간당 요금</th>
              <th>상태</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={7} className="os-table-empty">
                  불러오는 중…
                </td>
              </tr>
            )}
            {!loading && spaces.length === 0 && (
              <tr>
                <td colSpan={7} className="os-table-empty">
                  등록된 공간이 없습니다.
                </td>
              </tr>
            )}
            {!loading &&
              spaces.map((s) => (
                <tr key={s.id} className={s.active ? "" : "inactive"}>
                  <td>
                    <div className="os-table-thumb" style={{ backgroundColor: placeholderColor(s.id) }}>
                      {s.thumbnailUrl && <img src={s.thumbnailUrl} alt="" />}
                    </div>
                  </td>
                  <td>
                    <strong>{s.name}</strong>
                  </td>
                  <td>{s.location}</td>
                  <td>{s.capacity}명</td>
                  <td>{won(s.pricePerHour)}</td>
                  <td>
                    <button
                      className={`os-toggle ${s.active ? "on" : ""}`}
                      disabled={togglingId === s.id}
                      onClick={() => toggleActive(s)}
                      title="클릭해서 활성/비활성 전환"
                    >
                      {s.active ? "활성" : "비활성"}
                    </button>
                  </td>
                  <td>
                    <button className="text-button" onClick={() => setMode({ view: "form", id: s.id })}>
                      수정
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {result && result.totalPages > 1 && (
        <Pagination
          page={result.page}
          totalPages={result.totalPages}
          onChange={(n) => {
            setLoading(true);
            setPage(n);
          }}
        />
      )}
    </section>
  );
}
