import { DEFAULT_PROPS, wandMouth, getProp, visibleGlyphs, stickerExtent, type Draft } from './model';
export const BLOW_ORIGIN = wandMouth(DEFAULT_PROPS.wand);
export interface FlightTarget { id: string; x: number; y: number; width: number; height: number }
export interface Flight extends FlightTarget { origin: { x: number; y: number }; delay: number; duration: number; phase: number }
/** Preview and video export use exactly the same ordered targets and timing. */
export function draftFlights(draft: Draft) {
  const targets: FlightTarget[] = draft.blocks.reduce<FlightTarget[]>((all, b) => all.concat(visibleGlyphs(b, draft.bounds).map(g => ({ id: g.id, x: b.x + g.x + g.width / 2, y: b.y + g.y + g.height / 2, width: g.width, height: g.height }))), []);
  draft.stickers.forEach(s => { const box = stickerExtent(s); targets.push({ id: s.id, x: s.x, y: s.y, width: box.width, height: box.height }); });
  return flightPlan(targets, wandMouth(getProp(draft, 'wand')));
}
export function flightPlan(targets: FlightTarget[], origin = BLOW_ORIGIN): Flight[] {
  return targets.map((target, i) => ({ ...target, origin: { ...origin }, delay: 180 + i * 220, duration: 420 + 1900 + Math.hypot(target.x - origin.x, target.y - origin.y) * 1.25, phase: i * 2.39996 }));
}
export const performanceDuration = (flights: Flight[]) => Math.max(0, ...flights.map(f => f.delay + f.duration));
const smooth = (t: number) => t * t * (3 - 2 * t);
export function flightPose(flight: Flight, elapsed: number) {
  const age = elapsed - flight.delay, origin = flight.origin;
  if (age < 0) return { x: origin.x, y: origin.y, scale: .15, opacity: 0, done: false };
  if (elapsed >= flight.delay + flight.duration) return { x: flight.x, y: flight.y, scale: 1, opacity: 1, done: true };
  if (age < 420) {
    const t = smooth(age / 420);
    return { x: origin.x, y: origin.y - t * 12, scale: .15 + .7 * t, opacity: Math.min(1, age / 90), done: false };
  }
  const t = smooth((age - 420) / (flight.duration - 420)), u = 1 - t;
  const dx = flight.x - origin.x, dy = flight.y - (origin.y - 12);
  const p1 = { x: origin.x + Math.sin(flight.phase) * 22, y: origin.y - 12 + dy * .36 };
  const p2 = { x: flight.x - dx * .18, y: flight.y - dy * .24 };
  return {
    x: u ** 3 * origin.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t ** 3 * flight.x + Math.sin(t * Math.PI) * Math.sin(t * Math.PI * 2 + flight.phase) * 10,
    y: u ** 3 * (origin.y - 12) + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t ** 3 * flight.y,
    scale: .85 + .15 * Math.min(1, t * 3), opacity: 1, done: false,
  };
}
