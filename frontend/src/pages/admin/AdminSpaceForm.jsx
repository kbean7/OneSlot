// RSV_UI_009-1 관리자 공간 등록·수정 + 사진 관리 (담당: 박경빈)
import { useEffect, useState } from "react";
import { request } from "../../lib/api.js";
import { DAY_NAMES, hhmm, timeOptions } from "../../lib/format.js";

const TIMES = timeOptions(0, 24);
const MAX_IMAGES = 5;
const MAX_BYTES = 5 * 1024 * 1024;

const defaultHours = () =>
  [1, 2, 3, 4, 5, 6, 7].map((d) => ({ dayOfWeek: d, openTime: "09:00", closeTime: "21:00", closed: false }));

const EMPTY = { name: "", location: "", capacity: "", pricePerHour: "", description: "" };

export default function AdminSpaceForm({ spaceId, onCreated, onBack, onMessage }) {
  const editing = spaceId != null;
  const [form, setForm] = useState(EMPTY);
  const [hours, setHours] = useState(defaultHours);
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");

  useEffect(() => {
    if (!editing) return;
    let live = true;
    request(`/admin/spaces/${spaceId}`)
      .then((s) => {
        if (!live) return;
        setForm({
          name: s.name ?? "",
          location: s.location ?? "",
          capacity: String(s.capacity ?? ""),
          pricePerHour: String(s.pricePerHour ?? ""),
          description: s.description ?? "",
        });
        if (s.operatingHours?.length === 7) {
          setHours(
            s.operatingHours.map((h) => ({
              dayOfWeek: h.dayOfWeek,
              openTime: hhmm(h.openTime) || "09:00",
              closeTime: hhmm(h.closeTime) || "21:00",
              closed: Boolean(h.closed),
            }))
          );
        }
        setImages(s.images ?? []);
      })
      .catch((err) => live && setError(err.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [editing, spaceId]);

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const setHour = (day, patch) =>
    setHours((list) => list.map((h) => (h.dayOfWeek === day ? { ...h, ...patch } : h)));

  const copyMondayToAll = () => {
    const mon = hours[0];
    setHours((list) => list.map((h) => ({ ...h, openTime: mon.openTime, closeTime: mon.closeTime, closed: mon.closed })));
  };

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = "공간명을 입력하세요.";
    else if (form.name.trim().length > 100) next.name = "공간명은 100자 이하입니다.";
    if (!form.location.trim()) next.location = "지역을 입력하세요.";
    const cap = Number(form.capacity);
    if (!form.capacity || !Number.isInteger(cap) || cap < 1 || cap > 100) next.capacity = "수용 인원은 1~100명입니다.";
    const price = Number(form.pricePerHour);
    if (form.pricePerHour === "" || !Number.isInteger(price) || price < 0 || price > 10_000_000)
      next.pricePerHour = "요금은 0원 이상 정수로 입력하세요.";
    if (form.description.length > 1000) next.description = "소개는 1000자 이하입니다.";
    const badDay = hours.find((h) => !h.closed && h.openTime >= h.closeTime);
    if (badDay) next.hours = `${DAY_NAMES[badDay.dayOfWeek]}요일: 종료 시간은 시작 시간보다 늦어야 합니다.`;
    if (hours.every((h) => h.closed)) next.hours = "적어도 하루는 운영해야 합니다.";
    return next;
  };

  const save = async (e) => {
    e.preventDefault();
    const next = validate();
    setErrors(next);
    setError("");
    if (Object.keys(next).length > 0) return;
    setSaving(true);
    const body = {
      name: form.name.trim(),
      location: form.location.trim(),
      capacity: Number(form.capacity),
      pricePerHour: Number(form.pricePerHour),
      description: form.description.trim(),
      operatingHours: hours.map((h) =>
        h.closed
          ? { dayOfWeek: h.dayOfWeek, closed: true }
          : { dayOfWeek: h.dayOfWeek, openTime: h.openTime, closeTime: h.closeTime, closed: false }
      ),
    };
    try {
      if (editing) {
        await request(`/admin/spaces/${spaceId}`, { method: "PUT", body });
        onMessage?.(`'${body.name}' 정보를 저장했습니다.`);
      } else {
        const created = await request("/admin/spaces", { method: "POST", body });
        onMessage?.(`'${body.name}'을(를) 등록했습니다. 이제 사진을 올릴 수 있어요.`);
        onCreated?.(created.id);
      }
    } catch (err) {
      setError(err.message);
      if (err.errors) setErrors(err.errors);
    } finally {
      setSaving(false);
    }
  };

  const upload = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;
    const wrongType = files.find((f) => !["image/jpeg", "image/png"].includes(f.type));
    if (wrongType) return setError(`${wrongType.name}: jpg 또는 png 사진만 올릴 수 있습니다.`);
    const tooBig = files.find((f) => f.size > MAX_BYTES);
    if (tooBig) return setError(`${tooBig.name}: 사진은 장당 5MB 이하만 올릴 수 있습니다.`);
    if (images.length + files.length > MAX_IMAGES)
      return setError(`사진은 공간당 최대 ${MAX_IMAGES}장입니다. (현재 ${images.length}장)`);

    const data = new FormData();
    files.forEach((f) => data.append("files", f));
    setUploading(true);
    setError("");
    try {
      const list = await request(`/admin/spaces/${spaceId}/images`, { method: "POST", form: data });
      setImages(list);
      onMessage?.(`사진 ${files.length}장을 올렸습니다.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const removeImage = async (img) => {
    if (!window.confirm("이 사진을 삭제할까요?")) return;
    try {
      setImages(await request(`/admin/spaces/${spaceId}/images/${img.id}`, { method: "DELETE" }));
    } catch (err) {
      setError(err.message);
    }
  };

  const reorder = async (nextList) => {
    const before = images;
    setImages(nextList);
    try {
      const list = await request(`/admin/spaces/${spaceId}/images/order`, {
        method: "PUT",
        body: { imageIds: nextList.map((i) => i.id) },
      });
      setImages(list);
    } catch (err) {
      setImages(before);
      setError(err.message);
    }
  };

  const move = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= images.length) return;
    const next = [...images];
    [next[index], next[target]] = [next[target], next[index]];
    reorder(next);
  };

  const makeMain = (index) => {
    const next = [...images];
    const [picked] = next.splice(index, 1);
    reorder([picked, ...next]);
  };

  if (loading) return <div className="empty-message">불러오는 중…</div>;

  return (
    <section className="content-card">
      <button className="text-button" onClick={onBack}>
        ‹ 공간 목록으로
      </button>
      <div className="section-header">
        <div>
          <span className="eyebrow">ADMIN · SPACES</span>
          <h2>{editing ? "공간 수정" : "공간 등록"}</h2>
          <p>{editing ? "변경 후 저장을 눌러 주세요." : "기본 정보를 저장하면 사진을 올릴 수 있어요."}</p>
        </div>
      </div>

      <form className="os-form os-admin-form" onSubmit={save} noValidate>
        <div className="os-form-grid">
          <label className="os-field">
            <span>공간명 *</span>
            <input value={form.name} onChange={set("name")} maxLength={100} />
            {errors.name && <small className="os-field-error">{errors.name}</small>}
          </label>
          <label className="os-field">
            <span>지역 *</span>
            <input value={form.location} onChange={set("location")} maxLength={100} placeholder="예) 강남 본관 3층" />
            {errors.location && <small className="os-field-error">{errors.location}</small>}
          </label>
          <label className="os-field">
            <span>수용 인원 *</span>
            <input type="number" min="1" max="100" value={form.capacity} onChange={set("capacity")} />
            {errors.capacity && <small className="os-field-error">{errors.capacity}</small>}
          </label>
          <label className="os-field">
            <span>시간당 요금(원) *</span>
            <input type="number" min="0" step="100" value={form.pricePerHour} onChange={set("pricePerHour")} />
            {errors.pricePerHour && <small className="os-field-error">{errors.pricePerHour}</small>}
          </label>
        </div>

        <label className="os-field">
          <span>공간 소개 ({form.description.length}/1000)</span>
          <textarea rows={4} value={form.description} onChange={set("description")} maxLength={1000} />
          {errors.description && <small className="os-field-error">{errors.description}</small>}
        </label>

        <div className="os-hours-edit">
          <div className="os-hours-head">
            <h3 className="os-subtitle">요일별 운영 시간</h3>
            <button type="button" className="text-button" onClick={copyMondayToAll}>
              월요일 시간을 모든 요일에 적용
            </button>
          </div>
          {hours.map((h) => (
            <div key={h.dayOfWeek} className={`os-hour-row ${h.closed ? "closed" : ""}`}>
              <strong>{DAY_NAMES[h.dayOfWeek]}</strong>
              <select
                value={h.openTime}
                disabled={h.closed}
                onChange={(e) => setHour(h.dayOfWeek, { openTime: e.target.value })}
              >
                {TIMES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <span>~</span>
              <select
                value={h.closeTime}
                disabled={h.closed}
                onChange={(e) => setHour(h.dayOfWeek, { closeTime: e.target.value })}
              >
                {TIMES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <label className="os-check">
                <input
                  type="checkbox"
                  checked={h.closed}
                  onChange={(e) => setHour(h.dayOfWeek, { closed: e.target.checked })}
                />
                휴무
              </label>
            </div>
          ))}
          {errors.hours && <small className="os-field-error">{errors.hours}</small>}
        </div>

        {error && <div className="os-alert os-alert-error">{error}</div>}

        <div className="os-form-actions">
          <button type="button" className="secondary-button" onClick={onBack}>
            취소
          </button>
          <button className="primary-button" disabled={saving}>
            {saving ? "저장 중…" : editing ? "저장" : "등록"}
          </button>
        </div>
      </form>

      <div className="os-images">
        <div className="os-hours-head">
          <h3 className="os-subtitle">
            사진 ({images.length}/{MAX_IMAGES})
          </h3>
          {editing && (
            <label className={`secondary-button os-upload ${uploading || images.length >= MAX_IMAGES ? "disabled" : ""}`}>
              {uploading ? "올리는 중…" : "+ 사진 올리기"}
              <input
                type="file"
                accept="image/jpeg,image/png"
                multiple
                hidden
                disabled={uploading || images.length >= MAX_IMAGES}
                onChange={upload}
              />
            </label>
          )}
        </div>
        {!editing ? (
          <p className="os-muted">공간을 먼저 등록하면 사진을 올릴 수 있습니다.</p>
        ) : images.length === 0 ? (
          <p className="os-muted">jpg·png, 장당 5MB, 최대 5장. 첫 번째 사진이 대표 사진이 됩니다.</p>
        ) : (
          <div className="os-image-list">
            {images.map((img, i) => (
              <figure key={img.id} className="os-image-item">
                <img src={img.url} alt={`사진 ${i + 1}`} />
                {i === 0 && <span className="os-main-badge">대표</span>}
                <figcaption>
                  <button type="button" disabled={i === 0} onClick={() => move(i, -1)} title="앞으로">
                    ‹
                  </button>
                  <button type="button" disabled={i === images.length - 1} onClick={() => move(i, 1)} title="뒤로">
                    ›
                  </button>
                  {i !== 0 && (
                    <button type="button" onClick={() => makeMain(i)}>
                      대표로
                    </button>
                  )}
                  <button type="button" className="danger" onClick={() => removeImage(img)}>
                    삭제
                  </button>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
