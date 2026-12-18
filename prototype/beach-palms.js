// 沙滩的五款椰子树，树根更靠沙地内侧；素材和投影仅在初始化时合成。
const BEACH_PALM_STYLES = [
  {file: 'beach-coconut-palm-v2.png', foot: [.454, .98], crown: [9, -84], radius: 80},
  {file: 'beach-coconut-palm-curved.png', foot: [.470, .98], crown: [18, -80], radius: 84, faceSea: true},
  {file: 'beach-coconut-palm-airy.png', foot: [.415, .98], crown: [27, -82], radius: 84},
  {file: 'beach-coconut-palm-windswept.png', foot: [.25, .98], crown: [40, -78], radius: 78, width: 148, height: 138},
  {file: 'beach-coconut-palm-arch.png', foot: [.84, .98], crown: [-45, -65], radius: 70, width: 128, height: 119, size: 1.35, faceSea: true}
];
const beachPalmImages = BEACH_PALM_STYLES.map(style => {
  const image = new Image();image.src = 'assets/' + style.file;return image;
});
let beachPalmsScene = null;
const BEACH_PALM_VS = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform vec3 uCamera;
uniform vec4 uPalm;
uniform float uPalmMirror;
uniform float uBreeze;
uniform float uTime;
out vec2 palmUV;
void main() {
  const float rows[4] = float[](0.0, 0.38, 162.0 / 256.0, 1.0);
  vec2 corner = vec2(float(gl_VertexID & 1), rows[gl_VertexID >> 1]);
  vec2 local = corner * vec2(224.0, 256.0) - vec2(112.0, 162.0);
  local.x *= uPalmMirror;
  // Only the upper trunk and fronds flex. The trunk's foot and the soft
  // shadow built into the atlas stay pinned to the beach.
  float flex = smoothstep(14.0, 120.0, -local.y);
  float gust = sin(uTime * .80 - dot(uPalm.xy, vec2(.008, .004))) * 2.45;
  local.x += flex * (gust + sin(uTime * 1.67 + uPalm.w) * .52);
  local.x -= flex * uBreeze * (7.6 + 1.5 * sin(uTime * 4.7 + uPalm.w));
  vec2 p = (uPalm.xy + local * uPalm.z - uCamera.xy) * uCamera.z;
  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);
  palmUV = vec2((corner.x + uPalm.w) / ${BEACH_PALM_STYLES.length}.0, corner.y);
}`;
const BEACH_PALM_FS = `
uniform sampler2D uPalmAtlas;
uniform float uPalmOpacity;
in vec2 palmUV;
void main() {
  vec4 tree = texture(uPalmAtlas, palmUV);
  if (tree.a < .002) discard;
  float alpha = tree.a * uPalmOpacity;
  o = vec4(beachLight(tree.rgb) * alpha, alpha);
}`;

function makeMaldivesPalmAtlas() {
  const atlas = document.createElement('canvas');atlas.width = 224 * BEACH_PALM_STYLES.length * 2;atlas.height = 256 * 2;
  const ctx = atlas.getContext('2d');ctx.scale(2, 2);
  for (let variant = 0; variant < BEACH_PALM_STYLES.length; variant++) {
    const image = beachPalmImages[variant], style = BEACH_PALM_STYLES[variant];
    const width = style.width || 168, height = style.height || 156;
    const footX = style.foot[0] * width, footY = style.foot[1] * height;
    // 每种轮廓分别投影；树根位置不随素材的透明留白变化。
    const shadow = document.createElement('canvas');shadow.width = 448;shadow.height = 512;
    const shadowCtx = shadow.getContext('2d');shadowCtx.scale(2, 2);
    shadowCtx.translate(112, 162);shadowCtx.transform(.85, .08, 0, -.50, 0, 0);
    shadowCtx.drawImage(image, -footX, -footY, width, height);
    shadowCtx.setTransform(1, 0, 0, 1, 0, 0);shadowCtx.globalCompositeOperation = 'source-in';
    shadowCtx.fillStyle = '#3c6257';shadowCtx.fillRect(0, 0, shadow.width, shadow.height);
    ctx.save();ctx.translate(variant * 224, 0);
    ctx.save();ctx.globalAlpha = .20;ctx.filter = 'blur(1.2px)';ctx.drawImage(shadow, 0, 0, 224, 256);ctx.restore();
    ctx.save();ctx.globalAlpha = .17;ctx.fillStyle = '#516051';
    ctx.beginPath();ctx.ellipse(112, 162, 4.4, 1.6, 0, 0, Math.PI * 2);ctx.fill();ctx.restore();
    ctx.save();ctx.translate(112, 162);ctx.filter = 'saturate(.94) brightness(.98)';
    ctx.drawImage(image, -footX, -footY, width, height);ctx.restore();ctx.restore();
  }
  // 一次性压低黄色与饱和度，保持偏灰的深绿色；不增加每帧的调色开销。
  const pixels = ctx.getImageData(0, 0, atlas.width, atlas.height), rgba = pixels.data;
  for (let i = 0; i < rgba.length; i += 4) {
    if (!rgba[i + 3]) continue;
    let r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const yellow = Math.max(0, Math.min(1, (r / Math.max(g, 1) - .60) / .35)) * Math.max(0, Math.min(1, (g - b) / 50));
    r *= 1 - yellow * .22;g *= 1 - yellow * .06;b += yellow * 10;
    const gray = r * .2126 + g * .7152 + b * .0722;
    rgba[i] = (gray + (r - gray) * .70) * .97;
    rgba[i + 1] = (gray + (g - gray) * .70) * .97;
    rgba[i + 2] = (gray + (b - gray) * .70) * .97;
  }
  ctx.putImageData(pixels, 0, 0);
  const texture = gl.createTexture();gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

function beachPalmClear(x, y, radius) {
  return icons.every(icon => {
    const dx = Math.max(icon.x - 7 - x, 0, x - icon.x - icon.w - 7);
    const dy = Math.max(icon.y - 7 - y, 0, y - icon.y - icon.h - 7);
    return Math.hypot(dx, dy) > radius;
  });
}
function palmFits(x, y, variant, scale, mirror, retained = false) {
  const shore = sampleArr(FB.s, x, y);
  // A small margin prevents churn as the shore passes a tree's root.
  if (retained ? shore > -18 || shore < -66 : shore > -25 || shore < -58) return false;
  const style = BEACH_PALM_STYLES[variant], radius = style.radius * scale;
  const cx = x + style.crown[0] * scale * mirror, cy = y + style.crown[1] * scale;
  return cx >= radius+3 && cx <= W-radius-3 && cy >= radius+3 &&
    beachPalmClear(x,y-16*scale,10*scale) && beachPalmClear(cx,cy,radius);
}
function palmScale(variant) {
  return .565 * coastUnit() * (BEACH_PALM_STYLES[variant].size || 1);
}
function chooseMaldivesPalms(count, retained) {
  const random = mulberry32((seed ^ 0x41fc72) >>> 0), chosen = retained.slice(), order = BEACH_PALM_STYLES.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {const j = Math.floor(random() * (i + 1));[order[i], order[j]] = [order[j], order[i]];}
  const styleRandom = mulberry32((seed ^ 0x6ac309) >>> 0);
  while (order.length < 10) order.push(Math.floor(styleRandom() * BEACH_PALM_STYLES.length));
  // 在整片合适的沙地中均匀抽选，不偏向同一条等距岸线；固定种子避免每帧跳动。
  for (const [slot,variant] of order.entries()) {
    if (chosen.length >= count) break;
    if (chosen.some(tree => tree.slot === slot)) continue;
    const pick = mulberry32((seed ^ 0x41fc72 ^ Math.imul(slot+1,0x9e3779b1)) >>> 0);
    const style = BEACH_PALM_STYLES[variant], spacing = 60 + pick() * 35;
    const scale = palmScale(variant);
    const radius = style.radius * scale, offsetX = pick() * 13, offsetY = pick() * 13;
    let best = null, bestScore = -Infinity;
    for (let y = 100 * scale + offsetY; y < H - TASKBAR - 55 * scale; y += 13) for (let x = radius + 5 + offsetX; x < W - radius - 5; x += 13) {
      const shore = sampleArr(FB.s, x, y);
      if (shore > -25 || shore < -58) continue;
      let closest = Infinity;
      for (const q of chosen) closest = Math.min(closest,(q.x-x)**2+(q.y-y)**2);
      if (closest < spacing*spacing) continue;
      const seaX = style.faceSea ? sampleArr(FB.s, x + 8, y) - sampleArr(FB.s, x - 8, y) : 0;
      const mirror = style.faceSea && seaX * style.crown[0] < 0 ? -1 : 1;
      if (!palmFits(x,y,variant,scale,mirror)) continue;
      const separation = Math.min(1, Math.sqrt(closest)/Math.max(145, W*.22));
      const score = pick() + separation*.38 - Math.abs(shore+39)*.004;
      if (score > bestScore) {
        bestScore = score;
        best = {x,y,scale,variant,mirror,slot};
      }
    }
    if (best) chosen.push(best);
  }
  return chosen;
}

function prepareBeachPalms(now) {
  if (!FB || !beachPalmImages.every(image => image.complete && image.naturalWidth)) return;
  if (!beachPalmsScene) beachPalmsScene = {atlas: makeMaldivesPalmAtlas(), palms: [], previous: now};
  const scene = beachPalmsScene;
  const count = Math.max(0, Math.min(10, Math.round(Number.isFinite(P.palms) ? P.palms : 4)));
  const reset = scene.seed !== seed || scene.width !== W || scene.height !== H;
  const resized = scene.unit !== coastUnit();
  const layoutChanged = reset || resized || scene.field !== FB || scene.icons !== icons;
  const settled = paused || curMix > .82;
  if (layoutChanged || scene.count !== count || (scene.refill && settled)) {
    const valid = tree => palmFits(tree.x,tree.y,tree.variant,tree.scale,tree.mirror,true);
    const previous = reset ? [] : resized ? scene.placements.map(p=>({...p,scale:palmScale(p.variant)})) : scene.placements;
    if (reset || resized || count !== scene.count) {
      scene.reserve = null;
      scene.original = null;
    }
    const retained = previous.filter(valid).slice(0,count);
    // Avoid a full placement search on every drag event. Only replant
    // vacancies when the sand has stopped moving under the roots.
    scene.refill = retained.length < count && !settled && !reset && scene.count === count;
    if (scene.refill && previous.length && !scene.reserve) scene.reserve = previous;
    let next = retained;
    // When a preview trial ends the original trees are valid again.
    if (PREVIEW && scene.original && scene.original.every(valid) && scene.original.length === count) {
      next = scene.original;
      scene.refill = false;
      scene.reserve = null;
    } else if (retained.length < count && !scene.refill) {
      if (scene.reserve) next = scene.reserve.filter(valid).slice(0,count);
      next = chooseMaldivesPalms(count,next);
      scene.reserve = null;
    }
    if (PREVIEW && !scene.original && next.length === count) scene.original = next;
    scene.field = FB;scene.icons = icons;scene.seed = seed;scene.width = W;scene.height = H;
    scene.count = count;scene.unit=coastUnit();
    if (!reset && !resized && next.length === previous.length && next.every((p,i)=>p===previous[i])) return;
    scene.placements = next;
    scene.footprints = next.flatMap(palm => {
      const style = BEACH_PALM_STYLES[palm.variant];
      return [
        { x: palm.x, y: palm.y, radius: 8 * palm.scale },
        { x: palm.x + style.crown[0] * palm.scale * palm.mirror,
          y: palm.y + style.crown[1] * palm.scale,
          radius: style.radius * palm.scale * 0.63 },
      ];
    });
    for (const old of scene.palms) old.retiring = true;
    for (const p of next) {
      const old = scene.palms.find(q => q.slot===p.slot && q.x===p.x && q.y===p.y && q.variant===p.variant && q.mirror===p.mirror);
      if (old) {old.retiring = false;old.scale=p.scale;}
      else scene.palms.push({...p, opacity: 0, retiring: false});
    }
  }
}

function drawMaldivesPalms(now, pass, configurePass, context) {
  if (!beachPalmsScene) return;
  const scene = beachPalmsScene, dt = Math.max(0, Math.min(.1, (now - scene.previous) / 1000));
  scene.previous = now;
  if (!scene.palms.length) return;
  configurePass(now, pass, context);
  gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D, scene.atlas);gl.uniform1i(pass.U.uPalmAtlas, 6);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  for (const palm of scene.palms) {
    const onSand = Math.max(0, Math.min(1, -curS(palm.x, palm.y) / 4));
    const target = palm.retiring ? 0 : onSand;
    if (paused || (palm.retiring && onSand===0)) palm.opacity=target;
    else palm.opacity += (target - palm.opacity) * (1 - Math.exp(-dt * (palm.retiring ? 9 : 5)));
    if (palm.opacity < .003) continue;
    gl.uniform4f(pass.U.uPalm, palm.x, palm.y, palm.scale, palm.variant);gl.uniform1f(pass.U.uPalmOpacity, palm.opacity);
    gl.uniform1f(pass.U.uPalmMirror, palm.mirror);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 8);
  }
  scene.palms = scene.palms.filter(p => !p.retiring || p.opacity > .003);
  gl.disable(gl.BLEND);
}
