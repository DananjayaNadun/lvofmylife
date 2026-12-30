
    import * as THREE from "three";
    import { OrbitControls } from "three/addons/controls/OrbitControls.js";


(async () => {
    const cfg = await window.NYShared.initShared("bouquet");
    function applyTag(c) {
      document.getElementById("tagTitle").textContent = c.bouquetTagTitle || "To My Favorite Person";
      document.getElementById("tagMsg").textContent = c.bouquetTagMessage || "";
      document.getElementById("tagSig").textContent = `— ${c.yourName || "Yours Forever"}`;
    }
    applyTag(cfg);
    window.addEventListener("ny-config-updated", (e) => applyTag(e.detail));

    const noteCard = document.getElementById("bouquetNoteCard");
    document.getElementById("toggleNoteBtn").addEventListener("click", () => noteCard.classList.toggle("open"));
    document.getElementById("closeNoteBtn").addEventListener("click", () => noteCard.classList.remove("open"));

    const container = document.getElementById("bouquetContainer");
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04050c);

    const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0.3, 1.35, 6.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.target.set(0, 0.25, 0);
    controls.minDistance = 2.4;
    controls.maxDistance = 11;

    // ===== Procedural Point Cloud Generator (Faithful to Video 3 halilcolak.dev) =====
    const targets = [];
    const starts = [];
    const colors = [];
    const sizes = [];

    function pushPoint(x, y, z, r, g, b, sz = 1.0) {
      targets.push(x, y, z);
      // Swirling stardust start position
      const ang = Math.atan2(z, x) + (Math.random() - 0.5) * 4.5 + y * 1.4;
      const rad = 2.4 + Math.random() * 4.8;
      starts.push(
        Math.cos(ang) * rad,
        y + (Math.random() - 0.5) * 4.2,
        Math.sin(ang) * rad
      );
      colors.push(r, g, b);
      sizes.push(sz);
    }

    function smoothstep(a, b, x) {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    }

    // Helper: create an orthonormal basis from an axis direction
    function makeFrame(dir) {
      const up = dir.clone().normalize();
      const ref = Math.abs(up.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(ref, up).normalize();
      const fwd = new THREE.Vector3().crossVectors(up, right).normalize();
      return { up, right, fwd };
    }

    // 1. Folded Blush-Pink Wrapping Paper Cone + Ruffles
    function buildPaperWrap() {
      const layers = [
        { corner: 5, turn: 0.2, gap: 0.0, scale: 1.0, yOff: 0.0 },
        { corner: 6, turn: 0.75, gap: 0.08, scale: 1.07, yOff: 0.06 }
      ];
      layers.forEach((L, lIdx) => {
        const aSteps = 125;
        const sSteps = 68;
        for (let ia = 0; ia < aSteps; ia++) {
          const a = (ia / aSteps) * Math.PI * 2;
          const wedge = Math.sin(a * L.corner + L.turn);
          const q = 0.84 - (0.25 - 0.05 * lIdx) * wedge;
          const fold = Math.sin(a * L.corner * 3 + 1.4 * lIdx) * 0.045;
          for (let is = 0; is < sSteps; is++) {
            const s = is / (sSteps - 1); // 0 bottom -> 1 top rim
            if (s < 0.08) continue;
            const rBase = (0.14 + 0.98 * Math.pow(s, 0.82) * q + fold * s) * L.scale;
            const y = -2.15 + s * 2.55 + wedge * 0.14 * smoothstep(0.6, 1.0, s) + L.yOff;
            const x = Math.cos(a) * rBase;
            const z = Math.sin(a) * rBase;

            // Paper light/dark shading + subtle vertical crease
            const shade = 0.55 + 0.45 * (0.5 + 0.5 * Math.cos(a - 0.7)) * smoothstep(0.15, 0.95, s);
            const isRim = s > 0.95 ? 0.12 : 0;
            const r = Math.min(1, 0.76 * shade + 0.22 + isRim);
            const g = Math.min(1, 0.48 * shade + 0.16 + isRim);
            const b = Math.min(1, 0.56 * shade + 0.20 + isRim);
            pushPoint(x, y, z, r, g, b, 1.05);
          }
        }
      });

      // Lower cone stem wrap
      for (let iy = 0; iy < 34; iy++) {
        const s = iy / 33;
        const y = -2.45 + s * 0.65;
        const rad = 0.19 - s * 0.03 + (1 - s) * 0.15;
        const cnt = 40;
        for (let ia = 0; ia < cnt; ia++) {
          const a = (ia / cnt) * Math.PI * 2;
          pushPoint(Math.cos(a) * rad, y, Math.sin(a) * rad, 0.78, 0.52, 0.60, 1.0);
        }
      }
    }

    // 2. White Satin Ribbon & Bow
    function buildRibbon() {
      const waistY = -1.62;
      for (let iy = 0; iy < 9; iy++) {
        const y = waistY + (iy - 4) * 0.022;
        for (let ia = 0; ia < 95; ia++) {
          const a = (ia / 95) * Math.PI * 2;
          const rad = 0.24 + 0.015 * Math.sin(a * 4);
          pushPoint(Math.cos(a) * rad, y, Math.sin(a) * rad, 0.96, 0.95, 0.98, 1.15);
        }
      }
      // Bow loops (left & right) + tails in front (+Z)
      [-1, 1].forEach((side) => {
        for (let i = 0; i < 120; i++) {
          const t = (i / 119) * Math.PI * 2;
          const lx = side * (0.14 + Math.sin(t * 0.5) * 0.22);
          const ly = waistY + Math.sin(t) * 0.10 + 0.03;
          const lz = 0.25 + Math.cos(t) * 0.05;
          pushPoint(lx, ly, lz, 0.98, 0.96, 0.99, 1.15);
        }
        // Flowing ribbon tail
        for (let i = 0; i < 65; i++) {
          const u = i / 64;
          const tx = side * (0.04 + u * 0.20 + Math.sin(u * 4) * 0.02);
          const ty = waistY - 0.04 - u * 0.44;
          const tz = 0.26 + Math.sin(u * 3) * 0.04;
          pushPoint(tx, ty, tz, 0.94, 0.92, 0.97, 1.1);
        }
      });
    }

    // 3. Roses (Golden-Angle Phyllotaxis Spiral Petals)
    function buildRose(origin, axis, radiusScale, tint) {
      const frame = makeFrame(axis);
      const GOLDEN = 2.3999632;
      const petals = 18;
      for (let k = 0; k < petals; k++) {
        const q = k / (petals - 1);
        const reach = radiusScale * (0.95 - 0.22 * q);
        const spin = 1.35 + 0.58 * q;
        const angle = GOLDEN * k + spin;
        const ns = 7, nu = 10;
        for (let is = 0; is < ns; is++) {
          const s = 0.1 + 0.9 * (is / (ns - 1));
          for (let iu = 0; iu < nu; iu++) {
            const u = -1 + 2 * (iu / (nu - 1));
            const edge = 1 - u * u;
            const r = reach * (0.12 + 0.72 * s) * (0.72 + 0.28 * edge);
            const h = reach * (0.35 + 0.48 * s - 0.2 * u * u) + Math.pow(s, 2.2) * 0.06 * q;
            const theta = angle + u * 0.65 * (0.45 + 0.55 * s);
            const lx = Math.cos(theta) * r;
            const lz = Math.sin(theta) * r;
            const ly = h;

            const wp = origin.clone()
              .addScaledVector(frame.right, lx)
              .addScaledVector(frame.up, ly)
              .addScaledVector(frame.fwd, lz);

            const mixTone = smoothstep(0.0, 1.0, 0.35 + 0.65 * s);
            const cr = tint.dark[0] + (tint.light[0] - tint.dark[0]) * mixTone;
            const cg = tint.dark[1] + (tint.light[1] - tint.dark[1]) * mixTone;
            const cb = tint.dark[2] + (tint.light[2] - tint.dark[2]) * mixTone;
            pushPoint(wp.x, wp.y, wp.z, cr, cg, cb, 1.15);
          }
        }
      }
    }

    // 4. Stargazer Lilies (6 pointed spotted petals + golden stamens)
    function buildLily(origin, axis, scale) {
      const frame = makeFrame(axis);
      for (let p = 0; p < 6; p++) {
        const baseAng = (p / 6) * Math.PI * 2 + (p % 2) * 0.06;
        const ns = 16, nu = 11;
        for (let is = 0; is < ns; is++) {
          const s = is / (ns - 1);
          const width = Math.sin(Math.pow(s, 0.72) * Math.PI) * 0.21 * scale;
          for (let iu = 0; iu < nu; iu++) {
            const u = -1 + 2 * (iu / (nu - 1));
            const dist = s * 0.56 * scale;
            const curl = Math.pow(s, 1.9) * 0.16 * scale;
            const cup = (1 - u * u) * 0.035 * scale;

            const px = Math.cos(baseAng) * dist - Math.sin(baseAng) * (u * width);
            const pz = Math.sin(baseAng) * dist + Math.cos(baseAng) * (u * width);
            const py = 0.05 * scale + s * 0.18 * scale - curl + cup;

            const wp = origin.clone()
              .addScaledVector(frame.right, px)
              .addScaledVector(frame.up, py)
              .addScaledVector(frame.fwd, pz);

            // Stargazer coloration: white edges, vivid pink stripe, magenta speckles
            const centerLine = Math.exp(-u * u * 3.8) * (1 - s * 0.35);
            const edgeFade = smoothstep(0.55, 0.98, Math.abs(u)) + smoothstep(0.82, 1.0, s) * 0.4;
            const isSpot = Math.abs(u) < 0.58 && s > 0.18 && s < 0.72 && Math.sin(s * 55 + u * 37 + p * 9) > 0.78;

            let r = 0.98, g = 0.62 - centerLine * 0.34, b = 0.78 - centerLine * 0.22;
            r = r + (1.0 - r) * Math.min(1, edgeFade);
            g = g + (0.96 - g) * Math.min(1, edgeFade);
            b = b + (0.98 - b) * Math.min(1, edgeFade);
            if (isSpot) { r = 0.78; g = 0.12; b = 0.38; }

            pushPoint(wp.x, wp.y, wp.z, r, g, b, 1.18);
          }
        }
      }
      // Golden pollen stamens
      for (let st = 0; st < 6; st++) {
        const ang = (st / 6) * Math.PI * 2 + 0.25;
        for (let i = 0; i < 8; i++) {
          const u = i / 7;
          const sx = Math.cos(ang) * u * 0.13 * scale;
          const sz = Math.sin(ang) * u * 0.13 * scale;
          const sy = 0.04 + u * 0.24 * scale;
          const wp = origin.clone()
            .addScaledVector(frame.right, sx)
            .addScaledVector(frame.up, sy)
            .addScaledVector(frame.fwd, sz);
          const isTip = i >= 6;
          pushPoint(wp.x, wp.y, wp.z, isTip ? 0.95 : 0.72, isTip ? 0.62 : 0.86, isTip ? 0.15 : 0.45, isTip ? 1.45 : 0.9);
        }
      }
    }

    // 5. Emerald Leaves & Baby's Breath Sprigs
    function buildFoliage() {
      // Leaves around the rim
      for (let l = 0; l < 18; l++) {
        const a = (l / 18) * Math.PI * 2 + 0.15;
        const base = new THREE.Vector3(Math.cos(a) * 0.76, 0.28 + (l % 3) * 0.08, Math.sin(a) * 0.76);
        const dir = new THREE.Vector3(Math.cos(a) * 0.7, 0.65, Math.sin(a) * 0.7).normalize();
        const f = makeFrame(dir);
        for (let is = 0; is < 10; is++) {
          const s = is / 9;
          const w = Math.sin(s * Math.PI) * 0.15;
          for (let iu = 0; iu < 7; iu++) {
            const u = -1 + 2 * (iu / 6);
            const wp = base.clone()
              .addScaledVector(f.up, s * 0.48)
              .addScaledVector(f.right, u * w)
              .addScaledVector(f.fwd, -s * s * 0.08);
            const shade = 0.6 + 0.4 * s;
            pushPoint(wp.x, wp.y, wp.z, 0.14 * shade, 0.48 * shade, 0.24 * shade, 1.0);
          }
        }
      }
      // Baby's breath delicate white dot clusters
      for (let b = 0; b < 45; b++) {
        const a = Math.random() * Math.PI * 2;
        const rad = 0.25 + Math.random() * 0.72;
        const cx = Math.cos(a) * rad;
        const cz = Math.sin(a) * rad;
        const cy = 0.48 + Math.random() * 0.55;
        for (let d = 0; d < 7; d++) {
          pushPoint(
            cx + (Math.random() - 0.5) * 0.08,
            cy + (Math.random() - 0.5) * 0.08,
            cz + (Math.random() - 0.5) * 0.08,
            0.96, 0.96, 0.99, 1.25
          );
        }
      }
    }

    buildPaperWrap();
    buildRibbon();
    buildFoliage();

    // Hero Stargazer Lilies
    const lilyConfigs = [
      { pos: [0.0, 0.96, 0.08], dir: [0.02, 0.95, 0.3], scale: 1.05 },
      { pos: [-0.52, 0.76, 0.28], dir: [-0.45, 0.8, 0.38], scale: 0.95 },
      { pos: [0.54, 0.78, 0.24], dir: [0.46, 0.82, 0.32], scale: 0.95 },
      { pos: [0.05, 0.64, 0.56], dir: [0.05, 0.62, 0.78], scale: 0.92 },
      { pos: [-0.26, 0.78, -0.44], dir: [-0.28, 0.84, -0.46], scale: 0.92 },
      { pos: [0.34, 0.76, -0.42], dir: [0.35, 0.82, -0.45], scale: 0.9 }
    ];
    lilyConfigs.forEach((lc) => {
      buildLily(new THREE.Vector3(...lc.pos), new THREE.Vector3(...lc.dir), lc.scale);
    });

    // Lush Blush, Coral & Cream Roses nestled around the lilies
    const roseTints = [
      { dark: [0.68, 0.24, 0.34], light: [0.98, 0.72, 0.80] }, // Blush pink
      { dark: [0.76, 0.42, 0.40], light: [0.98, 0.84, 0.78] }, // Champagne peach
      { dark: [0.56, 0.14, 0.28], light: [0.94, 0.48, 0.64] }, // Deep rose
      { dark: [0.74, 0.60, 0.56], light: [0.99, 0.94, 0.92] }  // Ivory cream
    ];
    const roseCoords = [
      [-0.32, 0.55, 0.56], [0.36, 0.54, 0.54], [-0.66, 0.48, 0.02], [0.68, 0.48, 0.04],
      [-0.48, 0.52, -0.34], [0.48, 0.52, -0.32], [0.0, 0.68, -0.58], [-0.22, 0.86, 0.22],
      [0.24, 0.86, 0.22], [0.02, 0.42, 0.68], [-0.56, 0.56, 0.36], [0.56, 0.56, 0.34],
      [-0.14, 0.48, -0.62], [0.22, 0.48, -0.62]
    ];
    roseCoords.forEach((rc, i) => {
      const p = new THREE.Vector3(...rc);
      const dir = new THREE.Vector3(rc[0] * 0.65, 0.85, rc[2] * 0.65).normalize();
      buildRose(p, dir, 0.23 + (i % 3) * 0.025, roseTints[i % roseTints.length]);
    });

    const TOTAL_PTS = targets.length / 3;
    const currentPos = new Float32Array(TOTAL_PTS * 3);
    for (let i = 0; i < TOTAL_PTS * 3; i++) currentPos[i] = starts[i];

    const bouquetGeo = new THREE.BufferGeometry();
    bouquetGeo.setAttribute("position", new THREE.BufferAttribute(currentPos, 3));
    bouquetGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));

    const bouquetMat = new THREE.PointsMaterial({
      size: 0.036,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      sizeAttenuation: true
    });

    const bouquetGroup = new THREE.Group();
    const bouquetPoints = new THREE.Points(bouquetGeo, bouquetMat);
    bouquetGroup.add(bouquetPoints);
    scene.add(bouquetGroup);

    // ===== 6. Iridescent Blue Morpho Butterfly (Point-Cloud Wings) =====
    const bflyGroup = new THREE.Group();
    const leftWingPts = [];
    const leftWingCols = [];
    const rightWingPts = [];
    const rightWingCols = [];

    function sampleWing(side) {
      const pts = [];
      const cols = [];
      for (let i = 0; i < 240; i++) {
        const u = Math.random(); // radial outward 0..1
        const v = (Math.random() - 0.38) * Math.PI * 0.92;
        const fore = v > 0 ? 1.0 : 0.78;
        const r = (0.08 + u * 0.32) * fore * (0.75 + 0.25 * Math.cos(v * 2));
        const x = side * r * Math.cos(v * 0.42);
        const z = -r * Math.sin(v * 0.85);
        const y = Math.sin(u * Math.PI) * 0.025;
        pts.push(x, y, z);

        // Iridescent morpho blue core with dark navy border & white edge flecks
        const isEdge = u > 0.85;
        const isDot = isEdge && Math.sin(v * 14) > 0.72;
        if (isDot) cols.push(0.95, 0.98, 1.0);
        else if (isEdge) cols.push(0.05, 0.12, 0.30);
        else cols.push(0.12 + 0.18 * (1 - u), 0.56 + 0.35 * (1 - u), 1.0);
      }
      return { pts, cols };
    }

    const lw = sampleWing(-1);
    const rw = sampleWing(1);
    const lwGeo = new THREE.BufferGeometry();
    lwGeo.setAttribute("position", new THREE.Float32BufferAttribute(lw.pts, 3));
    lwGeo.setAttribute("color", new THREE.Float32BufferAttribute(lw.cols, 3));
    const rwGeo = new THREE.BufferGeometry();
    rwGeo.setAttribute("position", new THREE.Float32BufferAttribute(rw.pts, 3));
    rwGeo.setAttribute("color", new THREE.Float32BufferAttribute(rw.cols, 3));

    const wingMat = new THREE.PointsMaterial({
      size: 0.032,
      vertexColors: true,
      transparent: true,
      opacity: 0.95
    });
    const leftWing = new THREE.Points(lwGeo, wingMat);
    const rightWing = new THREE.Points(rwGeo, wingMat);

    // Butterfly body
    const bodyGeo = new THREE.BufferGeometry();
    const bodyPts = [];
    for (let i = 0; i < 24; i++) {
      const z = -0.14 + (i / 23) * 0.28;
      bodyPts.push(0, 0, z);
    }
    bodyGeo.setAttribute("position", new THREE.Float32BufferAttribute(bodyPts, 3));
    const bflyBody = new THREE.Points(bodyGeo, new THREE.PointsMaterial({ size: 0.034, color: 0x162238 }));

    bflyGroup.add(leftWing, rightWing, bflyBody);
    scene.add(bflyGroup);
    // A small invisible hit area makes the moving point-cloud wings clickable.
    const butterflyHit = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 12),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    );
    butterflyHit.scale.set(.45, .2, .36);
    bflyGroup.add(butterflyHit);
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const canvas = renderer.domElement;
    let pointerStart = null;
    function overButterfly(event) {
      const rect = canvas.getBoundingClientRect();
      pointer.set((event.clientX-rect.left)/rect.width*2-1, -(event.clientY-rect.top)/rect.height*2+1);
      raycaster.setFromCamera(pointer, camera);
      butterflyHit.updateWorldMatrix(true, false);
      return raycaster.intersectObject(butterflyHit, false).length > 0;
    }
    canvas.addEventListener("pointerdown", event => {
      if (event.button === 0) pointerStart = [event.clientX, event.clientY, overButterfly(event)];
    });
    canvas.addEventListener("pointermove", event => {
      canvas.style.cursor = overButterfly(event) ? "pointer" : "grab";
    });
    canvas.addEventListener("pointercancel", () => { pointerStart = null; });
    canvas.addEventListener("pointerup", event => {
      const click = pointerStart && pointerStart[2] &&
        Math.hypot(event.clientX-pointerStart[0], event.clientY-pointerStart[1]) < 7;
      pointerStart = null;
      if (!click) return;
      if (window.parent !== window && new URLSearchParams(location.search).get("combined") === "1") {
        window.parent.postMessage({type:"newyear:navigate", page:"lanterns"}, "*");
      } else {
        location.href = "lanterns.html";
      }
    });

    // Ambient background starfield
    const backgroundStarCount = 3200;
    const bgStarsPos = new Float32Array(backgroundStarCount * 3);
    for (let i = 0; i < backgroundStarCount; i++) {
      // Uniform directions on a shell outside the camera's orbit.
      const y = Math.random() * 2 - 1;
      const angle = Math.random() * Math.PI * 2;
      const radius = 24 + Math.random() * 18;
      const horizontal = Math.sqrt(1 - y * y);
      bgStarsPos[i * 3] = radius * horizontal * Math.cos(angle);
      bgStarsPos[i * 3 + 1] = radius * y;
      bgStarsPos[i * 3 + 2] = radius * horizontal * Math.sin(angle);
    }
    const bgStarGeo = new THREE.BufferGeometry();
    bgStarGeo.setAttribute("position", new THREE.BufferAttribute(bgStarsPos, 3));
    scene.add(new THREE.Points(bgStarGeo, new THREE.PointsMaterial({ size: 0.075, color: 0xdbe9ff, transparent: true, opacity: 0.45, depthWrite: false })));

    // ===== 7. Animation Loop =====
    let assembleTime = 0;
    document.getElementById("replayBouquetBtn").addEventListener("click", () => {
      assembleTime = 0;
    });

    let last = performance.now();
    function animate(now) {
      requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - last) * 0.001);
      last = now;
      const sec = now * 0.001;

      assembleTime += dt;
      const progress = Math.min(1, assembleTime / 3.3);
      const ease = 1 - Math.pow(1 - progress, 3);

      const pos = bouquetGeo.attributes.position.array;
      for (let i = 0; i < TOTAL_PTS; i++) {
        const idx = i * 3;
        const sx = starts[idx], sy = starts[idx + 1], sz = starts[idx + 2];
        const tx = targets[idx], ty = targets[idx + 1], tz = targets[idx + 2];
        const swirl = (1 - ease) * 1.3;
        const cosS = Math.cos(swirl), sinS = Math.sin(swirl);
        const ix = sx + (tx - sx) * ease;
        const iz = sz + (tz - sz) * ease;
        pos[idx] = ix * cosS - iz * sinS;
        pos[idx + 1] = sy + (ty - sy) * ease;
        pos[idx + 2] = ix * sinS + iz * cosS;
      }
      bouquetGeo.attributes.position.needsUpdate = true;

      // Gentle bouquet turntable
      bouquetGroup.rotation.y = sec * 0.16;

      // Butterfly flight path circling and pausing near the upper lilies
      const bCycle = (sec * 0.42) % (Math.PI * 2);
      const bx = Math.sin(bCycle) * 0.72 + Math.cos(bCycle * 2) * 0.18;
      const by = 1.24 + Math.sin(bCycle * 2) * 0.22;
      const bz = Math.cos(bCycle) * 0.56 + 0.18;
      bflyGroup.position.set(bx, by, bz);
      bflyGroup.rotation.y = Math.atan2(Math.cos(bCycle) * 0.72, -Math.sin(bCycle) * 0.56);
      bflyGroup.rotation.x = 0.25;
      bflyGroup.scale.setScalar(0.65 + 0.35 * ease);

      const flap = Math.sin(sec * 15) * 0.85;
      leftWing.rotation.z = -Math.abs(flap) * 0.85 + 0.25;
      rightWing.rotation.z = Math.abs(flap) * 0.85 - 0.25;

      controls.update();
      renderer.render(scene, camera);
    }

    window.addEventListener("resize", () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    requestAnimationFrame(animate);

})().catch(error => {
  console.error('Could not start bouquet', error);
  const fallback=document.createElement('p');
  fallback.textContent='The 3D bouquet could not start. Please reload the page or open another chapter.';
  fallback.style.cssText='position:fixed;top:40%;left:10%;width:80%;text-align:center;color:white;z-index:20';
  document.body.appendChild(fallback);
});
