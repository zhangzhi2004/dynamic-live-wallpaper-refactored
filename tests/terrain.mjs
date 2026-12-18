import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const window = {};
runInNewContext(await readFile(new URL("../prototype/terrain-field.js", import.meta.url), "utf8"), {window});
const {createTerrainField, terrainBlend} = window;
assert.equal(terrainBlend(12, 18, 100), 0);
assert.equal(terrainBlend(68, 18, 100), .75);
assert.equal(terrainBlend(135, 18, 100), 1);

// Compare every grid cell with a full rebuild, including cells well away
// from the path. Previous targets must remain immutable until a morph ends.
const w = 149, h = 78, length = w*h;
const noise = {
  wx: Float32Array.from({length}, (_,i) => .49*Math.sin(i*.37)),
  wy: Float32Array.from({length}, (_,i) => .48*Math.cos(i*.53)),
};
const field = () => createTerrainField(w,h,10,noise);
const cache = field();
let last, frames = 0;
const rect = (cx,cy) => ({cx,cy,hw:31.5,hh:39.75});
const layout = Array.from({length:14}, (_,i) => rect(40+82*(i%4),65+93*Math.floor(i/4)));
function check(rects, sigma=54, warp=25) {
  const original = last?.s.slice();
  const cached = cache.compute(rects,sigma,warp);
  const fresh = field().compute(rects,sigma,warp);
  if (last) assert.deepEqual(last.s,original,"The previous animation source changed");
  assert.equal(cache.compute(rects.slice().reverse(),sigma,warp),cached,"Order-only change restarted the transition");
  for (let i=0;i<length;i++) {
    const a = cached.s[i], b = fresh.s[i];
    // Cancellation in the saturated far field cannot influence the edge.
    if (Math.abs(a-b) > (Math.abs(b)<sigma*3 ? .001 : .5) || !Number.isFinite(a))
      assert.fail(`Frame ${frames}, cell ${i}: ${a} != ${b}`);
  }
  frames++;
  last=cached;
}
check([]);
check(layout);
for (let i=0;i<135;i++) {
  const x=430+i*7.375, y=190+Math.sin(i*.1)*105;
  check([...layout,rect(x,y),rect(x+80,y),rect(x,y+97),rect(x+80,y+97)]);
}
check([...layout,layout[0],layout[0]]);
check([...layout,layout[0],layout[3]]);
check([...layout,layout[3]]);
check(layout);
for(let i=0;i<106;i++) {
  const replacement = layout.slice();
  replacement[i%layout.length] = rect(492+i*8.1,577);
  check(replacement);
}
check([rect(-10,600),...layout,rect(1680,900)],72,40);
check([rect(1490,12)],72,40);
check([rect(970,164)],72,40);
check([],72,40);
check(layout,85,34);
check(layout,85,0);
check(layout,155,75);
// A repeated layout must not leave an old ripple for a later settings edit.
const events=field(), spot=rect(107.25,329.875), moved=rect(318.625,349.75);
events.compute([spot,spot,layout[0]],54,25);
const arrivals=()=>Array.from(events.arrivals,({rect,count})=>[rect.cx,rect.cy,count]);
assert.deepEqual(arrivals(),[]);
events.compute([layout[0],moved,spot],54,25);
assert.deepEqual(arrivals(),[[318.625,349.75,1]]);
events.compute([spot,layout[0],moved],54,25);
assert.deepEqual(arrivals(),[]);
events.compute([spot,spot,spot,layout[0]],54,25);
assert.deepEqual(arrivals(),[[107.25,329.875,2]]);
events.compute([layout[0]],54,25);
assert.deepEqual(arrivals(),[]);
events.compute([spot],82,25);
assert.deepEqual(arrivals(),[]);
console.log("PASS",frames,"incremental layouts against full terrain rebuilds");
