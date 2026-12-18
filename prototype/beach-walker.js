"use strict";

window.BeachWalker = (() => {
  const TILE = 224;
  const COLUMNS = 4, ROWS = 7;
  const WALK = [0, 1, 2, 4, 5, 6, 3, 1, 2, 4, 5, 6];
  const IDLE = 8, SHADOW = 24, PRINT = 25;
  const GROUND = 0.91;
  const STRIDE = 0.60;
  const PRINT_LIFE = 7, MAX_PRINTS = 15;
  const MAX_INSTANCES = MAX_PRINTS + 3;
  const states = new WeakMap();
  const artwork = new Image();
  artwork.src = "assets/beach-comber-action.webp?v=0.3.10";
  const ready = artwork.decode().catch(() => {
    console.warn("Unable to load the beachcomber artwork");
  });
  let last = { enabled: false, visible: false, valid: false };

  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const lerp = (a, b, t) => a + (b - a) * t;
  const mod = (n, m) => ((n % m) + m) % m;

  // [pose, end time]. In pose 14 the painted hand touches the shell.
  // The shell returns to its original spot before the visitor walks on.
  const collect = [
    [8, 0.29], [12, 0.51], [13, 0.70], [14, 1.03], [15, 1.24],
    [7, 1.72], [20, 2.01], [21, 2.24], [22, 2.58], [23, 3.84],
    [22, 4.15], [21, 4.37], [20, 4.59], [7, 4.86], [15, 5.06],
    [14, 5.38], [13, 5.57], [12, 5.76], [8, 6.11],
  ];
  const lookout = [[8, 0.36], [11, 1.04], [10, 2.68], [11, 3.18], [8, 3.52]];
  const breeze = [
    [8, 0.18], [16, 0.37], [17, 0.68], [18, 1.47],
    [19, 2.04], [16, 2.27], [8, 2.56],
  ];
  function oval(ctx, x, y, rx, ry, color, turn = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    ctx.fill();
  }

  function makeAtlas() {
    const canvas = document.createElement("canvas");
    canvas.width = COLUMNS * TILE;
    canvas.height = ROWS * TILE;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(artwork, 0, 0);
    ctx.translate(TILE * 0.5, TILE * 6.5);
    ctx.scale(1, 0.46);
    const shade = ctx.createRadialGradient(0, 0, 2, 0, 0, 105);
    shade.addColorStop(0, "#523e33a1");
    shade.addColorStop(0.49, "#77543947");
    shade.addColorStop(1, "#85613c00");
    oval(ctx, 0, 0, 105, 105, shade);
    ctx.resetTransform();
    ctx.translate(TILE, TILE * 6);
    ctx.scale(TILE / 128, TILE / 128);
    oval(ctx, 62, 68, 44, 26, "#ffedc283", 0.06);
    oval(ctx, 51, 61, 30, 17, "#9e795d91", -0.17);
    oval(ctx, 80, 57, 19, 21, "#90765b9c", 0.03);
    return canvas;
  }
  function makeRenderer(gl) {
    const program = gl.createProgram();
    const sources = [
      [
        gl.VERTEX_SHADER,
        `#version 300 es
        precision highp float;
        uniform vec2 resolution;
        uniform vec3 camera;
        uniform vec4 poses[${MAX_INSTANCES}];
        uniform vec4 tiles[${MAX_INSTANCES}];
        out vec2 uv;
        flat out float opacity;
        void main(){
          vec4 pose=poses[gl_InstanceID],tile=tiles[gl_InstanceID];
          vec2 corner=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));
          vec2 offset=(corner-.5)*pose.zw;
          float c=cos(tile.y),s=sin(tile.y);
          vec2 position=pose.xy+mat2(c,s,-s,c)*offset;
          gl_Position=vec4((position-camera.xy)*camera.z/resolution*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
          uv=(vec2(mod(tile.x,${COLUMNS}.),floor(tile.x/${COLUMNS}.))+corner)/vec2(${COLUMNS}.,${ROWS}.);
          opacity=tile.z;
        }`,
      ],
      [
        gl.FRAGMENT_SHADER,
        `#version 300 es
        precision mediump float;
        uniform sampler2D atlas;
        uniform vec2 light;
        in vec2 uv;
        flat in float opacity;
        out vec4 color;
        void main(){
          vec4 paint=texture(atlas,uv);
          vec3 dusk=paint.rgb*vec3(1.015,.92,.87)+vec3(.048,.013,.040)*paint.a;
          vec3 night=paint.rgb*vec3(.43,.59,.74)+vec3(.025,.043,.079)*paint.a;
          paint.rgb+=(dusk-paint.rgb)*light.x+(night-paint.rgb)*light.y;
          color=paint*opacity;
        }`,
      ],
    ];
    const shaders = sources.map(([type, source]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      return shader;
    });
    gl.linkProgram(program);
    for (const shader of shaders) gl.deleteShader(shader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program));

    const canvas = makeAtlas();
    const texture = gl.createTexture();
    const premultiplied = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
    gl.activeTexture(gl.TEXTURE10);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiplied);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);

    gl.activeTexture(gl.TEXTURE0);
    return {
      program,
      texture,
      poses: new Float32Array(MAX_INSTANCES * 4),
      tiles: new Float32Array(MAX_INSTANCES * 4),
      poseUniform: gl.getUniformLocation(program, "poses[0]"),
      tileUniform: gl.getUniformLocation(program, "tiles[0]"),
      resolution: gl.getUniformLocation(program, "resolution"),
      camera: gl.getUniformLocation(program, "camera"),
      light: gl.getUniformLocation(program, "light"),
      atlas: gl.getUniformLocation(program, "atlas"),
    };
  }

  function clearOfIcons(env, x, y, w, h) {
    return env.icons.every(
      (icon) =>
        x + w < icon.x ||
        x - w > icon.x + icon.w ||
        y + 5 < icon.y ||
        y - h > icon.y + icon.h,
    );
  }

  function spaceClear(env, x, y, size) {
    const width = size * 0.35 + 3, height = size * 0.88 + 3;
    if (x < width || x > env.width - width || y < height || y > env.height - 12 ||
        !clearOfIcons(env, x, y, width, height)) return false;
    // The paired footprints are the trunk's foot and the crown. Compare
    // the whole leaning trunk with the visitor, including the hat brim.
    const palms = env.tallAvoid;
    for (let i = 0; i < (palms?.length ?? 0); i += 2) {
      const root = palms[i], crown = palms[i + 1] ?? root;
      if (Math.hypot(x - crown.x, y - size * 0.59 - crown.y)
          < crown.radius * 1.12 + size * 0.32) return false;
      if (y + 6 < crown.y || y - height > root.y) continue;
      const dx = crown.x - root.x, dy = crown.y - root.y;
      const t = clamp((y - size * 0.55 - root.y) / (dy || -1), 0, 1);
      if (Math.abs(root.x + t * dx - x) < size * 0.32 + root.radius) return false;
    }
    return !env.umbrellas?.some((p) =>
      Math.hypot(x - p.x, y - size * 0.4 - p.y) < p.size * 0.36 + size * 0.29);
  }
  function onSand(field, x, y) {
    return field(x, y) < -12;
  }

  function normal(field, x, y) {
    const dx = field(x + 10, y) - field(x - 10, y);
    const dy = field(x, y + 10) - field(x, y - 10);
    const length = Math.hypot(dx, dy);
    return length > 0.05 ? [dx / length, dy / length] : null;
  }

  function shoreClear(env, x, y, size) {
    return spaceClear(env, x, y, size) &&
      onSand(env.field, x, y) && onSand(env.targetField, x, y);
  }

  // The hand in the crouching pose is 0.25 tile widths ahead of the heels.
  // Prefer a clear approach to a pink scallop. Other shell shapes stay put.
  function shellRoute(env, a, size, initial = false) {
    let best = Infinity, route = null;
    for (const shell of env.shells ?? []) {
      if (shell.variant !== 0 || shell === a.lastShell ||
          (!initial && shell.opacity < 0.75)) continue;
      for (const face of [1, -1]) {
        const x = shell.x - face * size * 0.25, y = shell.y + size * 0.018;
        const fromX = initial ? x - face * size * 1.02 : a.position.x;
        const fromY = initial ? y : a.position.y;
        const ahead = (x - fromX) * face;
        if (ahead < size * 0.12 || ahead > size * 1.25 ||
            Math.abs(y - fromY) > ahead * 0.78 ||
            (!initial && Math.cos(a.angle) * face < 0.1)) continue;
        const distance = Math.hypot(x - fromX, y - fromY);
        const crowded = (p) => p !== shell && Math.abs(p.x - x) < size * 0.4 &&
          p.y > y - size * 0.93 && p.y < y + size * 0.12;
        const overlap = env.starfish?.some(crowded) || env.shells.some(crowded);
        const score = (overlap ? 110 : 0) + Math.abs(env.targetField(x, y) + 35) +
          (initial ? Math.hypot(x - env.width * 0.48, y - env.height * 0.58) * 0.10 : distance);
        if (score >= best) continue;
        let safe = true;
        for (let step = 0; step <= 6; step++) {
          const px = lerp(fromX, x, step / 6), py = lerp(fromY, y, step / 6);
          // At startup the tide has not exposed the new shore yet.
          if (!spaceClear(env, px, py, size) || !onSand(env.targetField, px, py) ||
              (!initial && !onSand(env.field, px, py))) {
            safe = false;
            break;
          }
        }
        if (!safe) continue;
        best = score;
        route = { shell, face, x, y, fromX, fromY };
      }
    }
    return route;
  }

  function choosePosition(env, a, size) {
    if (!a.position) {
      const route = shellRoute(env, a, size, true);
      if (route) {
        a.route = route;
        const n = normal(env.targetField, route.x, route.y);
        const turn = n && n[1] * route.face > 0 ? -1 : 1;
        return { x: route.fromX, y: route.fromY, heading: route.face > 0 ? 0 : Math.PI, turn };
      }
    }
    const step = clamp(size * 0.39, 18, 30);
    const wantedX =
      a.position?.x ?? env.width * (0.43 + 0.14 * mod(env.seed * 0.138, 1));
    const wantedY =
      a.position?.y ?? env.height * (0.63 + 0.12 * mod(env.seed * 0.468, 1));
    let best = Infinity,
      chosen = null;
    for (let y = size + 6; y < env.height - 12; y += step) {
      for (let x = step; x < env.width - step; x += step) {
        const depth = env.targetField(x, y);
        if (depth >= -12 || !spaceClear(env, x, y, size)) continue;
        const score =
          Math.abs(depth + 32) +
          Math.hypot(x - wantedX, y - wantedY) * 0.075 +
          (onSand(env.field, x, y) ? 0 : 42);
        if (score >= best) continue;
        let turn = a.turn;
        let heading = direction(env, a, size, x, y, turn, true);
        if (heading === null) {
          turn = -turn;
          heading = direction(env, a, size, x, y, turn, true);
        }
        if (heading === null) continue;
        best = score;
        chosen = { x, y, turn, heading };
      }
    }
    return chosen;
  }

  function direction(env, a, size, x, y, turn, targetOnly = false) {
    const n = normal(env.targetField, x, y);
    const depth = env.targetField(x, y);
    const wanted = -32 + Math.sin(a.time * 0.24 + a.seed) * 5;
    const drift = clamp((wanted - depth) / 25, -0.8, 0.8);
    const desired = n
      ? Math.atan2(n[0] * turn + n[1] * drift, -n[1] * turn + n[0] * drift)
      : a.angle;
    const lookAhead = size * 0.31;
    let best = Infinity,
      choice = null;
    for (const offset of [0, 0.35, -0.35, 0.8, -0.8, 1.37, -1.37]) {
      const angle = desired + offset;
      const px = x + Math.cos(angle) * lookAhead,
        py = y + Math.sin(angle) * lookAhead;
      if (
        !spaceClear(env, px, py, size) ||
        (!targetOnly && !onSand(env.field, px, py)) ||
        !onSand(env.targetField, px, py)
      )
        continue;
      const score =
        Math.abs(offset) +
        0.44 * (1 - Math.cos(angle - a.angle)) +
        Math.abs(env.targetField(px, py) - wanted) * 0.013;
      if (score >= best) continue;
      best = score;
      choice = angle;
    }
    return choice;
  }

  function addFootprint(env, a, size) {
    const side = (a.strideIndex & 1 ? -1 : 1) * size * 0.046;
    const c = Math.cos(a.angle),
      s = Math.sin(a.angle);
    const x = a.position.x - c * size * 0.11 - s * side;
    const y = a.position.y - s * size * 0.11 + c * side;
    if (!onSand(env.field, x, y) || !onSand(env.targetField, x, y)) return;
    if (!clearOfIcons(env, x, y, 5, 3)) return;
    if (a.prints.length >= MAX_PRINTS) a.prints.shift();
    a.prints.push({
      x,
      y,
      angle: a.angle - Math.sign(side) * 0.14,
      born: a.time,
      ink: 1,
    });
  }

  function advance(env, a, size) {
    const dt = env.paused ? 0 : clamp((env.now - a.now) / 1000, 0, 0.1);
    a.now = env.now;
    a.time += dt;
    const changed =
      a.geometry !== env.fieldToken || a.icons !== env.icons ||
      a.width !== env.width ||
      a.height !== env.height ||
      a.seed !== env.seed;
    a.geometry = env.fieldToken;
    a.icons = env.icons;
    a.width = env.width;
    a.height = env.height;
    a.seed = env.seed;
    if (changed) {
      a.nextPlacement = 0;
      a.retreat = 0;
    }

    let current = false,
      future = false;
    if (a.position) {
      const { x, y } = a.position;
      const hasSpace = spaceClear(env, x, y, size);
      current = hasSpace && onSand(env.field, x, y);
      future = hasSpace && onSand(env.targetField, x, y);
      // Hide at once if a newly arrived icon covers the torso. For a
      // shoreline moving away, fade on the old island before reappearing.
      if (!hasSpace || (env.paused && !future)) a.alpha = 0;
    }
    if (
      (!a.position || !future) &&
      a.alpha < 0.045 &&
      (env.paused || a.time >= a.nextPlacement)
    ) {
      a.route = a.action = null;
      const choice = choosePosition(env, a, size);
      a.position = choice && { x: choice.x, y: choice.y };
      a.stalled = 0;
      a.nextPlacement = a.time + 0.36;
      a.pace = 0;
      a.step = 0;
      a.strideIndex = 0;
      if (choice) {
        a.turn = choice.turn;
        a.angle = choice.heading;
        a.face = Math.cos(a.angle) < 0 ? -1 : 1;
        current = onSand(env.field, a.position.x, a.position.y);
        future = true;
      }
    }
    const valid = !!a.position && current && future;
    a.alpha += (Number(valid) - a.alpha) *
      (env.paused ? 1 : 1 - Math.exp(-dt * (valid ? 5 : 11)));
    if (!future || (a.route && (!env.shells?.includes(a.route.shell) ||
        !spaceClear(env, a.route.x, a.route.y, size) ||
        !onSand(env.targetField, a.route.x, a.route.y)))) {
      a.route = a.action = null;
    }

    if (a.action && a.time - a.started >= a.action.at(-1)[1]) {
      if (a.route) a.lastShell = a.route.shell;
      a.action = a.route = null;
      a.nextStop = a.time + 8 + mod(a.seed * 0.13 + a.time, 4);
      a.nextShell = a.time + 6;
      a.noPauseUntil = a.time + 3;
    }
    if (valid && !a.action && !a.route && a.time >= a.nextShell) {
      a.route = shellRoute(env, a, size);
      a.nextShell = a.time + 0.45;
    }
    if (valid && !a.action && !a.route && a.time > a.noPauseUntil && !env.paused) {
      if (env.breeze > 0.17 && a.time >= a.nextGust) {
        a.action = breeze;
        a.nextGust = a.time + 26;
      } else if (a.time >= a.nextStop) {
        a.action = lookout;
        a.lastShell = null;
      }
      if (a.action) {
        a.started = a.time;
        a.pace = 0;
      }
    }

    let speed = 0, remaining = Infinity;
    if (valid && !a.action) {
      let course;
      if (a.route) {
        const dx = a.route.x - a.position.x, dy = a.route.y - a.position.y;
        remaining = Math.hypot(dx, dy);
        if (remaining < 0.35) {
          a.action = collect;
          a.started = a.time;
          a.pace = 0;
          a.face = a.route.face;
          course = null;
        } else course = Math.atan2(dy, dx);
      } else if (a.retreat > a.time) {
        course = a.exitAngle;
      } else course = direction(env, a, size, a.position.x, a.position.y, a.turn);
      if (course !== null) {
        const delta = Math.atan2(Math.sin(course - a.angle), Math.cos(course - a.angle));
        a.angle += clamp(delta, -dt * 3.4, dt * 3.4);
        speed = Math.min(size * 0.43, remaining * 5) *
          clamp(1.25 - Math.abs(delta) * 0.66, 0, 1);
      } else if (!a.action && a.time >= a.nextTurn) {
        a.turn *= -1;
        a.nextTurn = a.time + 0.85;
      }
    }
    a.pace = lerp(a.pace, speed, 1 - Math.exp(-dt * (speed ? 6 : 10)));
    let walked = false;
    if (valid && a.pace > 0.12 && dt > 0) {
      const distance = Math.min(remaining, a.pace * dt);
      const x = a.position.x + Math.cos(a.angle) * distance;
      const y = a.position.y + Math.sin(a.angle) * distance;
      if (shoreClear(env, x, y, size)) {
        a.position = { x, y };
        walked = true;
        a.step += distance / (size * STRIDE);
        const strideIndex = Math.floor(a.step * 2);
        if (strideIndex !== a.strideIndex) {
          a.strideIndex = strideIndex;
          if (a.alpha > 0.65) addFootprint(env, a, size);
        }
      } else {
        a.pace = 0;
        a.route = null;
      }
    } else if (a.pace <= 0.12) a.pace = 0;
    const facing = Math.cos(a.angle);
    if (valid && !a.action && Math.abs(facing) > 0.22) {
      a.face = lerp(a.face, Math.sign(facing), 1 - Math.exp(-dt * 6.5));
    }
    a.stalled = !valid || a.action || walked ? 0 : (a.stalled ?? 0) + dt;
    // A blocked step should make the visitor turn, never jump to another
    // beach. Pick a safe short stretch and keep that bearing until clear.
    if (a.stalled > 0.25 && !(a.retreat > a.time) && dt > 0) {
      a.retreat = a.time + 0.25;
      a.exitAngle = a.angle + Math.PI;
      for (const turn of [1.5, -1.5, 2.35, -2.35, Math.PI, 0.75, -0.75]) {
        const angle = a.angle + turn, dx = Math.cos(angle), dy = Math.sin(angle);
        const open = (distance) => shoreClear(env,
          a.position.x + dx * size * distance, a.position.y + dy * size * distance, size);
        if (!open(0.12) || !open(0.34)) continue;
        a.turn *= -1;
        a.exitAngle = angle;
        a.retreat = a.time + 0.94 + Math.abs(turn) / 3.4;
        a.route = null;
        break;
      }
    }
    for (let i = a.prints.length - 1; i >= 0; i--) {
      const mark = a.prints[i];
      const covered = env.swashAt?.(mark.x, mark.y) ?? 0;
      mark.ink *= Math.exp(-dt * 6 * covered);
      if (
        a.time - mark.born > PRINT_LIFE ||
        mark.ink < 0.025 ||
        (changed &&
          (!onSand(env.targetField, mark.x, mark.y) ||
            !clearOfIcons(env, mark.x, mark.y, 5, 3)))
      ) {
        a.prints.splice(i, 1);
      }
    }
    return valid;
  }

  function poseAt(a, size) {
    // Resolve one drawing for the entire body. In particular, the hand
    // and the loose shell must exchange places on exactly the same frame.
    if (a.action) {
      const elapsed = a.time - a.started;
      for (const [frame, end] of a.action) if (elapsed < end) return frame;
    }
    if (Math.abs(a.face) < 0.56) return Math.sin(a.angle) < 0 ? 10 : 9;
    if (a.pace < size * 0.045) return IDLE;
    const step = mod(a.step, 2) * (WALK.length / 2);
    return WALK[Math.floor(step)];
  }

  function paint(gl, env, a) {
    const size = a.size;
    const g = (a.renderer ??= makeRenderer(gl));
    let count = 0;
    const add = (x, y, w, h, frame, angle, opacity) => {
      const index = count++ * 4;
      g.poses[index] = x;
      g.poses[index + 1] = y;
      g.poses[index + 2] = w;
      g.poses[index + 3] = h;
      g.tiles[index] = frame;
      g.tiles[index + 1] = angle;
      g.tiles[index + 2] = opacity;
    };
    for (const mark of a.prints) {
      const remaining = 1 - (a.time - mark.born) / PRINT_LIFE;
      add(
        mark.x,
        mark.y,
        size * 0.149,
        size * 0.101,
        PRINT,
        mark.angle,
        0.91 * mark.ink * remaining ** 1.7,
      );
    }
    if (a.position && a.alpha > 0.008) {
      const { x, y } = a.position;
      const { dusk, night } = env.lighting;
      add(
        x + size * (0.15 + dusk * 0.15),
        y - size * (0.055 - dusk * 0.02),
        size * (0.65 + dusk * 0.1),
        size * 0.42,
        SHADOW,
        -0.32 + dusk * 0.79,
        a.alpha * (0.76 - night * 0.21),
      );
      const face = a.face < 0 ? -1 : 1;
      const down = a.pose === 13 || a.pose === 14 || a.pose === 15;
      add(x + (down ? face * size * 0.06 : 0), y, size * (down ? 0.48 : 0.36),
        size * 0.16, SHADOW, 0, a.alpha * 0.69);
      const motion = a.action || a.pace < size * 0.045
        ? Math.sin(a.time * 3.1) * 0.004
        : -Math.cos(a.step * Math.PI * 4) * 0.008;
      const height = size * (1 + motion);
      add(x, y - height * (GROUND - 0.5), size * face, height,
        a.pose, 0, a.alpha);
    }
    if (!count) return;

    gl.useProgram(g.program);
    gl.activeTexture(gl.TEXTURE10);
    gl.bindTexture(gl.TEXTURE_2D, g.texture);
    gl.uniform1i(g.atlas, 10);
    gl.uniform2f(g.resolution, env.width, env.height + (env.bottom || 0));
    gl.uniform3f(g.camera, env.camera?.x ?? 0, env.camera?.y ?? 0, env.camera?.zoom ?? 1);
    gl.uniform2f(g.light, env.lighting.dusk, env.lighting.night);
    gl.uniform4fv(g.poseUniform, g.poses, 0, count * 4);
    gl.uniform4fv(g.tileUniform, g.tiles, 0, count * 4);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
  }

  function prepare(gl, env) {
    let a = states.get(gl);
    if (!env.enabled) {
      if (a) {
        a.now = env.now;
        a.alpha = 0;
        a.pace = 0;
        a.prints.length = 0;
        a.route = a.action = null;
      }
      last = {
        enabled: false,
        visible: false,
        valid: false,
        pace: 0,
        phase: 0,
        prints: 0,
      };
      return null;
    }
    if (!a || a.seed !== env.seed) {
      a = {
        renderer: a?.renderer,
        now: env.now,
        time: 0,
        nextPlacement: 0,
        nextTurn: 0,
        noPauseUntil: 2,
        nextGust: 4,
        nextStop: 7.5 + mod(env.seed * 0.14, 3),
        nextShell: 1.5,
        pace: 0,
        alpha: 0,
        position: null,
        face: 1,
        turn: env.seed % 2 ? 1 : -1,
        angle: 0,
        step: 0,
        strideIndex: 0,
        prints: [],
      };
      states.set(gl, a);
    }
    const size = a.size = env.walkerSize ?? sizeFor(env.width, env.height);
    const valid = advance(env, a, size);
    a.pose = poseAt(a, size);
    const visible = artwork.complete && artwork.naturalWidth > 0 && a.alpha > 0.06;
    const holding = visible && a.action === collect &&
      (a.pose === 14 || a.pose === 15 || a.pose === 7 || a.pose >= 20);
    last = {
      enabled: true, visible, valid, size, pose: a.pose,
      activity: a.action === collect ? "collect" : a.action === breeze ? "breeze" : a.action === lookout ? "lookout"
        : a.route ? "approach" : a.pace ? "walk" : "idle",
      shell: holding ? a.route.shell.id : null,
      x: a.position?.x, y: a.position?.y,
      pace: a.pace, phase: mod(a.step, 1), prints: a.prints.length,
    };
    return holding ? a.route.shell : null;
  }

  function render(gl, env) {
    const a = states.get(gl);
    if (a && artwork.complete && artwork.naturalWidth && (a.alpha > 0.008 || a.prints.length))
      paint(gl, env, a);
  }

  const sizeFor = (w, h) => clamp(Math.min(w, h) * 0.089, 52, 84);
  return { ready, sizeFor, prepare, render, inspect: () => ({ ...last }) };
})();
