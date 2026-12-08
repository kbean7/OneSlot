// 공간 카드 (메인 인기 공간, 검색 결과에서 같이 사용)
import { placeholderColor, won } from "../lib/format.js";

export function SpacePicture({ space, url, badge }) {
  const src = url ?? space.thumbnailUrl;
  return (
    <div className="room-picture" style={{ backgroundColor: placeholderColor(space.id) }}>
      {src ? (
        <img className="os-cover" src={src} alt={space.name} loading="lazy" />
      ) : (
        <>
          <div className="picture-window" />
          <div className="picture-table" />
          <div className="picture-chair one" />
          <div className="picture-chair two" />
        </>
      )}
      {badge && <span className="picture-badge">{badge}</span>}
    </div>
  );
}

export default function SpaceCard({ space, badge, onOpen }) {
  return (
    <article className="room-card os-clickable" onClick={() => onOpen(space.id)}>
      <SpacePicture space={space} badge={badge} />
      <div className="room-body">
        <div className="room-title-row">
          <h3>{space.name}</h3>
          <span>♙ 최대 {space.capacity}명</span>
        </div>
        <p className="room-location">⌖ {space.location}</p>
        <p className="os-price">
          {won(space.pricePerHour)} <small>/ 시간</small>
        </p>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onOpen(space.id);
          }}
        >
          자세히 보기 →
        </button>
      </div>
    </article>
  );
}
