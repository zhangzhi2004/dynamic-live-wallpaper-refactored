"use strict";

// One presentation clock per page. The terrain, sprites and the recording
// timeline remain in world units. Only the display cadence changes.
window.ScenePace = (() => {
  const query = new URLSearchParams(location.search);
  const clip = query.has("export");
  const wall = query.has("wallpaper");
  const bridge = wall ? window.chrome?.webview : null;
  const ticket = query.get("load");
  const name = location.pathname.split("/").pop();
  let mode = 1, fps = 60, deadline = 0, previous = null;
  let frames = 0, elapsed = 0, sluggish = 0, cooldown = 0;
  let boostUntil = 0, painted = false;
  const reset = () => {
    deadline = frames = elapsed = 0;
    previous = null;
  };
  function set(value) {
    if (!Number.isInteger(value) || value < 0 || value > 2 || value === mode) return;
    mode = value;
    fps = value === 0 ? 30 : 60;
    cooldown = sluggish = 0;
    reset();
  }
  function nudge() {
    boostUntil = performance.now()+1050;
    if (mode === 1 && !clip) deadline = 0;
  }
  function tick(now,free=false) {
    const target = clip ? 30 : mode === 1 && now < boostUntil ? 60 : fps;
    const interval = 1000/target;
    const late = now - deadline;
    if (!clip && !free && deadline && late < -.95) return 0;
    // Preserve the sub-frame remainder, even on 75/90/144 Hz monitors.
    deadline = (deadline && late < interval ? deadline : now) + interval;
    const delta = previous === null ? interval : Math.max(1,now-previous);
    previous = now;
    if (!clip && mode === 1 && !free && now >= boostUntil && delta < 250) {
      elapsed += delta;
      if (++frames >= 48) {
        const average = elapsed/frames;
        if (fps === 60) {
          sluggish = average > 22.3 ? sluggish+1 : 0;
          if (sluggish >= 2) {
            fps = 30;
            cooldown = now+16000;
          }
        } else if (now > cooldown && average < 37) {
          fps = 60;
          sluggish = 0;
        }
        frames = elapsed = 0;
      }
    }
    return delta;
  }
  // Only a live wallpaper loaded by a matching host may acknowledge a page.
  // A thumbnail, clip or stale navigation cannot report a desktop change.
  function confirm(canvas) {
    if (painted || !ticket || !bridge || canvas.width<2 || canvas.height<2) return;
    painted = true;
    bridge.postMessage("painted|"+ticket+"|"+name+"|"+canvas.width+"x"+canvas.height);
  }
  function fail(reason) {
    if (ticket && bridge) bridge.postMessage("sceneError|"+ticket+"|"+name+"|"+reason);
  }
  if (bridge && ticket) {
    addEventListener("error",e=>{if(e.error && !painted)fail("script");});
    addEventListener("webglcontextlost",()=>fail("graphics"),true);
  }
  addEventListener("visibilitychange",reset);
  return {set,nudge,tick,reset,confirm,fail,
    inspect:()=>({mode,target:clip?30:fps,painted})};
})();
