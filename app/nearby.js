// Vale Trails — how stands and cameras sit around each other: which cameras are near a
// stand (how far, which way, how many deer they've seen), and from that, which winds
// suit the stand. A wind that carries your scent toward the cameras where deer show up
// is a bad one; a wind that blows from them to you is a good one.
//
// Only cameras pinned on the Map count. SPYPOINT's own positions are rounded to about
// a kilometre, far too rough to say which side of a stand a camera is on.
import { effectiveSpecies } from "./core.js";
import { compass } from "./deercast.js";

export const NEAR_M = 800;         // cameras further than this don't shape a stand's winds
const DEER_DAYS = 45;              // deer counted at each camera, back this far
const DEER = new Set(["Buck", "Doe", "Deer"]);
const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const rad = (d) => (d * Math.PI) / 180;

// Metres and the compass bearing from a to b ({ latitude, longitude } each).
export function distBearing(a, b) {
  const p1 = rad(a.latitude), p2 = rad(b.latitude), dl = rad(b.longitude - a.longitude);
  const h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  const dist = 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
  const y = Math.sin(dl) * Math.cos(p2), x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  const bearing = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  return { dist, bearing };
}
export const yards = (m) => Math.round((m * 1.0936) / 10) * 10;
export const farText = (m) => (m < 1600 ? `${yards(m)} yd` : `${(m / 1609).toFixed(1)} mi`);

// Deer photos per camera lately, worked out once per photo list.
const counted = new WeakMap();
function deerByCamera(captures, ov) {
  const had = counted.get(captures);
  if (had && had.ov === ov) return had.map;
  const since = Date.now() - DEER_DAYS * 86400000;
  const map = new Map();
  for (const c of captures || []) {
    if (c.date.getTime() < since) break; // newest first
    if (DEER.has(effectiveSpecies(c, ov))) map.set(c.camera, (map.get(c.camera) || 0) + 1);
  }
  counted.set(captures, { ov, map });
  return map;
}

// The pinned cameras within NEAR_M of a spot, nearest first:
// [{ camera, label, dist, bearing, dir, deer }].
export function nearbyCameras(spot, cameras, captures, ov, camName = (x) => x) {
  const deer = deerByCamera(captures, ov);
  return (cameras || [])
    .filter((c) => c.pinned && c.latitude != null && !(spot.camera && spot.camera === c.name))
    .map((c) => ({ camera: c.name, label: camName(c.name), ...distBearing(spot, c), deer: deer.get(c.name) || 0 }))
    .filter((c) => c.dist <= NEAR_M)
    .map((c) => ({ ...c, dir: compass(c.bearing) }))
    .sort((a, b) => a.dist - b.dist);
}

// Good and bad winds for a stand from the cameras around it, in the shape standWind()
// reads: { good: ["N", ...], avoid: [...], auto: true }. Each camera counts for more
// the more deer it has seen and the closer it is. null with no cameras to go on.
export function autoWinds(near) {
  if (!near || !near.length) return null;
  const weights = near.map((c) => (1 + c.deer) / (1 + c.dist / 200));
  const total = weights.reduce((a, b) => a + b, 0);
  const good = [], avoid = [];
  POINTS.forEach((dir, i) => {
    const downwind = i * 45 + 180; // where scent goes with the wind from `dir`
    const toward = near.reduce((s, c, k) => s + weights[k] * Math.cos(rad(downwind - c.bearing)), 0) / total;
    if (toward >= 0.5) avoid.push(dir);
    else if (toward <= -0.5) good.push(dir);
  });
  return { good, avoid, auto: true };
}

// Every stand: the cameras (their pins move on the Map page) and the added ones, each
// with the cameras near it (`near`) and its wind notes (`notes`): typed in for a
// camera (stands.json), worked out from nearby cameras for an added stand.
export function allStands({ data, stands, camName, captures, ov }) {
  const cams = (data.cameras || []).filter((c) => c.latitude != null && c.longitude != null);
  const near = (s) => nearbyCameras(s, data.cameras, captures, ov, camName);
  return [
    ...cams.map((c) => {
      const s = { id: "cam:" + c.name, camera: c.name, label: camName(c.name), latitude: c.latitude, longitude: c.longitude, pinned: c.pinned };
      return { ...s, near: c.pinned ? near(s) : [], notes: (data.stands || {})[c.name] || null };
    }),
    ...(stands || []).map((st) => {
      const s = { id: st.id, label: st.name, latitude: st.lat, longitude: st.lng, pinned: true, by: st.by };
      const n = near(s);
      return { ...s, near: n, notes: autoWinds(n) };
    }),
  ];
}

// "Food Plot 150 yd NE" for the nearest few cameras, or why there are none.
export function nearText(s, max = 2) {
  if (s.near && s.near.length) return s.near.slice(0, max).map((c) => `${c.label} ${farText(c.dist)} ${c.dir}`).join(" · ");
  return s.camera ? "" : "No pinned cameras within half a mile";
}

// "Good on N, NE, E · avoid SW" for a stand's notes.
export function windsText(notes) {
  if (!notes) return "";
  const parts = [];
  if (notes.good && notes.good.length) parts.push(`Good on ${notes.good.join(", ")}`);
  if (notes.avoid && notes.avoid.length) parts.push(`avoid ${notes.avoid.join(", ")}`);
  return parts.join(" · ");
}
