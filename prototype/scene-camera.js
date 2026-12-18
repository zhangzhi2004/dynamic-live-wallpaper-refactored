"use strict";

// The preview can look at a smaller part of the same world. The drawing
// buffer keeps its original pixel count and the desktop coordinates never
// change. The wallpaper host and the recorder always get a full view.
window.SceneCamera = (() => {
  const params = new URLSearchParams(location.search);
  const embedded = params.has("preview") && parent !== window;
  const exporting = embedded && params.has("export");
  const enabled = embedded && !exporting;
  const clamp = (v, max) => Math.max(0, Math.min(v, max));
  const view = { x: 0, y: 0, zoom: 1 };
  let active = false, subject = "", next = false, status = "";
  let previous = 0, missingSince = null, reduced = false, requested = "", travel;
  // Moment requests are scoped to the embedded preview. Only choose
  // responses that the live simulation can start at the current location.
  let pending = false, name = "", target = null, recent = [], since = null;
  function moment(choices) {
    if (!pending) return;
    const shuffled = choices.map(choice => ({choice, rank:Math.random() -
      Math.max(0,recent.indexOf(choice[0])+1)})).sort((a,b) => b.rank - a.rank);
    for (const {choice:[id,kind,play]} of shuffled) {
      const actor = play();
      if (!actor) continue;
      requested = kind;
      pending = false;
      target = actor;
      name = id;
      recent = [...recent.filter(key=>key!==id),id].slice(-5);
      return;
    }
  }
  function pick(kind,list,valid) {
    if (target && (kind===requested || kind===subject) && list.includes(target) && valid(target))
      return target;
    return list.find(valid);
  }
  function reset() {
    target = null;
    pending = false;
    name = "";
    active = next = false;
    subject = status = requested = "";
    missingSince = null;
    travel = null;
    previous = view.x = view.y = 0;
    view.zoom = 1;
  }
  if (enabled) addEventListener("message", event => {
    if (event.source !== parent) return;
    let message = event.data;
    if (typeof message === "string") {
      try { message = JSON.parse(message); } catch { return; }
    }
    if (message?.t !== "camera") return;
    if (message.follow !== true) return reset();
    active = true;
    reduced = !!message.reduced;
    next = !!message.next;
    target = since = null;
    pending = !!message.moment;
    name = "";
    requested = typeof message.kind === "string" ? message.kind : "";
    missingSince = null;
    status = "";
  });

  // Entries are stable across frames and grouped by species. An actor
  // briefly fading behind a moving coast should not cause a camera cut.
  function track(now, width, height, actors, preferred = "") {
    if (!active) return;
    if (pending) {
      since ??= now;
      if (now - since < 1150) return;
      parent.postMessage({t:"cameraStatus", kind:"", count:0, missing:"moment"}, "*");
      return reset();
    }
    const dt = previous ? Math.min(0.1, Math.max(0, (now - previous) / 1000)) : 1 / 30;
    previous = now;
    const kind = requested || (!subject && preferred);
    let index = actors.findIndex(a => kind ? a.kind === kind : a.key === subject);
    if (index < 0 && !next) {
      missingSince ??= now;
      if ((kind || subject || !actors.length) && now - missingSince < 850) return;
    }
    if (!actors.length || (requested && index < 0)) {
      // A request from a thumbnail is exact. For example, a shell may
      // have no room on the current shore, even if there are still boats.
      parent.postMessage({ t: "cameraStatus", kind: "", count: 0, missing: requested }, "*");
      return reset();
    }
    missingSince = null;
    requested = "";
    if (next) index = (index + 1) % actors.length;
    const focus = actors[Math.max(0, index)];
    const switching = subject && (subject !== focus.key || name && !status);
    next = false;
    subject = focus.key;
    const signature = subject + "/" + actors.length + "/" + (focus.number || 0);
    if (signature !== status) {
      status = signature;
      parent.postMessage({ t: "cameraStatus", kind: focus.kind, count: actors.length,
        number: focus.number || 0, moment:name }, "*");
    }
    const zoom = Math.max(1, Math.min(13, Math.min(width, height) / focus.span));
    const x = clamp(focus.x - width / zoom / 2, width - width / zoom);
    const y = clamp(focus.y - height / zoom / 2, height - height / zoom);
    if (switching && !reduced) {
      const distance=Math.hypot(view.x-x,view.y-y);
      // For long moves the lens pulls back briefly. Keep both the start
      // rectangle and the moving target in scene coordinates.
      travel={start:now,from:{...view},distance,duration:350+Math.min(320,distance*.26)};
    }
    let k = reduced ? 1 : 1 - Math.exp(-dt * 7.4);
    let start=view, lift=0;
    if (travel && !reduced) {
      const t=clamp((now-travel.start)/travel.duration,1);
      start=travel.from;
      k=t*t*(3-2*t);
      lift=Math.sin(Math.PI*k) * Math.min(.40, travel.distance / width * .58);
      if (t===1) travel=null;
    } else travel=null;
    view.zoom = Math.max(1,1/((1-k)/start.zoom+k/zoom+lift));
    const w=width/view.zoom,h=height/view.zoom;
    view.x=clamp(start.x+(x-start.x)*k-width*lift*.5,width-w);
    view.y=clamp(start.y+(y-start.y)*k-height*lift*.5,height-h);
  }
  function addExtras(actors, lists, kinds, held) {
    for (const kind of kinds) {
      const a = pick(kind,lists[kind] || [],item => item !== held && item.opacity > 0.35);
      if (!a) continue;
      actors.push({ key: kind, kind, x: a.x, y: a.y, span: Math.max(78, a.size * 2.95) });
    }
  }
  return { view, track, addExtras, exporting, pick,
    get moment() { return pending ? moment : null; },
    get active() { return active; } };
})();
