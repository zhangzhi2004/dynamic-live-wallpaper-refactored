"use strict";
// Extra inhabitants for the two upstream landscapes. Cached illustrated sprites
// are drawn as one instanced batch; all placements use the original terrain field.
window.SceneElements = (() => {
  const TAU = Math.PI * 2;
  const definitions = {
    meadow: [
      ["flowers", "鲜花", 30, 12],
      ["mushrooms", "蘑菇", 20, 6],
      ["butterflies", "蝴蝶", 20, 7],
      ["fireflies", "萤火虫", 30, 10],
      ["rabbits", "兔子", 6, 2],
      ["windmills", "风车", 3, 1],
    ],
    beach: [
      ["umbrellas", "遮阳伞", 8, 2],
      ["shells", "贝壳", 30, 10],
      ["starfish", "海星", 20, 5],
      ["crabs", "螃蟹", 12, 3],
      ["sailboats", "帆船", 6, 2],
      ["turtles", "海龟", 8, 2],
    ],
  };
  // Sizes describe full tiles, including air around the silhouette. At
  // 1000px high, a boy is about 53px tall, a rabbit 25px, a flower 16px.
  const rules = {
    flowers: { size: 26, clear: 15, zone: "grass" },
    mushrooms: { size: 22, clear: 14, zone: "grass" },
    butterflies: { size: 18, clear: 11, zone: "grass", speed: 10 },
    fireflies: { size: 15, clear: 9, zone: "grass", speed: 5 },
    rabbits: { size: 32, clear: 20, zone: "grass", speed: 11 },
    windmills: { size: 112, clear: 50, zone: "grass" },
    umbrellas: { size: 94, clear: 46, zone: "sand", avoidCanopy: true },
    shells: { size: 18, clear: 11, zone: "sand" },
    starfish: { size: 20, clear: 13, zone: "shore" },
    crabs: { size: 23, clear: 15, zone: "shore", speed: 9 },
    sailboats: { size: 78, clear: 42, zone: "water", speed: 8 },
    turtles: { size: 35, clear: 22, zone: "water", minWater: 59, speed: 6 },
  };
  const traceRules = {
    rabbits: { ink: "bentGrass", life: 1.55, clear: 7, zone: "grass" },
    crabs: { ink: "sandPrints", life: 8, step: 7, clear: 6, zone: "sand" },
    sailboats: {
      ink: "wake",
      life: 4.4,
      step: 4.5,
      clear: 9,
      zone: "water",
      minWater: 10,
    },
    turtles: {
      ink: "wake",
      life: 2.7,
      step: 4.5,
      clear: 7,
      zone: "water",
      minWater: 10,
    },
  };
  const states = new WeakMap();
  const INSTANCE_FLOATS = 12;
  const steeringOffsets = [0, 0.35, -0.35, 0.8, -0.8, 1.4, -1.4, Math.PI];
  let lastState;
  let lightMix, lightTime;
  function lighting(now, preset, paused = false) {
    const dusk = preset === 1 ? 1 : 0;
    const night = preset === 2 ? 1 : 0;
    if (!lightMix || paused) lightMix = { dusk, night };
    const dt = Math.max(0, Math.min(now - (lightTime ?? now), 100));
    const blend = 1 - Math.exp(-dt / 475);
    lightMix.dusk += (dusk - lightMix.dusk) * blend;
    lightMix.night += (night - lightMix.night) * blend;
    lightTime = now;
    return lightMix;
  }
  function random(seed) {
    return () => {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(text) {
    let n = 2166136261;
    for (const c of text) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
    return n;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function defaults(theme) {
    return Object.fromEntries(
      definitions[theme].map(([key, label, max, value]) => [key, value]),
    );
  }
  function sliders(theme) {
    return definitions[theme].map(([key, label, max]) => ({
      key,
      label,
      min: 0,
      max,
      step: 1,
      fmt: (v) => String(v),
    }));
  }
  function normalize(theme, values) {
    const out = values && typeof values === "object" ? { ...values } : {};
    for (const [key, label, max] of definitions[theme])
      if (key in out) {
        if (typeof out[key] !== "number" || !Number.isFinite(out[key]))
          delete out[key];
        else out[key] = clamp(Math.round(out[key]), 0, max);
      }
    if ("detailScale" in out) {
      if (Number.isFinite(out.detailScale)) out.detailScale=clamp(Math.round(out.detailScale),80,120);
      else delete out.detailScale;
    }
    return out;
  }
  const animatedFrames = {flowers:8,sailboats:8,...SceneCast.counts};
  const variantCount = {flowers:4,shells:4,...SceneCast.variants};
  const thumbnails = new Map();

  function paint(ctx, kind, phase, variant) {
    SceneArt.paint(
      ctx,
      kind,
      phase,
      variant,
      random(hash(kind) + variant * 171),
    );
  }
  function thumbnail(kind) {
    if (SceneCast.counts[kind]) return SceneCast.thumbnail(kind);
    if (!rules[kind]) return "";
    if (!thumbnails.has(kind)) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 128;
      const ctx = canvas.getContext("2d");
      paint(ctx, kind, 0, 0);
      if (kind === "windmills") {
        ctx.save();
        ctx.translate(0, -11);
        paint(ctx, "blades", 0, 0);
        ctx.restore();
      }
      thumbnails.set(kind, canvas.toDataURL("image/png"));
    }
    return thumbnails.get(kind);
  }
  function makeAtlas(theme) {
    // Only build the active theme's tiles. Common effects have a single tile.
    const kinds = definitions[theme].map(([kind]) => kind);
    const effects =
      theme === "meadow"
        ? ["blades", "contact", "bentGrass", "lantern", "lightSpill"]
        : [
            "contact",
            "wake",
            "sandPrints",
            "reflection",
            "kayaks",
            "birds",
            "surfaceRing",
            "bubble",
            "lantern",
            "lightSpill",
          ];
    // Reserve three rows for the largest props. Their source paintings
    // can then be seen at close range without scaling up every animation.
    const columns = 12, largeSide = 3;
    const large = theme === "beach" ? ["umbrellas"] : ["windmills", "blades"];
    const entries = {};
    let total = columns * largeSide, largeColumn = 0;
    for (const kind of [...kinds, ...effects]) {
      const frames = animatedFrames[kind] || 1;
      const variants = effects.includes(kind) ? 1 : variantCount[kind] ?? 3;
      if (large.includes(kind)) {
        entries[kind] = { first: largeColumn, frames, variants, side: largeSide };
        largeColumn += variants * largeSide;
      } else {
        entries[kind] = { first: total, frames, variants, side: 1 };
        total += frames * variants;
      }
    }
    const rows = Math.ceil(total / columns);
    const canvas = document.createElement("canvas");
    canvas.width = columns * 128;
    canvas.height = rows * 128;
    const ctx = canvas.getContext("2d");
    for (const [kind, { first, frames, variants, side }] of Object.entries(entries)) {
      for (let variant = 0; variant < variants; variant++) {
        for (let frame = 0; frame < frames; frame++) {
          const tile = first + (variant * frames + frame) * side;
          ctx.save();
          ctx.translate(
            (tile % columns) * 128,
            Math.floor(tile / columns) * 128,
          );
          ctx.scale(side, side);
          paint(ctx, kind, (frame / frames) * TAU, variant);
          ctx.restore();
        }
      }
    }
    return { canvas, columns, rows, entries, artReady: SceneArt.ready(theme) };
  }
  function shader(gl, type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function create(gl, theme) {
    const atlas = makeAtlas(theme),
      program = gl.createProgram();
    gl.attachShader(
      program,
      shader(
        gl,
        gl.VERTEX_SHADER,
        `#version 300 es
    precision highp float;
    layout(location=0) in vec4 pose;
    layout(location=1) in vec4 tile;
    layout(location=2) in vec4 surface;
    uniform vec2 resolution, atlasGrid;
    uniform vec3 camera;
    out vec2 uv, nextUv, world;
    flat out float poseMix;
    flat out vec4 material;
    void main() {
      vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
      vec2 local = (corner - 0.5) * pose.zw;
      float c = cos(tile.w), s = sin(tile.w);
      world = pose.xy + mat2(c, s, -s, c) * local;
      vec2 position=(world-camera.xy)*camera.z/resolution;
      gl_Position = vec4(position*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
      // The vertical slot stores minus the cell span for large props in row zero.
      vec2 origin = vec2(tile.x, max(tile.y, 0.));
      uv = (origin + corner * max(1., -tile.y)) / atlasGrid;
      material = vec4(tile.z, surface.xyz);
      float nextTile = floor(surface.w);
      nextUv = (vec2(mod(nextTile, atlasGrid.x), floor(nextTile / atlasGrid.x)) + corner) / atlasGrid;
      poseMix = fract(surface.w);
    }`,
      ),
    );
    gl.attachShader(
      program,
      shader(
        gl,
        gl.FRAGMENT_SHADER,
        `#version 300 es
    precision highp float;
    uniform sampler2D atlas;
    uniform vec2 lighting;
    uniform float time;
    in vec2 uv, nextUv, world;
    flat in float poseMix;
    flat in vec4 material; // opacity, receives light, wet sand, immersion
    out vec4 color;
    void main() {
      vec4 s = texture(atlas, uv);
      vec2 dx = dFdx(uv), dy = dFdy(uv);
      if (poseMix > 0.002) s = mix(s, textureGrad(atlas, nextUv, dx, dy), poseMix);
      if (s.a < 0.003) discard;
      vec3 dusk = s.rgb * vec3(1.015, 0.92, 0.87) + vec3(0.048, 0.013, 0.040) * s.a;
      vec3 night = s.rgb * vec3(0.43, 0.59, 0.74) + vec3(0.025, 0.043, 0.079) * s.a;
      vec3 rgb = s.rgb + material.y * ((dusk - s.rgb) * lighting.x + (night - s.rgb) * lighting.y);
      rgb *= mix(vec3(1.), vec3(0.82, 0.88, 0.91), material.z);
      if (material.w > 0.) {
        float caustic = sin(world.x * 0.17 + world.y * 0.22 + sin(world.x * 0.092 - time * 0.5) - time * 1.4);
        float shimmer = smoothstep(0.76, 0.99, caustic) * (1.0 - lighting.y * 0.6);
        vec3 submerged = rgb * vec3(0.65, 0.88, 0.93) + s.a * vec3(0.054, 0.222, 0.251) * (0.54 + shimmer * 0.28);
        rgb = mix(rgb, submerged, material.w);
      }
      color = vec4(rgb, s.a) * material.x;
    }`,
      ),
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program));
    const vao = gl.createVertexArray(),
      buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(
        i,
        4,
        gl.FLOAT,
        false,
        INSTANCE_FLOATS * 4,
        i * 16,
      );
      gl.vertexAttribDivisor(i, 1);
    }
    const texture = gl.createTexture();
    uploadAtlas(gl, texture, atlas);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return {
      program,
      vao,
      buffer,
      texture,
      atlas,
      instances: new Float32Array(256 * INSTANCE_FLOATS),
      uniforms: Object.fromEntries(
        ["resolution", "camera", "atlasGrid", "atlas", "lighting", "time"].map((n) => [
          n,
          gl.getUniformLocation(program, n),
        ]),
      ),
      lists: {},
      previous: 0,
      time: 0,
      retry: 0,
      geometry: null,
    };
  }
  function uploadAtlas(gl, texture, atlas) {
    gl.activeTexture(gl.TEXTURE9);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    const premultiplied = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      atlas.canvas,
    );
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiplied);
    // Tiles have transparent margins at all three levels, avoiding colour
    // bleed and flicker when the settings preview shrinks the sprites.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  function snapshot(gl) {
    return {
      program: gl.getParameter(gl.CURRENT_PROGRAM),
      vao: gl.getParameter(gl.VERTEX_ARRAY_BINDING),
      buffer: gl.getParameter(gl.ARRAY_BUFFER_BINDING),
      active: gl.getParameter(gl.ACTIVE_TEXTURE),
      framebuffer: gl.getParameter(gl.FRAMEBUFFER_BINDING),
      viewport: gl.getParameter(gl.VIEWPORT),
      blend: gl.isEnabled(gl.BLEND),
      src: gl.getParameter(gl.BLEND_SRC_RGB),
      dst: gl.getParameter(gl.BLEND_DST_RGB),
      srcA: gl.getParameter(gl.BLEND_SRC_ALPHA),
      dstA: gl.getParameter(gl.BLEND_DST_ALPHA),
      scissor: gl.isEnabled(gl.SCISSOR_TEST),
      clear: gl.getParameter(gl.COLOR_CLEAR_VALUE),
    };
  }
  function restore(gl, s) {
    gl.useProgram(s.program);
    gl.bindVertexArray(s.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, s.buffer);
    gl.activeTexture(s.active);
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.framebuffer);
    gl.viewport(...s.viewport);
    gl.blendFuncSeparate(s.src, s.dst, s.srcA, s.dstA);
    s.blend ? gl.enable(gl.BLEND) : gl.disable(gl.BLEND);
    s.scissor ? gl.enable(gl.SCISSOR_TEST) : gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(...s.clear);
  }
  function iconClear(env, x, y, radius) {
    const clearance = (radius + 10) ** 2;
    for (const ic of env.icons) {
      const dx = Math.max(ic.x - x, 0, x - ic.x - ic.w);
      const dy = Math.max(ic.y - y, 0, y - ic.y - ic.h);
      if (dx * dx + dy * dy <= clearance) return false;
    }
    return true;
  }
  function terrainFits(rule, s) {
    const pad = rule.clear;
    if (rule.zone === "grass") return s > pad * 0.8 + 12;
    if (rule.zone === "sand") return s < -Math.max(12, pad * 0.45);
    if (rule.zone === "shore") return s < -9 && s > -125;
    return s > (rule.minWater ?? 90) + pad;
  }
  function permitted(env, rule, x, y, targetOnly = false) {
    const pad = rule.clear;
    if (
      x < pad + 4 ||
      y < pad + 4 ||
      x > env.width - pad - 4 ||
      y > env.height - pad - 4 ||
      !iconClear(env, x, y, pad)
    )
      return false;
    if (rule.zone==="water" && env.kayaks?.some(k=>
      Math.hypot(k.x-x,k.y-y)<k.size*.53+pad)) return false;
    if (env.avoid?.some((a) => Math.hypot(a.x - x, a.y - y) < a.radius + pad))
      return false;
    if (
      rule.avoidCanopy &&
      env.tallAvoid?.some(
        (a) => Math.hypot(a.x - x, a.y - y) < a.radius + pad * 0.6,
      )
    )
      return false;
    return (
      terrainFits(rule, env.targetField(x, y)) &&
      (targetOnly || terrainFits(rule, env.field(x, y)))
    );
  }
  function choose(env, kind, id, occupied, rule) {
    const r = random(env.seed ^ hash(kind) ^ Math.imul(id + 1, 48611));
    for (let k = 0; k < 800; k++) {
      const x = rule.clear + r() * (env.width - rule.clear * 2),
        y = rule.clear + r() * (env.height - rule.clear * 2);
      if (
        !permitted(env, rule, x, y, true) ||
        occupied.some(
          (a) =>
            Math.hypot(a.x - x, a.y - y) <
            (a.clear + rule.clear) * .88,
        )
      )
        continue;
      const angle = r() * TAU;
      const variant = id % (variantCount[kind] ?? 3);
      return {
        kind,
        id,
        x,
        y,
        angle,
        turn: Math.cos(angle) < 0 ? -1 : 1,
        phase: r() * TAU,
        variant,
        opacity: 0,
        proportion: 0.91 + r() * 0.18,
        clear: rule.clear,
      };
    }
    return null;
  }
  function rabbitPose(a, time) {
    // Hear the cloud before turning. Finish an airborne stride first and
    // keep the paws planted for the sniff, then continue from rest.
    const age = time - (a.listenAt ?? -10);
    const cycle = 4.75 + a.phase * .19;
    const beat = (a.listenAt == null ? time + a.phase * 1.07 :
      Math.max(0, age - 1.58)) % cycle;
    const second = beat >= 1.17;
    const hop = (beat - (second ? 1.35 : .18)) / (second ? .66 : .77);
    const flight = clamp(hop,0,1);
    const lift = 4 * flight * (1 - flight) * (second ? .75 : 1);
    const breath = .017 * Math.sin(time * 3.1 + a.phase);
    let pose = hop < -.14 ? 0 : hop < -.01 ? 2 : hop < .2 ? 3 : hop < .47 ? 4 :
      hop < .72 ? 5 : hop < .96 ? 6 : hop < 1.14 ? 7 : 0;
    let listening = false;
    if (age < 1.58 || beat > 2.51 && beat < 3.98) {
      const t = age < 1.58 ? age : beat - 2.51;
      // Pause on the listening pose, with a double twitch of the nose.
      pose = t < .1 ? 8 : t < .21 ? 9 : t < .45 ? 10 : t < .58 ? 11 :
        t < .77 ? 10 : t < .89 ? 11 : t < 1.29 ? 12 : 13;
      listening = true;
    } else if (beat >= 4.24 && beat < cycle - .22) pose = 1;
    return {
      lift: listening ? 0 : lift,
      pace: listening ? 0 : Math.sin(flight * Math.PI) * (second ? 1.32 : 1.6),
      pose, stretch: 1 + breath,
      expression: listening ? "listening" : lift ? "hopping" : pose===1 ? "content" : "resting",
    };
  }
  function greet(a,scene,answer=false) {
    const time=scene.time;
    a.waveAt = time;
    a.replyAt = null;
    a.greetAt = time + 8 + scene.chance()*10;
    if (answer) return;
    let closest = null, range = 220*scene.unit;
    for (const other of scene.lists.crabs) {
      if (a === other || other.opacity < .55 || other.replyAt != null ||
          time-(other.waveAt ?? -10)<1.8) continue;
      const d = Math.hypot(a.x-other.x,a.y-other.y);
      if (d < range) { range=d; closest=other; }
    }
    if (closest) closest.replyAt = time + .62 + .65*scene.chance();
  }
  function turtleBreath(a,scene) {
    a.breathStart = scene.time;
    a.nextBreath = scene.time+8.5+scene.chance()*5;
    a.bubbleCount = 1+Math.floor(scene.chance()*3);
    a.bubbles = [];
  }
  function beachMoments(scene,env) {
    const {crabs,turtles} = scene.lists;
    const visible = a => a.opacity>.6;
    env.moment([
      ["gull","kayaks",()=>env.flyBy?.()],
      ["greeting","crabs",()=>{
        const c = crabs.find(a=>visible(a) && a.pose==null) || crabs.find(visible);
        if (c) greet(c,scene);
        return c;
      }],
      ["bubbles","turtles",()=>{
        const t = turtles.find(a=>visible(a) && a.pose==null) || turtles.find(visible);
        if (t && (t.pose==null || scene.time-t.breathStart>1.83)) turtleBreath(t,scene);
        return t;
      }],
    ]);
  }
  // Cache the emission point in water coordinates so a floating bubble
  // does not follow a turtle that has turned or started to dive.
  function exhale(a,t,scene) {
    const angle = Math.sin(a.angle)*.44*a.turn;
    for (let i=0; i<a.bubbleCount; i++) {
      const age = t - 1.05 - i*.34;
      if (age<0 || age>1.12 || a.bubbles[i]) continue;
      const dx = a.turn*.418, dy = -.067;
      a.bubbles[i] = {
        x:a.x+a.size*(dx*Math.cos(angle)-dy*Math.sin(angle)),
        y:a.y+a.size*(dx*Math.sin(angle)+dy*Math.cos(angle)-.036),
        start:scene.time-age, turn:a.turn, drift:scene.chance()*.17,
        scale:.115+scene.chance()*.074,
      };
    }
  }
  function drawBubbles(a,time,add) {
    for (const drop of a.bubbles ?? []) {
      if (!drop) continue;
      const t=(time-drop.start)/1.12;
      if (t<0 || t>=1) continue;
      const pos={
        x:drop.x+drop.turn*a.size*(drop.drift*t+.047*Math.sin(6*t)),
        y:drop.y-a.size*(.44*t+.15*t*t),
        size:a.size*drop.scale*(.65+.53*smooth(t*4)),emissive:true,
      };
      if (t<.84) add("bubble",a,{...pos,alpha:a.opacity*smooth(t*8)*.96});
      else {
        const pop=(t-.84)/.16;
        add("surfaceRing",a,{...pos,size:pos.size*(1.2+pop),aspect:1.8,
          alpha:a.opacity*(1-pop),angle:drop.turn*pop});
      }
    }
  }
  function animateWildlife(a, scene, env, cloudMoved) {
    const time = scene.time;
    if (a.kind === "rabbits") {
      if (cloudMoved && time > (a.listenAt ?? -10) + 1.7) {
        const near = env.arrivals.find(({rect}) =>
          Math.hypot(a.x-rect.cx,a.y-rect.cy) < Math.max(152,a.size * 5.4));
        if (near) a.listenTurn = Math.sign(near.rect.cx - a.x) || a.turn;
      }
      if (a.listenTurn && !a.rabbit?.lift) {
        a.turn = a.listenTurn;
        a.listenTurn = 0;
        a.listenAt = time;
      }
      a.rabbit = rabbitPose(a,time);
      a.pose = a.rabbit.pose;
      a.expression = a.rabbit.expression;
    } else if (a.kind === "crabs") {
      const wet = env.swashAt(a.x,a.y);
      const wave = wet > .12 && !(a.wet > .12);
      if (!env.paused && a.replyAt != null) {
        if (time >= a.replyAt) greet(a,scene,true);
      } else if (!env.paused && ((wave && time-(a.waveAt??-10)>2) ||
          time >= (a.greetAt ?? 3+a.phase))) greet(a,scene);
      a.wet = wet;
      const age = time - (a.waveAt ?? -10);
      a.pose = age < 1.54 ? age < .11 ? 10 : age < .22 ? 11 : age < .42 ? 12 :
        age < .73 ? 13 : age < .94 ? 12 : age < 1.24 ? 13 : age < 1.39 ? 14 : 15 : null;
      a.expression = a.pose == null ? "scuttling" : a.pose === 12 ? "wink" : "waving";
    } else if (a.kind === "turtles") {
      // A held breath at the crest. Eye opening, the ring and the depth
      // colour are tied to the very same surfacing clock.
      if (a.nextBreath == null) a.nextBreath = time + .75+a.phase*1.25;
      if (!env.paused && time>=a.nextBreath) turtleBreath(a,scene);
      const t = time - (a.breathStart ?? -10);
      if (!env.paused && t>=1.05 && t<2) exhale(a,t,scene);
      a.surface = .5 - .5 * Math.cos(Math.PI * clamp(Math.min(t,3.45-t)/.94,0,1));
      a.pose = t < 3.22 ? t < .35 ? 8 : t < 1.05 ? 9 : t < 1.55 ? 10 :
        t < 1.89 ? 9 : t < 2.18 ? 10 : t < 2.77 ? 9 : 11 : null;
      a.expression = a.pose == null ? "gliding" : a.pose === 10 ? "breathing" : "surfacing";
    }
  }
  function detailUnit(width,height,percent=100) {
    return clamp((Math.min(width,height)/1000)**.82,.65,1.42) * clamp(percent,80,120)/100;
  }
  function sizeFor(a,rule,env) {
    return a.kind === "shells" && a.variant === 0 && env.walkerSize ?
      env.walkerSize * .178 : rule.size * a.proportion;
  }
  function updateTraces(a, env, time, dt, terrainChanged, moving, landed) {
    const rule = traceRules[a.kind];
    const traces = (a.traces ??= []);
    for (let i = traces.length - 1; i >= 0; i--) {
      const mark = traces[i];
      if (a.kind === "crabs")
        mark.strength *= Math.exp(-env.swashAt(mark.x, mark.y) * dt * 6);
      if (
        time - mark.born > rule.life ||
        mark.strength < 0.035 ||
        (terrainChanged && !permitted(env, rule, mark.x, mark.y, true))
      )
        traces.splice(i, 1);
    }
    if (a.opacity < 0.34 || !(moving || landed)) return;
    const previous = (a.lastStep ??= { x: a.x, y: a.y });
    const dx = a.x - previous.x,
      dy = a.y - previous.y;
    if (rule.step ? Math.hypot(dx, dy) < rule.step : !landed) return;
    const angle = rule.step ? Math.atan2(dy, dx) : a.angle;
    a.lastStep = { x: a.x, y: a.y };
    const boat = a.kind === "sailboats",
      rabbit = a.kind === "rabbits";
    const back = rabbit ? 0.09 : boat ? 0.26 : 0.19;
    const x = a.x - Math.cos(angle) * a.size * back;
    const y =
      a.y -
      Math.sin(angle) * a.size * back +
      a.size * (rabbit ? 0.27 : boat ? 0.22 : 0);
    if (permitted(env, rule, x, y)) {
      traces.push({ x, y, angle, born: time, strength: a.opacity });
    }
  }
  function seekHeading(a, scene, env, rule) {
    let flowerHeading = null;
    if (a.kind === "butterflies") {
      let nearest = 145;
      for (const flower of scene.lists.flowers) {
        if (flower.opacity < 0.4) continue;
        const dx = flower.x - a.x,
          dy = flower.y - a.y;
        const distance = Math.hypot(dx, dy);
        if (distance >= nearest) continue;
        nearest = distance;
        const tangent =
          Math.PI / 2 + clamp((28 - distance) * 0.034, -1.28, 0.65);
        flowerHeading = Math.atan2(dy, dx) + tangent * (a.id % 2 ? -1 : 1);
      }
      a.desiredPace = clamp(nearest / 70, 0.38, 1);
    }
    const crab = a.kind === "crabs";
    const shore = crab
      ? -19 - 6 * env.tide + 10 * Math.sin(a.phase + scene.time * 0.28)
      : 0;
    let heading = a.angle,
      best = -Infinity;
    for (const offset of steeringOffsets) {
      const angle = a.angle + offset;
      const x = a.x + Math.cos(angle) * rule.clear * 2;
      const y = a.y + Math.sin(angle) * rule.clear * 2;
      let score = -Math.abs(offset);
      if (permitted(env, rule, x, y)) {
        score += 10;
        if (a.fleeUntil > scene.time)
          score += 4 * Math.cos(angle - a.escapeAngle);
        else if (flowerHeading !== null)
          score += 1.8 * Math.cos(angle - flowerHeading);
        if (crab)
          score -= Math.min(3, Math.abs(shore - env.field(x, y)) * 0.038);
      }
      if (score > best) {
        best = score;
        heading = angle;
      }
    }
    return heading;
  }
  function reactToCloud(a, scene, arrivals) {
    if ((a.fleeUntil ?? 0) > scene.time + 0.7) return;
    let best = 175;
    for (const {rect} of arrivals) {
      const dx = a.x - rect.cx, dy = a.y - rect.cy;
      const distance = Math.hypot(dx, dy);
      if (distance >= best) continue;
      best = distance;
      a.escapeAngle = Math.atan2(dy, dx) + (a.id % 2 ? 0.24 : -0.24);
      a.fleeUntil = scene.time + 1.45;
    }
  }
  const smooth = v => {
    const t = clamp(v, 0, 1);
    return t * t * (3 - 2 * t);
  };
  // Plan once, in world coordinates. The butterfly is the same actor
  // throughout the approach, the pause and the lift-off.
  function planVisit(scene, env) {
    if (scene.visit) return scene.visit.butterfly;
    if (env.params.lighting === 2) return;
    const { butterflies, flowers } = scene.lists;
    const r = scene.chance, paths = [], rule = scene.rules.butterflies;
    for (const b of butterflies) {
      if (b.opacity < .68 || b.fleeUntil > scene.time) continue;
      for (const f of flowers) {
        if (f.opacity < .75) continue;
        const dx = f.x - b.x, dy = f.y - f.size * .15 - b.y;
        const dist = Math.hypot(dx,dy);
        if (dist < 9 || dist > 285 * scene.unit) continue;
        const bend = Math.min(24 * scene.unit, dist * .33) * (r() < .5 ? -1 : 1);
        const path = { butterfly:b, flower:f, x:b.x, y:b.y, dx, dy, dist,
          bendX:-dy * bend / dist, bendY:dx * bend / dist };
        let clear = true;
        for (let n = 1; n <= 10; n++) {
          const [x,y] = visitPoint(path,n / 10);
          if (!permitted(env,rule,x,y)) { clear = false; break; }
        }
        if (clear) paths.push(path);
      }
    }
    if (!paths.length) return;
    paths.sort((a,b) => a.dist-b.dist);
    const v = paths[Math.floor(r() * Math.min(4, paths.length))];
    scene.visit = v;
    v.start = scene.time;
    v.flight = .62 + v.dist / (53 * scene.unit);
    v.stay = 1.2 + r() * 1.48;
    v.turn = r() < .5 ? 1 : -1;
    v.butterfly.expression = "approach";
    scene.nextVisit = scene.time + v.flight + v.stay + 9 + 14 * r();
    return v.butterfly;
  }
  function visitPoint(v,t) {
    const curve = Math.sin(t * Math.PI);
    return [v.x + v.dx * t + v.bendX * curve, v.y + v.dy * t + v.bendY * curve];
  }
  function followFlower(scene,env,dt) {
    const v = scene.visit;
    if (!v) return;
    const { butterfly:b, flower:f } = v;
    const age = scene.time - v.start, rest = age - v.flight;
    const t = smooth(age / v.flight), settle = smooth((rest+.36)/.36);
    const [px,py] = visitPoint(v,t);
    const wind = env.windPhase(f.x,f.y) + Math.sin(f.phase)*.22;
    const x = px + settle * (.038*f.size*Math.sin(wind) + f.x - v.x - v.dx);
    const y = py + settle * (f.y - .15*f.size - v.y - v.dy);
    if (rest >= v.stay || b.fleeUntil > scene.time || env.params.lighting === 2 ||
        !scene.lists.butterflies.includes(b) || !scene.lists.flowers.includes(f) ||
        f.opacity < .5 || !permitted(env, scene.rules.butterflies,x,y)) {
      b.expression = "flutter";
      b.nextSteer = 0;
      b.perch = 0;
      b.hover = 1;
      scene.visit = null;
      return;
    }
    const turn = Math.atan2(v.dy + v.bendY * Math.PI * Math.cos(Math.PI*t),
      v.dx + v.bendX * Math.PI * Math.cos(Math.PI*t)) + v.turn*.59*settle;
    b.angle += clamp(Math.atan2(Math.sin(turn-b.angle),Math.cos(turn-b.angle)), -dt*3.8, dt*3.8);
    b.bank = (b.bank || 0) * Math.exp(-dt*7);
    b.x=x; b.y=y;
    b.perch = settle;
    b.expression = rest < 0 ? "approach" : "nectar";
    // The two wings close slowly, then open just before the push-off.
    const fold = settle * smooth((v.stay-rest)/.32);
    const goal = 1.75 + .81*Math.sin(rest*4.6);
    const diff = goal - (b.wings ?? b.phase);
    b.wings = (b.wings ?? b.phase) + dt*(15*(1-fold) +
      fold*8*Math.atan2(Math.sin(diff),Math.cos(diff)));
  }
  function planChorus(scene,env) {
    if (env.params.lighting !== 2) return;
    const flies = scene.lists.fireflies.filter(a => a.opacity > .5);
    if (flies.length < 2) return;
    if (scene.chorus) return scene.chorus.lead;
    const r = scene.chance;
    const lead = flies[Math.floor(r()*flies.length)];
    const distance = a => Math.hypot(a.x-lead.x,a.y-lead.y);
    const limit = Math.max(1,...flies.map(distance));
    // Light travels across the grass and the far side answers once.
    for (const a of flies) a.delay = distance(a)/limit * 1.56;
    scene.chorus = { lead, start:scene.time };
    scene.nextChorus = scene.time + 10 + 13*r();
    return lead;
  }
  function meadowMoments(scene,env,dt) {
    followFlower(scene,env,dt);
    if (scene.chorus && (env.params.lighting !== 2 || scene.lists.fireflies.length < 2 ||
        !scene.lists.fireflies.includes(scene.chorus.lead) || scene.time-scene.chorus.start > 4.84))
      scene.chorus = null;
    if (dt && env.params.lighting === 2 && scene.time >= scene.nextChorus) {
      if (!planChorus(scene,env)) scene.nextChorus = scene.time+2;
    } else if (dt && env.params.lighting !== 2 && scene.time >= scene.nextVisit) {
      if (!planVisit(scene,env)) scene.nextVisit = scene.time+2.5;
    }
    if (env.moment) env.moment([
      ["nectar","butterflies",()=>planVisit(scene,env)],
      ["chorus","fireflies",()=>planChorus(scene,env)],
      ["blink","showCat",()=>env.wakeCat?.()],
      ["listen","rabbits",()=> {
        const rabbit = scene.lists.rabbits.find(a=>a.opacity>.6);
        if (rabbit) rabbit.listenTurn = -rabbit.turn || 1;
        return rabbit;
      }],
    ]);
    for (const a of scene.lists.fireflies) {
      const local = timePulse(scene.time, a.phase);
      const t = scene.chorus ? scene.time-scene.chorus.start : -10;
      const pulse = d => Math.exp(-d*d*7);
      const echo = t < 0 || a.delay == null ? 0 : pulse(t-.56-a.delay) + .86*pulse(t-4.15+a.delay);
      a.flash = Math.min(1,Math.max(local,echo));
      a.expression = echo > .4 ? "answering" : "drifting";
    }
  }
  function timePulse(time,phase) {
    return (.5 + .5 * Math.sin(time*1.8 + phase)) ** 3;
  }

  function advance(scene, env) {
    const dt = !env.paused && scene.previous != null
      ? clamp((env.now - scene.previous) / 1000, 0, 0.1)
      : 0;
    scene.previous = env.now;
    scene.time += dt;
    if (
      scene.seed !== env.seed ||
      scene.width !== env.width ||
      scene.height !== env.height
    ) {
      scene.lists = {};
      scene.seed = env.seed;
      scene.width = env.width;
      scene.height = env.height;
      scene.retry = 0;
      scene.chance = random(env.seed ^ 0x5721e2f);
      scene.visit = scene.chorus = null;
      scene.nextVisit = scene.time + 1.3 + 2.6*scene.chance();
      scene.nextChorus = scene.time + 1.8 + 3*scene.chance();
    }
    const cloudMoved = scene.geometry && scene.geometry !== env.fieldToken &&
      !env.paused && env.arrivals?.length;
    const unit = detailUnit(env.width,env.height+(env.bottom||0),env.params.detailScale);
    const resized = unit !== scene.unit;
    if (resized) {
      scene.unit = unit;
      scene.rules = {};
      for (const [key] of definitions[env.theme]) {
        const r=rules[key];
        scene.rules[key]={...r,size:r.size*unit,clear:r.clear*unit};
      }
    }
    const terrainChanged =
      resized || scene.geometry !== env.fieldToken || scene.tallAvoid !== env.tallAvoid ||
      scene.icons !== env.icons;
    scene.geometry = env.fieldToken;
    scene.icons = env.icons;
    scene.tallAvoid = env.tallAvoid;
    const retry = terrainChanged || scene.time > scene.retry;
    if (retry) scene.retry = scene.time + 0.6;
    const occupied = [];
    for (const [kind, label, max, defaultValue] of definitions[env.theme]) {
      const want = clamp(Math.round(env.params[kind] ?? defaultValue), 0, max),
        rule = scene.rules[kind];
      const list = (scene.lists[kind] || []).filter((a) => a.id < want);
      if (list.length < want && (retry || scene.counts?.[kind] !== want)) {
        const ids = new Set(list.map((a) => a.id));
        for (let i = 0; i < want; i++) {
          if (ids.has(i)) continue;
          const created = choose(env, kind, i, [...occupied, ...list], rule);
          if (created) list.push(created);
        }
      }
      scene.lists[kind] = list;
      for (let i = 0; i < list.length; i++) {
        let a = list[i];
        const goodTarget = permitted(env, rule, a.x, a.y, true);
        if (!goodTarget && retry) {
          const next = choose(env, kind, a.id, [
            ...occupied,
            ...list.filter((q) => q !== a),
          ], rule);
          if (next) {
            a = next;
            list[i] = next;
          }
        }
        a.clear=rule.clear;
        const targetSize=sizeFor(a,rule,env);
        const previousSize=a.size ?? targetSize;
        a.size=env.paused || Math.abs(targetSize-previousSize)<.005 ? targetSize :
          previousSize+(targetSize-previousSize)*(1-Math.exp(-dt*14));
        const good = permitted(env, rule, a.x, a.y);
        a.opacity += (Number(good) - a.opacity) *
          (env.paused ? 1 : 1 - Math.exp(-dt * 6));
        const previousLift = a.rabbit?.lift ?? 0;
        animateWildlife(a,scene,env,cloudMoved);
        if (kind==="windmills") {
          const gust=.5+.5*Math.sin(env.windPhase(a.x,a.y));
          a.rotation=(a.rotation??a.phase)+dt*(.31+.34*gust);
        }
        const landed = previousLift > 0 && !a.rabbit?.lift;
        let moving = false;
        if (kind === "butterflies" && cloudMoved && a.opacity > 0.4)
          reactToCloud(a, scene, env.arrivals);
        if (rule.speed && good && scene.visit?.butterfly !== a) {
          // Look ahead at a lower cadence, but validate every actual step.
          if (terrainChanged || scene.time >= (a.nextSteer ?? 0)) {
            a.heading = seekHeading(a, scene, env, rule);
            a.nextSteer = scene.time + 0.12 + (a.id % 4) * 0.017;
          }
          let pace = a.rabbit?.pace ?? 1;
          if (kind === "butterflies") {
            const remaining = clamp(((a.fleeUntil ?? 0) - scene.time) / 1.45, 0, 1);
            a.startle = Math.sin(Math.PI * remaining);
            const previousPace = a.hover ?? 1;
            a.hover =
              previousPace +
              (a.desiredPace - previousPace) * (1 - Math.exp(-dt * 4));
            pace = a.hover + 2.6 * a.startle;
            const flutter =
              (0.5 + 0.5 * Math.sin(scene.time * 2.35 + a.phase)) ** 2;
            a.wings =
              (a.wings ?? a.phase) +
              dt * (5.2 + 14.3 * flutter) * (0.8 + pace * 0.2);
          }
          if (kind === "turtles")
            pace = (1-.55*a.surface)*(1 + .36*Math.sin((a.stroke ?? a.phase)-.6));
          if (kind === "crabs" && a.pose != null) pace = .16;
          const turn = Math.atan2(
            Math.sin(a.heading - a.angle),
            Math.cos(a.heading - a.angle),
          );
          if (kind === "butterflies") {
            const bank = a.bank ?? 0;
            a.bank =
              bank +
              (clamp(turn, -0.65, 0.65) - bank) * (1 - Math.exp(-dt * 5));
          }
          const turnRate = 1.9 + (a.startle ?? 0) * 3.2;
          a.angle +=
            clamp(turn, -dt * turnRate, dt * turnRate) +
            Math.sin(scene.time * 0.4 + a.phase) * dt * 0.08;
          const speed = rule.speed * dt * pace,
            nx = a.x + Math.cos(a.angle) * speed,
            ny = a.y + Math.sin(a.angle) * speed;
          if (
            speed > 0.0001 &&
            permitted(env, rule, nx, ny) &&
            occupied.every(
              (q) => {
                const stop=(q.clear+rule.clear)*.72;
                const distance=Math.hypot(q.x-nx,q.y-ny);
                return distance>stop || distance>Math.hypot(q.x-a.x,q.y-a.y);
              },
            )
          ) {
            a.x = nx;
            a.y = ny;
            moving = true;
          } else if (speed > 0.0001) a.nextSteer = scene.time;
        }
        if (kind === "crabs" || kind === "turtles") {
          const rate = kind === "crabs" ? 8 : 3.2;
          const drive = a.drive ?? 0;
          a.drive = drive + (Number(moving) - drive) * (1 - Math.exp(-dt * 5));
          a.stroke =
            (a.stroke ?? a.phase) + dt * rate * (0.12 + 0.88 * a.drive);
        }
        if (traceRules[kind]) {
          updateTraces(
            a,
            env,
            scene.time,
            dt,
            terrainChanged,
            good && moving,
            good && landed,
          );
        }
        if (
          (kind === "rabbits" || kind === "turtles") &&
          moving &&
          Math.abs(Math.cos(a.angle)) > 0.28
        ) {
          a.turn = Math.sign(Math.cos(a.angle));
        }
        if (kind === "sailboats") {
          const heading = Math.cos(a.angle);
          if (Math.abs(heading) > 0.15)
            a.turn += (Math.sign(heading) - a.turn) * (1 - Math.exp(-dt * 5));
        }
        occupied.push(a);
      }
    }
    if (env.theme === "meadow") meadowMoments(scene,env,dt);
    else if (env.moment) beachMoments(scene,env);
    scene.counts = Object.fromEntries(
      definitions[env.theme].map(([key, label, max, value]) => [
        key,
        clamp(Math.round(env.params[key] ?? value), 0, max),
      ]),
    );
    env.onWaterLayout?.(scene.lists.sailboats,scene.lists.turtles);
    scene.env = env;
  }
  function drawBatch(gl, scene, env, hidden) {
    let instances = scene.instances,
      length = 0;
    const add = (
      kind,
      actor,
      {
        x = actor.x,
        y = actor.y,
        angle = 0,
        size = actor.size,
        alpha = actor.opacity,
        phase = 0,
        aspect = 1,
        width = 1,
        mirror = false,
        emissive = false,
        wet = 0,
        immersion = 0,
      } = {},
    ) => {
      const { first, frames, variants, side } = scene.atlas.entries[kind];
      // Hold full-body drawings on a single tile to avoid double limbs.
      const painted = !!SceneCast.counts[kind];
      const progress = ((((phase / TAU) % 1) + 1) % 1) * frames;
      const position = painted ? Math.round(progress) % frames : progress;
      const frame = Math.floor(position);
      const variant = first + ((actor.variant ?? 0) % variants) * frames * side;
      const tile = variant + frame * side;
      // Pack the adjacent tile and fractional pose into the unused instance slot.
      const follow =
        frames > 1
          ? variant +
            ((frame + 1) % frames) +
            Math.min(0.9999, position - frame)
          : 0;
      if (length === instances.length) {
        const grown = new Float32Array(instances.length * 2);
        grown.set(instances);
        instances = scene.instances = grown;
      }
      instances[length++] = x;
      instances[length++] = y;
      instances[length++] = size * width * (mirror ? -1 : 1);
      instances[length++] = size * aspect;
      instances[length++] = tile % scene.atlas.columns;
      instances[length++] = side > 1 ? -side : Math.floor(tile / scene.atlas.columns);
      instances[length++] = alpha;
      instances[length++] = angle;
      instances[length++] = emissive ? 0 : 1;
      instances[length++] = wet;
      instances[length++] = immersion;
      instances[length++] = follow;
    };
    // Sort by the projected ground contact. Small props under a canopy
    // must remain below its fabric even when their centres coincide.
    const depth = (a) =>
      a.y + (a.kind === "butterflies" ? env.height : 0) +
      a.size * (a.kind === "windmills" || a.kind === "umbrellas" ? 0.34 : 0.21);
    const actors = Object.values(scene.lists)
      .flat()
      .filter((a) => a.opacity >= 0.005 && a !== hidden)
      .sort((a, b) => depth(a) - depth(b));
    const { dusk: light, night } = env.lighting;
    const time = scene.time;
    // Previous footprints and surface ripples stay at the point of contact.
    for (const a of actors) {
      if (!a.traces?.length) continue;
      const rule = traceRules[a.kind];
      for (const mark of a.traces) {
        const age = (time - mark.born) / rule.life;
        const fade = mark.strength * (1 - age) ** 1.35;
        switch (rule.ink) {
          case "wake": {
            const boat = a.kind === "sailboats";
            add(rule.ink, a, {
              ...mark,
              size: a.size * (boat ? 0.49 : 0.43),
              width: 0.27 + 0.18 * age,
              aspect: 0.27 + age * 0.92,
              alpha: fade * (boat ? 0.84 : 0.64),
            });
            break;
          }
          case "sandPrints":
            add(rule.ink, a, {
              ...mark,
              size: a.size * 0.52,
              alpha: fade * 0.88,
            });
            break;
          case "bentGrass":
            add(rule.ink, a, {
              ...mark,
              size: a.size * (0.46 + 0.24 * age),
              alpha: fade * 0.88,
            });
            break;
        }
      }
    }
    // Paint contact, reflections and wakes below every solid object.
    for (const a of actors) {
      const { kind, size, opacity } = a;
      if (kind === "fireflies") {
        if (night > 0.005) {
          const pulse = a.flash;
          add("lightSpill", a, {
            y: a.y + 3,
            size: size * (1.9 + 0.5 * pulse),
            aspect: 0.55,
            alpha: opacity * night * pulse * 0.32,
            emissive: true,
          });
        }
        continue;
      }
      if (kind === "sailboats" || kind === "turtles") {
        const boat = kind === "sailboats";
        const surfaceY =
          a.y +
          (boat ? size * 0.22 + 0.65 * Math.cos(time * 1.4 + a.phase) : 0);
        if (boat) {
          add("reflection", a, {
            x: a.x + Math.sin(time * 1.4 + a.phase) * 2.4,
            y: surfaceY + size * 0.11,
            size: size * 0.9,
            width: 0.42 + 0.58 * Math.abs(a.turn),
            aspect: 0.84,
            alpha: opacity * (0.35 + light * 0.17 + night * 0.14),
          });
          if (night > 0.005)
            add("lightSpill", a, {
              x: a.x + Math.sin(time * 1.4 + a.phase) * 2,
              y: surfaceY + size * 0.15,
              size: size * 0.58,
              aspect: 0.66,
              alpha: opacity * night * 0.52,
              emissive: true,
            });
        } else if (a.drive > 0.05) {
          const paddling = a.stroke ?? a.phase;
          const ripple = (((paddling / Math.PI) % 1) + 1) % 1;
          const depth = (1-a.surface)*clamp((env.field(a.x, a.y) - 70) / 265, 0.13, 0.88);
          if(a.surface>.01) {
            add("surfaceRing",a,{
              x:a.x+a.turn*size*.26, y:a.y+size*.08,
              size:size*(.47+.22*Math.cos(time*2.9+a.phase)),aspect:.48,
              alpha:opacity*a.surface*.81,emissive:true,
            });
          }
          add("surfaceRing", a, {
            angle: a.angle,
            size: size * (0.66 + 0.3 * ripple),
            aspect: 0.78,
            alpha:
              opacity *
              a.drive *
              (1 - depth) *
              Math.sin(Math.PI * ripple) *
              0.67,
          });
        }
        continue;
      }
      const airborne = kind === "butterflies";
      const hop = a.rabbit?.lift ?? 0;
      const tall = kind === "windmills" || kind === "umbrellas";
      const footY = a.rabbit
        ? 40 / 128
        : kind === "windmills"
          ? 0.31
          : tall
            ? 0.25
            : 0.19;
      add("contact", a, {
        x:
          a.x +
          size *
            (tall ? 0.18 + 0.08 * light : airborne ? 0.24 : 0.05 + hop * 0.04),
        y: a.y + size * (footY + (tall ? light * 0.06 : 0)),
        size:
          size *
          (tall ? 0.83 + light * 0.08 : airborne ? 0.57 : 0.74 - hop * 0.12),
        aspect: tall ? 0.4 : 0.3,
        angle: tall ? 0.56 : 0.12,
        alpha:
          opacity *
          (airborne ? 0.26 + (1 - (a.hover ?? 1)) * 0.24 : 0.92 - hop * 0.36),
      });
    }
    for (const a of actors) {
      const { kind, opacity, size } = a;
      let angle = 0,
        phase = 0,
        alpha = opacity,
        y = a.y,
        mirror = false,
        width = 1,
        aspect = 1,
        wet = 0,
        immersion = 0;
      switch (kind) {
        case "flowers":
          phase = env.windPhase(a.x, a.y) + Math.sin(a.phase) * 0.22;
          break;
        case "butterflies":
          phase = a.wings ?? a.phase;
          angle = a.angle + Math.PI / 2;
          width = 1 - Math.abs(a.bank ?? 0) * 0.23;
          y += (1 - (a.perch || 0)) * (Math.sin(time * 2.2 + a.phase) * 1.8 +
            (1 - (a.hover ?? 1)) * 5 - (a.startle ?? 0) * 9);
          break;
        case "fireflies":
          phase = Math.acos(1 - 2 * Math.cbrt(a.flash));
          alpha *= .23 + light * .15 + .7 * a.flash;
          break;
        case "rabbits":
          phase = a.rabbit.pose * TAU / animatedFrames.rabbits;
          aspect = a.rabbit.stretch;
          width = 1 + (1 - aspect) * 0.35;
          y += size * ((40 / 128) * (1 - aspect) - a.rabbit.lift * 0.165);
          mirror = a.turn < 0;
          break;
        case "shells":
        case "starfish":
          angle = a.phase - Math.PI;
          wet = clamp((env.field(a.x, a.y) + 58) / 51, 0, 1);
          break;
        case "crabs":
          phase = (a.pose ?? Math.round((a.stroke ?? a.phase) * 10 / TAU) % 10) * TAU / animatedFrames.crabs;
          angle = .085*Math.sin(a.angle) + .026*Math.sin(time*4+a.phase);
          wet = clamp((env.field(a.x, a.y) + 41) / 45 + a.wet*.25, 0, .65);
          break;
        case "turtles":
          mirror=a.turn<0;
          angle = Math.sin(a.angle)*.44*a.turn;
          phase = (a.pose ?? Math.round((a.stroke ?? a.phase) * 8 / TAU) % 8) * TAU / animatedFrames.turtles;
          immersion = (1-a.surface)*clamp((env.field(a.x,a.y)-70)/265,.13,.88);
          y-=a.surface*size*.036;
          alpha *= .97 - immersion*.22;
          break;
        case "sailboats":
          phase = time * 2.4 + a.phase;
          angle = Math.sin(time * 1.1 + a.phase) * 0.058;
          y += Math.cos(time * 1.4 + a.phase) * 1.45;
          mirror = a.turn < 0;
          width = 0.18 + 0.82 * Math.abs(a.turn);
          break;
      }
      add(kind, a, {
        angle,
        phase,
        alpha,
        y,
        mirror,
        width,
        aspect,
        wet,
        immersion,
        emissive: kind === "fireflies",
      });
      if (kind === "turtles") drawBubbles(a,time,add);
      if (night > 0.005 && (kind === "windmills" || kind === "sailboats")) {
        const mill = kind === "windmills";
        const flicker =
          Math.sin(2.7 * time + a.phase) * 0.045 +
          Math.sin(5.1 * time + a.phase) * 0.025;
        add("lantern", a, {
          x: a.x + size * (mill ? 0.018 : a.turn * 0.054),
          y: y + size * (mill ? -0.026 : 0.124),
          size: size * (mill ? 0.75 : 0.65),
          alpha: opacity * night * (0.95 + flicker),
          emissive: true,
        });
      }
      if (kind === "windmills") {
        add("blades", a, {
          y: a.y - size * 0.085,
          angle: a.rotation,
        });
      }
    }
    // The water layer is below the canopy. Keep every ripple fixed where
    // the blade touched the sea, even while the boat glides away.
    for (const a of env.kayaks ?? []) {
      const {size,opacity,turn} = a;
      const surface = a.y + size * .23;
      add("contact",a,{y:surface+size*.07,x:a.x+size*.06,aspect:.29,width:1.15,alpha:opacity*.78});
      for(const mark of a.rings ?? []) {
        const t = mark.age / 1.68;
        add("surfaceRing",a,{x:mark.x,y:mark.y,size:size*(.14+.48*t),aspect:.41,
          alpha:opacity*(1-t)**1.2,emissive:true});
      }
      add("wake",a,{x:a.x-turn*size*.36,y:surface-size*.05,angle:turn<0?Math.PI:0,
        size:size*.57,aspect:.49,alpha:opacity*.67});
      add("kayaks",a,{y:a.y+a.bob,angle:a.tilt,phase:a.pose*TAU/animatedFrames.kayaks,mirror:turn<0});
      add("surfaceRing",a,{y:surface,width:.82,aspect:.095,alpha:opacity*.67,emissive:true});
    }
    for (const b of env.birds ?? []) {
      const low=b.descent || 0;
      add("contact",b,{x:b.x+b.size*(.47-.28*low),y:b.y+b.size*(.81-.48*low),
        size:b.size*(.94-.12*low),aspect:.42,angle:b.tilt,alpha:b.opacity*(.46+.18*low)});
    }
    submit(gl,scene,env,instances,length);
    if (env.afterLayout) {
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
      env.afterLayout();
    }
    if (env.birds?.length) {
      length=0;
      for (const b of env.birds) {
        add("birds",b,{y:b.y+b.bob,angle:b.tilt,phase:b.ph,mirror:b.turn<0});
      }
      submit(gl,scene,env,instances,length);
    }
  }
  function submit(gl,scene,env,instances,length) {
    const {dusk:light,night}=env.lighting;
    const time=scene.time;
    if (!length) return;
    gl.useProgram(scene.program);
    gl.bindVertexArray(scene.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, scene.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, instances, gl.DYNAMIC_DRAW, 0, length);
    gl.uniform2f(
      scene.uniforms.resolution,
      env.width,
      env.height + (env.bottom || 0),
    );
    gl.uniform2f(
      scene.uniforms.atlasGrid,
      scene.atlas.columns,
      scene.atlas.rows,
    );
    gl.activeTexture(gl.TEXTURE9);
    gl.bindTexture(gl.TEXTURE_2D, scene.texture);
    gl.uniform1i(scene.uniforms.atlas, 9);
    gl.uniform1f(scene.uniforms.time, time);
    gl.uniform3f(scene.uniforms.camera,
      env.camera?.x ?? 0, env.camera?.y ?? 0, env.camera?.zoom ?? 1);
    gl.uniform2f(
      scene.uniforms.lighting,
      env.theme === "beach" ? light : 0,
      night,
    );
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(
      gl.ONE,
      gl.ONE_MINUS_SRC_ALPHA,
      gl.ONE,
      gl.ONE_MINUS_SRC_ALPHA,
    );
    gl.disable(gl.SCISSOR_TEST);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, length / INSTANCE_FLOATS);
  }
  function render(gl, env, layer = false) {
    // The full-screen wallpaper passes configure their own programs and textures.
    const previous = env.ownedPass ? null : snapshot(gl);
    try {
      let scene = states.get(gl);
      if (!scene) {
        SceneArt.load(env.theme);
        scene = create(gl, env.theme);
        states.set(gl, scene);
      } else if (!scene.atlas.artReady && SceneArt.ready(env.theme)) {
        scene.atlas = makeAtlas(env.theme);
        uploadAtlas(gl, scene.texture, scene.atlas);
      }
      lastState = scene;
      advance(scene, env);
      // A visitor may pick up one prop. Keep its place in the layout
      // so the same prop reappears even when the interaction is cancelled.
      const hidden = env.onLayout?.(scene.lists);
      if (layer) {
        if (!scene.layer) scene.layer = gl.createTexture();
        if (!scene.fbo) scene.fbo = gl.createFramebuffer();
        const w = gl.canvas.width,
          h = gl.canvas.height;
        gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo);
        if (scene.layerWidth !== w || scene.layerHeight !== h) {
          gl.activeTexture(gl.TEXTURE9);
          gl.bindTexture(gl.TEXTURE_2D, scene.layer);
          gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA,
            w,
            h,
            0,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            null,
          );
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          scene.layerWidth = w;
          scene.layerHeight = h;
          gl.framebufferTexture2D(
            gl.FRAMEBUFFER,
            gl.COLOR_ATTACHMENT0,
            gl.TEXTURE_2D,
            scene.layer,
            0,
          );
        }
        gl.viewport(0, 0, w, h);
        gl.disable(gl.SCISSOR_TEST);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      if (scene.atlas.artReady) drawBatch(gl, scene, env, hidden);
      else env.afterLayout?.();
      return layer ? scene.layer : null;
    } finally {
      if (previous) restore(gl, previous);
      else {
        if (layer) gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindVertexArray(null);
        gl.disable(gl.BLEND);
      }
    }
  }
  function inspect() {
    if (!lastState) return null;
    const s = lastState;
    return {
      requested: { ...s.counts },
      moment: s.visit ? s.visit.butterfly.expression : s.chorus ? "chorus" : null,
      visible: Object.fromEntries(
        Object.entries(s.lists).map(([key, list]) => [
          key,
          list.filter((a) => a.opacity > 0.05).length,
        ]),
      ),
      actors: Object.values(s.lists)
        .flat()
        .map((a) => ({
          kind: a.kind,
          id: a.id,
          x: a.x,
          y: a.y,
          opacity: a.opacity,
          variant: a.variant,
          pose: a.pose ?? a.stroke,
          expression: a.expression,
          size: a.size,
          startle: a.startle,
          flash: a.flash,
          bubbles: a.bubbles?.filter(drop=>s.time-drop.start<1.12).length,
          answering: a.replyAt != null,
          lift: a.rabbit?.lift,
          valid: permitted(s.env, s.rules[a.kind], a.x, a.y),
        })),
      traces: Object.values(s.lists).flatMap((list) =>
        list.flatMap((a) =>
          (a.traces ?? []).map((mark) => ({ ...mark, kind: a.kind, id: a.id })),
        ),
      ),
      time: s.time,
    };
  }
  return { defaults, sliders, normalize, render, inspect, thumbnail, lighting, detailUnit };
})();
