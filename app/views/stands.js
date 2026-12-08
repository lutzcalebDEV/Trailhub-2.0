// Vale Trails — Stands: every stand, how the wind suits it now, and adding, changing or
// deleting them. The map itself is Live wind (livewind.js).
import { html, useState, useEffect } from "../react.js";
import { Btn, SwipeRow } from "../ui.js";
import { Icon } from "../icons.js";
import { confirmSheet, chooseSheet } from "../ask.js";
import { parseHours, windOver, standWind, siteOf } from "../deercast.js";
import { calmAir, scentText } from "../terrain.js";
import { allStands, nearText, windsText } from "../nearby.js";
import { WindNow } from "./windnow.js";

export function Stands(app) {
  const { data, loadStands, removeStand, auth, openWind, setView } = app;
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState("");
  useEffect(() => { loadStands(); }, [loadStands]);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 5 * 60000); return () => clearInterval(id); }, []);
  const site = siteOf(data);
  const row = parseHours(data.forecast).get(Math.floor(now / 3600000) * 3600000);
  const wind = row ? windOver([row]) : null;
  const list = allStands(app).map((s) => ({ ...s, air: calmAir(data.terrain, s, wind, now, site, row && row.rain >= 0.1) }));
  const scent = list.some((s) => s.air) ? "Calm air can differ at each stand" : `${scentText(wind, null)}, the same at every stand`;
  // Changing stands and moving pins is for people allowed to edit the map.
  const mine = (s) => !s.camera && !!data.canPin;
  const remove = async (s) => {
    if (!(await confirmSheet({ title: `Delete ${s.label}?`, message: "It goes for everyone." }))) return;
    setBusy(s.id);
    await removeStand(s.id);
    setBusy("");
  };
  const rowOf = (s) => {
    const r = standWind(s.notes, wind);
    const acts = s.camera ? (data.canPin ? [{ label: "Move", icon: "map", onClick: () => setView("map") }] : [])
      : mine(s) ? [{ label: "Edit", icon: "pencil", onClick: () => openWind({ start: s.id }) },
        { label: "Delete", icon: "trash", danger: true, onClick: () => remove(s) }] : [];
    const menu = async () => {
      const pick = await chooseSheet({ title: s.label, options: [
        { value: "show", label: "Show on Live wind" },
        ...(s.camera && data.canPin ? [{ value: "map", label: "Move its pin on the Map" }] : []),
        ...(mine(s) ? [{ value: "edit", label: "Rename or move" }, { value: "delete", label: "Delete", danger: true }] : []) ] });
      if (pick === "show") openWind({ show: s.id });
      else if (pick === "map") setView("map");
      else if (pick === "edit") openWind({ start: s.id });
      else if (pick === "delete") remove(s);
    };
    return html`<${SwipeRow} key=${s.id} actions=${acts}>
      <button type="button" className="insetrow" onClick=${() => openWind({ show: s.id })}>
        <span className=${"standrow__icon" + (s.camera ? " is-cam" : "")}><${Icon} name=${s.camera ? "camera" : "stand"} size=${19} /></span>
        <span className="insetrow__text"><b>${s.label}</b><small>${s.camera ? (s.pinned ? "Pinned on the Map" : "Pin is approximate") : [`Added by ${s.by || "someone"}`, windsText(s.notes)].filter(Boolean).join(" · ")}</small>
          ${!s.camera && html`<small>${s.near.length ? "Cameras: " : ""}${nearText(s)}</small>`}
          ${s.air && html`<small>${s.air.text}${s.air.toward != null ? " (estimate)" : ""}</small>`}</span>
        ${r && html`<span className=${"windpill is-" + r.level}>${r.text}</span>`}
      </button>
      <button type="button" className="insetrow__more" aria-label=${`More for ${s.label}`} disabled=${busy === s.id} onClick=${menu}><${Icon} name="more" size=${20} /></button>
    </${SwipeRow}>`;
  };
  const added = list.filter((s) => !s.camera);
  const cams = list.filter((s) => s.camera).sort((a, b) => a.label.localeCompare(b.label));
  return html`<div className="col" style=${{ gap: 16 }}>
    <div className="castacts">
      ${data.canPin && html`<${Btn} variant="primary" icon="pin" disabled=${!site} onClick=${() => openWind({ start: "new" })}>Add a stand</${Btn}>`}
      <${Btn} icon="expand" disabled=${!site} onClick=${() => openWind()}>Live wind</${Btn}>
    </div>
    ${wind && html`<div className="windnow"><svg className="castarrow" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"
        style=${{ transform: `rotate(${wind.deg + 180}deg)` }}><path d="M12 3v18M6 9l6-6 6 6" /></svg>
      <span><b>Forecast this hour: ${wind.unsure ? "" : wind.dir + " "}${Math.round(wind.speed)} mph, gusts ${Math.round(wind.gust)}</b><small>${scent}</small></span></div>`}
    ${site && html`<${WindNow} site=${site} forecast=${data.forecast} now=${now} />`}
    <section>
      <h2 className="grouphead">${added.length} stand${added.length === 1 ? "" : "s"}</h2>
      ${added.length === 0 ? html`<p className="faint">No stands yet.${data.canPin ? " Add one to see where your scent goes." : ""}</p>`
        : html`<ul className="inset">${added.map(rowOf)}</ul>`}
      ${added.some((s) => mine(s)) && html`<p className="groupfoot">Swipe a stand left to edit or delete it.</p>`}
    </section>
    ${cams.length > 0 && html`<section>
      <h2 className="grouphead">${cams.length} camera${cams.length === 1 ? "" : "s"}</h2>
      <ul className="inset">${cams.map(rowOf)}</ul>
      ${cams.some((s) => !s.pinned) && html`<p className="groupfoot">Pins marked approximate can be moved on the Map page. Stand ratings only use pinned cameras.</p>`}
    </section>`}
  </div>`;
}
