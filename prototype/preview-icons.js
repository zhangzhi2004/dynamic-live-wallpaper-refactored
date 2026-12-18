"use strict";

// Rectangles stay in physical desktop pixels. Work on copies and send only
// to the preview iframe, never through the settings or Explorer bridge.
window.createIconTrial = function ({layer, list, box, send, onChange, label}) {
  let screen, desktop, rects = [], selected = new Set(), history = [];
  let gesture = null, queued = 0, active = 0, disabled = false;
  const limits = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const indexOf = e => e.target.closest(".trial-icon")?.dataset.index;
  const editing = () => history.length > 0 || !!gesture?.moved;
  const message = dragging => ({
    t: "icons", vis: !!desktop?.vis, r: rects, overlay: true, dragging,
  });
  function publish(dragging = false) {
    cancelAnimationFrame(queued);
    queued = 0;
    if (desktop) send(message(dragging));
  }
  function moveNextFrame() {
    if (!queued) queued = requestAnimationFrame(() => publish(true));
  }
  function position(i, previous) {
    const [l,t,r,b] = rects[i], style = list.children[i].style;
    if (!previous || l !== previous[0]) style.left = 100 * l / screen.w + "%";
    if (!previous || t !== previous[1]) style.top = 100 * t / screen.h + "%";
    if (!previous || r-l !== previous[2]-previous[0]) style.width = 100 * (r-l) / screen.w + "%";
    if (!previous || b-t !== previous[3]-previous[1]) style.height = 100 * (b-t) / screen.h + "%";
  }
  function paintSelection() {
    for (let i = 0; i < rects.length; i++) {
      const el = list.children[i];
      const pressed = String(selected.has(i)), tabIndex = i === active ? 0 : -1;
      if (el.getAttribute("aria-pressed") !== pressed) el.setAttribute("aria-pressed", pressed);
      if (el.tabIndex !== tabIndex) el.tabIndex = tabIndex;
    }
    onChange();
  }
  function refreshLabels() {
    for (const el of list.children) el.setAttribute("aria-label", label(+el.dataset.index + 1));
  }
  // Anonymous symbols stand in for Explorer items. None of these shapes
  // depend on a file extension, icon bitmap, or title from the desktop.
  const symbols=[
    '<path fill="#58abf6" d="M2 6Q2 3 5 3h6l3 3h12q3 0 3 3v15q0 3-3 3H5q-3 0-3-3Z"/><path fill="#dfedff" d="M4 9h23v11H4z"/><rect fill="#7ccfff" x="1" y="10" width="30" height="18" rx="3"/>',
    '<rect x="3" y="2" width="26" height="28" rx="6" fill="#fff"/><rect x="5" y="5" width="22" height="20" rx="3" fill="#7fc4ec"/><circle cx="21" cy="11" r="3.2" fill="#ffec9c"/><path fill="#328598" d="m5 20 7-7 7 7 4-3 4 4v4H5Z"/>',
    '<rect x="3" y="2" width="26" height="28" rx="5" fill="#fffdf7"/><path d="M3 8q0-6 6-6h14q6 0 6 6v3H3Z" fill="#ffc248"/><path d="M8 16h16M8 20h16M8 24h10" stroke="#a9a098" stroke-width="1.6"/>',
    '<rect x="2" y="2" width="28" height="28" rx="7" fill="#ff626c"/><path fill="#fff" d="M13 10l11-3v13q-1 5-6 3t3-6v-6l-6 2v10q-1 5-7 3t5-6Z"/>',
    '<path fill="#f9faff" d="M6 4q0-2 2-2h10l8 8v18q0 2-2 2H8q-2 0-2-2Z"/><path d="M18 2v8h8" fill="#bad1e6"/><path stroke="#6295d0" stroke-width="2" d="M10 14h12M10 18h12M10 22h7"/>',
    '<rect x="2" y="2" width="28" height="28" rx="7" fill="#9580d8"/><path d="m12 9 11 7-11 7Z" fill="#fff"/>',
  ];
  function sync(next, size) {
    cancelGesture(false);
    cancelAnimationFrame(queued);
    queued = 0;
    const previous = screen?.w === size?.w && screen?.h === size?.h ? rects : [];
    screen = size;
    desktop = next;
    history = [];
    selected.clear();
    rects = screen && next?.vis ? next.r : [];
    const focused = list.contains(document.activeElement) ? Number(document.activeElement.dataset.index) : 0;
    active = focused < rects.length ? focused : 0;
    layer.hidden = !rects.length;
    while (list.childElementCount > rects.length) list.lastElementChild.remove();
    for (let i = 0; i < rects.length; i++) {
      if (!list.children[i]) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "trial-icon";
        btn.dataset.index = i;
        btn.setAttribute("aria-label", label(i + 1));
        const glyph=document.createElement("i");
        glyph.innerHTML=`<svg viewBox="0 0 32 32" aria-hidden="true">${symbols[i%6]}</svg>`;
        btn.append(glyph, document.createElement("b"));
        list.append(btn);
      }
      position(i, previous[i]);
    }
    paintSelection();
  }
  function restore(points) {
    const previous = rects;
    rects = points;
    for (let i = 0; i < rects.length; i++) {
      if (previous[i] !== rects[i]) position(i, previous[i]);
    }
    publish();
  }
  function reset() {
    const changed = editing();
    cancelGesture(false);
    history = [];
    selected.clear();
    if (changed) restore(desktop.r);
    paintSelection();
  }
  function undo() {
    if (gesture) return cancelGesture();
    if (!history.length) return;
    restore(history.pop());
    if (!history.length) selected.clear();
    paintSelection();
  }
  function remember(points) {
    // Keep the original layout as the final undo even after a long trial.
    if (history.length === 24) history.splice(1,1);
    history.push(points);
  }
  function translate(start, dx, dy) {
    // Clamp the group, not each icon, so it keeps its shape at the edges.
    let x0 = 0, y0 = 0, x1 = screen.w, y1 = screen.h;
    for (const i of selected) {
      const [l,t,r,b] = start[i];
      x0 = Math.min(x0, l); y0 = Math.min(y0, t);
      x1 = Math.max(x1, r); y1 = Math.max(y1, b);
    }
    for (const i of selected) {
      const [l,t,r,b] = start[i];
      dx = limits(dx, x0-l, x1-r);
      dy = limits(dy, y0-t, y1-b);
    }
    const previous = rects;
    rects = start.slice();
    for (const i of selected) {
      const [l,t,r,b] = start[i];
      rects[i] = [l+dx,t+dy,r+dx,b+dy];
      position(i, previous[i]);
    }
    return dx !== 0 || dy !== 0;
  }
  function release() {
    const {id} = gesture;
    gesture = null;
    if (layer.hasPointerCapture(id)) layer.releasePointerCapture(id);
    box.hidden = true;
    layer.classList.remove("moving");
  }
  function cancelGesture(notify = true) {
    if (!gesture) return;
    const {before, previous, moved, previousActive} = gesture;
    release();
    selected = previous;
    active = previousActive;
    if (notify) {
      if (moved) restore(before);
      paintSelection();
      if (list.contains(document.activeElement)) list.children[active]?.focus({preventScroll:true});
    }
  }
  layer.addEventListener("pointerdown", e => {
    if (disabled || gesture || !e.isPrimary || e.button !== 0) return;
    const index = indexOf(e), extend = e.ctrlKey || e.metaKey || e.shiftKey;
    const previous = new Set(selected), previousActive = active;
    if (index !== undefined) {
      active = +index;
      if (extend && selected.has(active)) {
        selected.delete(active);
        paintSelection();
        return;
      }
      if (!extend && !selected.has(active)) selected.clear();
      selected.add(active);
    } else if (!extend) selected.clear();
    gesture = {id:e.pointerId, x:e.clientX, y:e.clientY, area:layer.getBoundingClientRect(),
      selecting:index === undefined, extend, previous, previousActive, before:rects, moved:false};
    layer.setPointerCapture(e.pointerId);
    paintSelection();
    list.children[active]?.focus({preventScroll:true});
    e.preventDefault();
  });
  function track(e) {
    if (!gesture || e.pointerId !== gesture.id) return;
    const g = gesture, {width,height,left,top} = g.area;
    const dx = e.clientX-g.x, dy = e.clientY-g.y;
    if (!g.moved && box.hidden && Math.hypot(dx,dy)<3) return;
    if (g.selecting) {
      const l = limits(Math.min(g.x,e.clientX)-left,0,width);
      const r = limits(Math.max(g.x,e.clientX)-left,0,width);
      const t = limits(Math.min(g.y,e.clientY)-top,0,height);
      const b = limits(Math.max(g.y,e.clientY)-top,0,height);
      box.hidden = false;
      box.style.cssText = `left:${l}px;top:${t}px;width:${r-l}px;height:${b-t}px`;
      selected = g.extend ? new Set(g.previous) : new Set();
      rects.forEach(([x0,y0,x1,y1],i) => {
        const x = (x0+x1)*.5*width/screen.w, y = (y0+y1)*.5*height/screen.h;
        if (x>=l && x<=r && y>=t && y<=b) selected.add(i);
      });
      if (selected.size && !selected.has(active)) active = selected.values().next().value;
      paintSelection();
    } else {
      const changed = translate(g.before, Math.round(dx*screen.w/width), Math.round(dy*screen.h/height));
      if (g.moved !== changed) {
        g.moved = changed;
        layer.classList.toggle("moving",changed);
        onChange();
      }
      moveNextFrame();
    }
  }
  layer.addEventListener("pointermove", track);
  layer.addEventListener("pointerup", e => {
    if (!gesture || gesture.id !== e.pointerId) return;
    track(e);
    if (gesture.moved) remember(gesture.before);
    const publishNow = gesture.moved || queued;
    release();
    list.children[active]?.focus({preventScroll:true});
    if (publishNow) publish(true);
    onChange();
  });
  for (const event of ["pointercancel","lostpointercapture"])
    layer.addEventListener(event, e => { if (gesture?.id === e.pointerId) cancelGesture(); });
  window.addEventListener("blur", () => cancelGesture());
  new ResizeObserver(() => {
    if (!gesture) return;
    const {width,height} = layer.getBoundingClientRect();
    if (width !== gesture.area.width || height !== gesture.area.height) cancelGesture();
  }).observe(layer);
  layer.addEventListener("focusin", e => {
    const index = indexOf(e);
    if (index === undefined || active === +index) return;
    active = +index;
    paintSelection();
  });
  layer.addEventListener("keydown", e => {
    if (gesture || disabled || indexOf(e) === undefined) return;
    const key = e.key.toLowerCase();
    if (key === "home" || key === "end" || ((e.ctrlKey || e.metaKey) && key.startsWith("arrow"))) {
      const step = key === "arrowleft" || key === "arrowup" ? -1 : 1;
      const next = key === "home" ? 0 : key === "end" ? rects.length-1
        : (active+step+rects.length)%rects.length;
      list.children[next].focus({preventScroll:true});
    } else if ((e.ctrlKey || e.metaKey) && key === "a") {
      selected = new Set(rects.keys());
    } else if (key === " " || key === "enter") {
      if (selected.has(active)) selected.delete(active);
      else selected.add(active);
    } else {
      const dirs = {arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]};
      const dir = dirs[key];
      if (!dir) return;
      if (!selected.size) selected.add(active);
      const start = rects, step = Math.round((e.shiftKey ? 40 : 8)*(devicePixelRatio || 1));
      if (translate(start,dir[0]*step,dir[1]*step)) {
        remember(start);
        moveNextFrame();
      }
    }
    e.preventDefault();
    paintSelection();
  });
  return {
    sync, publish, reset, undo, editing, refreshLabels,
    count: () => selected.size,
    canUndo: () => history.length > 0,
    setDisabled(value) {
      if (value && gesture) cancelGesture();
      disabled = value;
      layer.inert = value;
    },
    escape() {
      if (gesture) { cancelGesture(); return true; }
      if (!selected.size && !editing()) return false;
      reset();
      return true;
    },
  };
};
