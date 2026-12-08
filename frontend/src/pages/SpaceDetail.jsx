// RSV_UI_006 공간 상세 - 정보 영역 (담당: 박경빈)
// 예약 캘린더 영역은 예약 파트에서 붙입니다. 여기서는 "예약하기" 버튼으로 넘겨 줍니다.
import { useEffect, useState } from "react";
import { SpacePicture } from "../components/SpaceCard.jsx";
import { request } from "../lib/api.js";
import { DAY_NAMES, hhmm, todayString, won } from "../lib/format.js";

export default function SpaceDetail({ spaceId, date, onBack, onReserve }) {
  const [space, setSpace] = useState(null);
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState(0);
  const [day, setDay] = useState(date || todayString());
  const [hours, setHours] = useState(null);

  useEffect(() => {
    let live = true;
    request(`/spaces/${spaceId}`)
      .then((data) => live && setSpace(data))
      .catch((err) => live && setError(err.message));
    return () => {
      live = false;
    };
  }, [spaceId]);

  useEffect(() => {
    if (!day) return;
    let live = true;
    request(`/spaces/${spaceId}/hours`, { query: { date: day } })
      .then((data) => live && setHours(data))
      .catch(() => live && setHours(null));
    return () => {
      live = false;
    };
  }, [spaceId, day]);

  if (error) {
    return (
      <section className="content-card">
        <button className="text-button" onClick={onBack}>
          ‹ 목록으로
        </button>
        <div className="os-alert os-alert-error">{error}</div>
      </section>
    );
  }
  if (!space) return <div className="empty-message">불러오는 중…</div>;

  const images = space.images ?? [];
  const current = images[photo];

  return (
    <section className="content-card os-detail">
      <button className="text-button" onClick={onBack}>
        ‹ 목록으로
      </button>

      <div className="os-detail-grid">
        <div>
          <div className="os-gallery-main">
            <SpacePicture space={space} url={current?.url ?? null} />
          </div>
          {images.length > 1 && (
            <div className="os-thumbs">
              {images.map((img, i) => (
                <button
                  key={img.id}
                  className={i === photo ? "active" : ""}
                  onClick={() => setPhoto(i)}
                >
                  <img src={img.url} alt={`${space.name} 사진 ${i + 1}`} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="os-detail-info">
          <span className="eyebrow">SPACE DETAIL</span>
          <h2>{space.name}</h2>
          <p className="room-location">⌖ {space.location}</p>

          <dl className="os-facts">
            <div>
              <dt>수용 인원</dt>
              <dd>최대 {space.capacity}명</dd>
            </div>
            <div>
              <dt>요금</dt>
              <dd>{won(space.pricePerHour)} / 시간</dd>
            </div>
            <div>
              <dt>예약 단위</dt>
              <dd>10분</dd>
            </div>
          </dl>

          {space.description && <p className="os-description">{space.description}</p>}

          <h3 className="os-subtitle">요일별 운영 시간</h3>
          <ul className="os-hours">
            {(space.operatingHours ?? []).map((h) => (
              <li key={h.dayOfWeek} className={h.closed ? "closed" : ""}>
                <span>{DAY_NAMES[h.dayOfWeek]}</span>
                <strong>{h.closed ? "휴무" : `${hhmm(h.openTime)} ~ ${hhmm(h.closeTime)}`}</strong>
              </li>
            ))}
          </ul>

          <div className="os-day-check">
            <label className="os-field">
              <span>이용 날짜</span>
              <input type="date" min={todayString()} value={day} onChange={(e) => setDay(e.target.value)} />
            </label>
            <p>
              {hours == null
                ? ""
                : hours.closed
                ? "이 날은 휴무입니다."
                : `이 날은 ${hhmm(hours.openTime)} ~ ${hhmm(hours.closeTime)}에 운영해요.`}
            </p>
          </div>

          <button
            className="primary-button os-block"
            disabled={hours?.closed}
            onClick={() => onReserve?.(space, day)}
          >
            이 공간 예약하기 →
          </button>
        </div>
      </div>
    </section>
  );
}
