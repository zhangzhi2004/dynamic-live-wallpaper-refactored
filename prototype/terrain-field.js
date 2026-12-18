"use strict";

// Sample the transition at the time a layout arrives, including when
// multiple Explorer messages arrive between two rendered frames.
window.terrainBlend = function (now, start, duration) {
  const t = Math.max(0, Math.min((now - start) / duration, 1));
  return 1 - (1 - t) * (1 - t);
};

// All three wallpapers use the same warped icon density. A moving group
// usually leaves the exact same set of stationary icons on each update.
window.createTerrainField = function (width, height, step, noise) {
  const length = width * height;
  const baseline = Math.sqrt(-Math.log(0.35));
  const floor = Math.exp(-30);
  let density, layout, sigma, warp, result, revisions = 0;
  let stationary, moving = null;
  let arrivals = [];
  const left = new Int32Array(height), right = new Int32Array(height);

  function addRectangle(rect, count, inverseSigma, warpAmount, markOnly = false) {
    const { cx, cy, hw, hh } = rect;
    const radius = 5.5 * sigma + Math.max(hw, hh) * 0.5 + warpAmount * 0.5;
    const x0 = Math.max(0, Math.floor((cx - radius) / step));
    const x1 = Math.min(width - 1, Math.ceil((cx + radius) / step));
    const y0 = Math.max(0, Math.floor((cy - radius) / step));
    const y1 = Math.min(height - 1, Math.ceil((cy + radius) / step));
    for (let y = y0; y <= y1; y++) {
      left[y] = Math.min(left[y], x0);
      right[y] = Math.max(right[y], x1);
      if (markOnly) continue;
      const row = y * width;
      for (let x = x0; x <= x1; x++) {
        const i = row + x;
        const dx = Math.max(0, Math.abs(x * step + noise.wx[i] * warpAmount - cx) - hw * 0.5);
        const dy = Math.max(0, Math.abs(y * step + noise.wy[i] * warpAmount - cy) - hh * 0.5);
        density[i] += count * Math.exp(-(dx * dx + dy * dy) * inverseSigma);
      }
    }
  }

  function empty(sigmaValue) {
    return { s: new Float32Array(length).fill(sigmaValue * (Math.sqrt(30) - baseline)) };
  }

  function compute(rects, sigmaValue, warpValue) {
    arrivals = [];
    const next = new Map();
    for (const rect of rects) {
      const key = `${rect.cx},${rect.cy},${rect.hw},${rect.hh}`;
      const entry = next.get(key);
      if (entry) entry.count++;
      else next.set(key, { rect, count: 1 });
    }
    const removed = [], added = [];
    const compatible = !!density && sigma === sigmaValue && warp === warpValue;
    if (compatible) {
      for (const [key, entry] of layout) {
        const count = (next.get(key)?.count ?? 0) - entry.count;
        if (count < 0) removed.push({ key, rect: entry.rect, count: -count });
        if (count > 0) added.push({ key, rect: entry.rect, count });
      }
      for (const [key, entry] of next) if (!layout.has(key)) added.push({key, ...entry});
      if (!removed.length && !added.length) return result;
    }

    // Host messages carry only rectangles. Keep the newly occupied
    // positions for short, local reactions, ignoring mere reordering.
    if (compatible) arrivals = added;
    sigma = sigmaValue;
    warp = warpValue;
    layout = next;
    const reuse = compatible && moving && moving.size === removed.length &&
      removed.every(({key, count}) => moving.get(key) === count);
    // Rebase after unrelated edits to bound cancellation in low densities.
    const rebuild = !compatible || (!reuse && (removed.length >= next.size || revisions >= 96));
    const inverseSigma = 1 / (sigma * sigma);
    const warpAmount = warp * 2.2;
    left.fill(rebuild ? 0 : width);
    right.fill(rebuild ? width - 1 : -1);
    if (rebuild) {
      if (density) density.fill(0);
      else density = new Float64Array(length);
      moving = null;
      revisions = 0;
      for (const { rect, count } of next.values())
        addRectangle(rect, count, inverseSigma, warpAmount);
    } else {
      if (reuse) density.set(stationary);
      for (const { rect, count } of removed)
        addRectangle(rect, -count, inverseSigma, warpAmount, reuse);
      if (!reuse) {
        if (added.length) {
          stationary ??= new Float64Array(length);
          stationary.set(density);
        }
        revisions++;
      }
      moving = added.length ? new Map(added.map(({key, count}) => [key, count])) : null;
      for (const { rect, count } of added)
        addRectangle(rect, count, inverseSigma, warpAmount);
    }
    if (!next.size) {
      result = empty(sigma);
      return result;
    }

    // The renderer may still interpolate from the previous array. Copy it
    // before updating only the rows touched by the old and new footprints.
    const s = rebuild ? new Float32Array(length) : result.s.slice();
    for (let y = 0; y < height; y++) {
      const end = y * width + right[y];
      for (let i = y * width + left[y]; i <= end; i++) {
        const logDensity = Math.log(Math.max(density[i], floor));
        s[i] = sigma * (Math.sqrt(Math.max(-logDensity, 0)) - baseline)
          - sigma * 0.6 * Math.max(logDensity, 0);
      }
    }
    result = { s };
    return result;
  }

  return { compute, empty, get arrivals() { return arrivals; } };
};
