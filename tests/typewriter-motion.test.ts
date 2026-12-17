import { describe, expect, it } from 'vitest';
import { BLOW_ORIGIN, draftFlights, flightPlan, flightPose, performanceDuration } from '../src/typewriter/motion';
import { createBlock, DEFAULT_PROPS, initialDraft, popLetter, setProp, wandMouth } from '../src/typewriter/model';
const targets = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i), x: 100 + (i % 5) * 95, y: 350 + Math.floor(i / 5) * 90, width: 70, height: 72 }));
describe('bubble performance timing', () => {
  it('skips popped letters and uses the transformed wand for every flight', () => {
    const b = createBlock(100, 200, '你好AB'), p = { x: 320, y: 600, size: 1.4, rotation: -90 };
    const draft = setProp(popLetter({ ...initialDraft(), blocks: [b] }, b.id, b.letters[1].id), 'wand', p);
    draft.stickers.push({ id: 'picture', kind: 'jellyfish', x: 300, y: 480, size: 3, rotation: 60 });
    const flights = draftFlights(draft);
    expect(flights.map(f => f.id)).toEqual([b.letters[0].id, b.letters[2].id, b.letters[3].id, 'picture']);
    expect(flights.every(f => f.origin.x === wandMouth(p).x && f.origin.y === wandMouth(p).y)).toBe(true);
  });
  it('takes 5–6 seconds for a typical ten-letter greeting', () => {
    const duration = performanceDuration(flightPlan(targets(10)));
    expect(duration).toBeGreaterThan(5000); expect(duration).toBeLessThan(6000);
  });
  it('forms at the wand, rises continuously, and finishes exactly in place', () => {
    for (const flight of flightPlan(targets(10))) {
      expect(flightPose(flight, 0).opacity).toBe(0);
      const start = flightPose(flight, flight.delay);
      expect([start.x, start.y]).toEqual([BLOW_ORIGIN.x, BLOW_ORIGIN.y]);
      expect(start.scale).toBe(.15);
      let y = BLOW_ORIGIN.y;
      for (let age = flight.delay; age < flight.delay + flight.duration; age += 16) {
        const p = flightPose(flight, age);
        expect(p.y).toBeLessThanOrEqual(y + .001);
        expect(p.y).toBeGreaterThanOrEqual(flight.y - .001);
        expect(p.scale).toBeLessThanOrEqual(1); y = p.y;
      }
      expect(flightPose(flight, flight.delay + flight.duration)).toMatchObject({ x: flight.x, y: flight.y, scale: 1, opacity: 1, done: true });
    }
  });
  it('gives distant bubbles more time and lengthens long performances instead of speeding up', () => {
    const [near, far] = flightPlan([{ ...targets(1)[0], y: 850 }, { ...targets(1)[0], y: 100 }]);
    expect(far.duration).toBeGreaterThan(near.duration);
    const short = flightPlan(targets(10)), long = flightPlan([...targets(10), ...targets(10).map((t, i) => ({ ...t, id: `extra-${i}` }))]);
    expect(long.slice(0, 10)).toEqual(short);
    expect(performanceDuration(long)).toBeGreaterThan(performanceDuration(short) + 2000);
  });
  it('emits from the moved, resized and rotated ring, including targets below or beside the wand', () => {
    const prop = { ...DEFAULT_PROPS.wand, x: 150, y: 300, size: 1.7, rotation: -73 }, origin = wandMouth(prop);
    const flights = flightPlan(targets(4), origin);
    for (const flight of flights) {
      expect(flightPose(flight, flight.delay)).toMatchObject({ ...origin, scale: .15 });
      for (let age = flight.delay; age < flight.delay + flight.duration; age += 17) {
        const pose = flightPose(flight, age);
        expect([pose.x, pose.y, pose.scale, pose.opacity].every(Number.isFinite)).toBe(true);
      }
      expect(flightPose(flight, flight.delay + flight.duration)).toMatchObject({ x: flight.x, y: flight.y, scale: 1, done: true });
    }
    const before = flights[0].origin.x; origin.x += 100;
    expect(flights[0].origin.x).toBe(before);
  });
});
