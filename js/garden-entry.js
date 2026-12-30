import * as THREE from "three";
    import { createStandingView } from "./garden-first-person.js";
    import { createInfiniteLandscape, terrainHeight } from "./infinite-garden.js";
    import { addGardenRover } from "./garden-rover.js";
    import { gardenBlocked } from "./garden-collisions.js";
    import { addGardenTrail } from "./garden-trail.js";
    import { trailPoints } from "./garden-trail-route.js";
    import { BUDDHA_X, BUDDHA_Z } from "./infinite-garden.js";
    import { addRidgeModel } from "./garden-ridge-model.js";
    import { addBuddhaStatues } from "./garden-buddha.js";
    import { addGardenSpaceship } from "./garden-spaceship.js";
(async () => {

    const cfg = await window.NYShared.initShared("garden");
    document.getElementById("povEyebrow").textContent = cfg.gardenIntroEyebrow || "POV";
    document.getElementById("povHeadline").textContent = cfg.gardenIntroHeadline || "she loves flowers...";
    document.getElementById("povSubline").textContent = cfg.gardenIntroSubline || "so I coded her a garden that never wilts";

    const container = document.getElementById("gardenContainer");
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 260);
    const eyeHeight = 1.68;
    const initialZ = 11.5;
    const initialY = terrainHeight(0, initialZ) + eyeHeight;
    camera.position.set(0, initialY, initialZ);
    const controls = createStandingView(THREE, camera, renderer.domElement);

    // ===== 1. Sunset-to-Night Sky Dome + Rising Moon + Stars =====
    const skyUniforms = {
      uNight: { value: 0.0 },
      uTime: { value: 0.0 }
    };

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uNight;
        uniform float uTime;
        varying vec3 vDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float cloudNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
        }

        float cloudDensity(vec2 p, float layer) {
          float n = 0.58 * cloudNoise(p);
          n += 0.28 * cloudNoise(p * 2.03 + 13.4);
          n += 0.14 * cloudNoise(p * 4.07 - 8.2);
          float profile = sin(layer * 3.14159265);
          return max(0.0, n - mix(0.68, 0.43, profile)) * profile;
        }

        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          // Golden sunset gradient
          vec3 goldenTop = vec3(0.45, 0.42, 0.62);
          vec3 goldenMid = vec3(0.96, 0.62, 0.48);
          vec3 goldenHorizon = vec3(1.0, 0.80, 0.54);
          vec3 daySky = mix(goldenHorizon, mix(goldenMid, goldenTop, pow(h, 0.65)), smoothstep(0.0, 0.55, h));

          // Rose dusk gradient
          vec3 duskTop = vec3(0.14, 0.11, 0.28);
          vec3 duskHor = vec3(0.84, 0.40, 0.48);
          vec3 duskSky = mix(duskHor, duskTop, pow(h, 0.55));

          // Deep starry night gradient
          vec3 nightTop = vec3(0.02, 0.03, 0.08);
          vec3 nightHor = vec3(0.09, 0.10, 0.22);
          vec3 nightSky = mix(nightHor, nightTop, pow(h, 0.55));

          vec3 sky = mix(daySky, duskSky, smoothstep(0.0, 0.48, uNight));
          sky = mix(sky, nightSky, smoothstep(0.42, 0.92, uNight));

          // Stars appear as night deepens
          vec2 starUV = floor(vDir.xz / max(0.15, vDir.y + 0.25) * 140.0);
          float starSeed = hash(starUV);
          float starMask = step(0.992, starSeed) * smoothstep(0.04, 0.35, h) * smoothstep(0.35, 0.85, uNight);
          float twinkle = 0.6 + 0.4 * sin(uTime * 2.5 + starSeed * 60.0);
          sky += vec3(1.0, 0.96, 0.90) * starMask * twinkle * 1.4;

          // Rising Moon
          vec3 moonDir = normalize(vec3(0.46, mix(-0.08, 0.34, smoothstep(0.35, 0.95, uNight)), -0.82));
          float mDot = dot(normalize(vDir), moonDir);
          float moonDisc = smoothstep(0.9972, 0.9982, mDot);
          float moonHalo = pow(max(0.0, mDot), 48.0) * 0.48;
          float moonVis = smoothstep(0.32, 0.72, uNight);
          sky += (vec3(1.0, 0.97, 0.90) * moonDisc * 1.4 + vec3(0.75, 0.82, 1.0) * moonHalo) * moonVis;

          // March through a shallow cloud layer, accumulating light and opacity.
          float cloudVisibility = smoothstep(0.10, 0.30, h);
          if (cloudVisibility > 0.0) {
            vec2 plane = vDir.xz / max(h, 0.12) * 1.65;
            plane += vec2(uTime * 0.012, uTime * 0.004);
            float transmission = 1.0;
            vec3 scattered = vec3(0.0);
            vec3 warmCloud = mix(vec3(1.0, 0.72, 0.55), vec3(0.30, 0.34, 0.50), uNight);
            for (int j = 0; j < 10; j++) {
              float layer = (float(j) + 0.5) / 10.0;
              vec2 samplePoint = plane * (0.85 + layer * 0.30) + vec2(layer * 0.38, layer * 0.19);
              float density = cloudDensity(samplePoint, layer);
              float alpha = 1.0 - exp(-density * 0.85);
              vec3 lit = warmCloud * mix(0.65, 1.15, layer);
              scattered += transmission * alpha * lit;
              transmission *= 1.0 - alpha;
            }
            sky = mix(sky, sky * transmission + scattered, cloudVisibility * mix(0.85, 0.48, uNight));
          }
          gl_FragColor = vec4(sky, 1.0);
        }
      `
    });
    const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 24), skyMat);
    skyMesh.renderOrder = 1000;
    scene.add(skyMesh);

    // Match the shader's moon direction and disc for click detection only.
    const moonRaycaster=new THREE.Raycaster();
    const moonPointer=new THREE.Vector2(), moonDirection=new THREE.Vector3();
    let moonPointerDown=null;
    function isMoonClick(event) {
      const night=skyUniforms.uNight.value;
      if(night<.4) return false;
      const rect=renderer.domElement.getBoundingClientRect();
      moonPointer.set((event.clientX-rect.left)/rect.width*2-1,
        -(event.clientY-rect.top)/rect.height*2+1);
      moonRaycaster.setFromCamera(moonPointer,camera);
      const rise=THREE.MathUtils.smoothstep(night,.35,.95);
      moonDirection.set(.46,THREE.MathUtils.lerp(-.08,.34,rise),-.82).normalize();
      return moonRaycaster.ray.direction.dot(moonDirection)>=.9972;
    }
    renderer.domElement.addEventListener("pointerdown",event=>{
      if(event.button===0) moonPointerDown=[event.clientX,event.clientY,isMoonClick(event)];
    });
    renderer.domElement.addEventListener("pointercancel",()=>{ moonPointerDown=null; });
    renderer.domElement.addEventListener("pointerup",event=>{
      const click=moonPointerDown && moonPointerDown[2] &&
        Math.hypot(event.clientX-moonPointerDown[0],event.clientY-moonPointerDown[1])<7 && isMoonClick(event);
      moonPointerDown=null;
      if(!click) return;
      if(window.parent!==window && new URLSearchParams(location.search).get("combined")==="1") {
        window.parent.postMessage({type:"newyear:navigate",page:"bouquet"},"*");
      } else location.href="bouquet.html";
    });

    // Two occasional comets travel along different arcs in the distant sky.
    const cometGlowCanvas = document.createElement("canvas");
    cometGlowCanvas.width = cometGlowCanvas.height = 64;
    const cometGlowCtx = cometGlowCanvas.getContext("2d");
    const cometGlow = cometGlowCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
    cometGlow.addColorStop(0, "rgba(255,255,255,1)");
    cometGlow.addColorStop(0.12, "rgba(255,255,255,1)");
    cometGlow.addColorStop(0.38, "rgba(255,255,255,0.4)");
    cometGlow.addColorStop(1, "rgba(255,255,255,0)");
    cometGlowCtx.fillStyle = cometGlow;
    cometGlowCtx.fillRect(0, 0, 64, 64);
    const cometGlowTexture = new THREE.CanvasTexture(cometGlowCanvas);
    const cometSegments = 28, cometColumns = 5;
    const cometCross = [-1, -0.42, 0, 0.42, 1];
    const cometAlpha = [0, 0.42, 1, 0.42, 0];
    const comets = [];
    function makeComet(delay) {
      const geometry = new THREE.BufferGeometry();
      const count = (cometSegments + 1) * cometColumns;
      geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 4), 4));
      const indices = [];
      for (let j = 0; j < cometSegments; j++) {
        for (let k = 0; k < cometColumns - 1; k++) {
          const a = j * cometColumns + k, b = a + cometColumns;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
      geometry.setIndex(indices);
      const tail = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
        vertexColors: true, transparent: true, blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, depthWrite: false, fog: false
      }));
      tail.frustumCulled = false;
      tail.visible = false;
      scene.add(tail);
      const head = new THREE.Sprite(new THREE.SpriteMaterial({
        map: cometGlowTexture, transparent: true, blending: THREE.AdditiveBlending,
        depthWrite: false, fog: false
      }));
      head.visible = false;
      scene.add(head);
      comets.push({ tail, head, nextAt: performance.now() * 0.001 + delay, active: false,
        start: new THREE.Vector3(), tangent: new THREE.Vector3(), color: new THREE.Color() });
    }
    makeComet(2 + Math.random() * 3);
    makeComet(8 + Math.random() * 5);
    const cometPoint = new THREE.Vector3(), cometSide = new THREE.Vector3();
    const cometView = new THREE.Vector3(), cometDir = new THREE.Vector3(), cometLook = new THREE.Vector3();
    function updateComets(time, night) {
      const visibility = THREE.MathUtils.smoothstep(night, 0.16, 0.62);
      for (const comet of comets) {
        if (!comet.active && time >= comet.nextAt && visibility > 0.03) {
          camera.getWorldDirection(cometLook);
          const azimuth = Math.random() < 0.75
            ? Math.atan2(cometLook.z, cometLook.x) + (Math.random() - 0.5) * 1.3
            : Math.random() * Math.PI * 2;
          const elevation = 0.20 + Math.random() * 0.40;
          comet.start.set(Math.cos(azimuth) * Math.cos(elevation), Math.sin(elevation),
            Math.sin(azimuth) * Math.cos(elevation));
          comet.tangent.set(-Math.sin(azimuth), (Math.random() - 0.5) * 0.36, Math.cos(azimuth));
          comet.tangent.addScaledVector(comet.start, -comet.tangent.dot(comet.start)).normalize();
          if (Math.random() < 0.5) comet.tangent.negate();
          comet.color.setHex(Math.random() < 0.7 ? 0xa5ddff : 0xffdfae);
          comet.started = time;
          comet.duration = 3.2 + Math.random() * 2.1;
          comet.arc = 0.45 + Math.random() * 0.38;
          comet.tailArc = 0.11 + Math.random() * 0.08;
          comet.active = true;
        }
        const progress = comet.active ? (time - comet.started) / comet.duration : 0;
        if (comet.active && progress >= 1) {
          comet.active = false;
          comet.nextAt = time + 7 + Math.random() * 12;
        }
        comet.tail.visible = comet.head.visible = comet.active && visibility > 0.01;
        if (!comet.tail.visible) continue;
        const fade = Math.min(1, progress / 0.18, (1 - progress) / 0.28);
        const opacity = visibility * fade;
        const angle = (progress - 0.5) * comet.arc;
        const position = comet.tail.geometry.attributes.position;
        const color = comet.tail.geometry.attributes.color;
        for (let j = 0; j <= cometSegments; j++) {
          const t = j / cometSegments;
          const a = angle - t * comet.tailArc;
          cometPoint.copy(comet.start).multiplyScalar(Math.cos(a))
            .addScaledVector(comet.tangent, Math.sin(a)).multiplyScalar(85);
          cometPoint.add(camera.position);
          cometDir.copy(comet.start).multiplyScalar(-Math.sin(a))
            .addScaledVector(comet.tangent, Math.cos(a));
          cometView.copy(camera.position).sub(cometPoint).normalize();
          cometSide.crossVectors(cometDir, cometView).normalize();
          const width = (0.48 * (1 - t) + 0.015) * (1 - 0.5 * t);
          for (let k = 0; k < cometColumns; k++) {
            const index = j * cometColumns + k;
            const offset = cometCross[k] * width;
            position.setXYZ(index, cometPoint.x + cometSide.x * offset,
              cometPoint.y + cometSide.y * offset, cometPoint.z + cometSide.z * offset);
            color.setXYZW(index, comet.color.r, comet.color.g, comet.color.b,
              opacity * cometAlpha[k] * Math.pow(1 - t, 1.7));
          }
          if (j === 0) comet.head.position.copy(cometPoint);
        }
        position.needsUpdate = color.needsUpdate = true;
        comet.head.material.color.copy(comet.color);
        comet.head.material.opacity = opacity;
        comet.head.scale.setScalar(1.8 * (0.75 + 0.25 * fade));
      }
    }

    scene.fog = new THREE.FogExp2(0x3a283c, 0.012);

    // ===== 2. Lighting =====
    const hemiLight = new THREE.HemisphereLight(0xffd7b5, 0x1a301c, 1.15);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffb578, 1.8);
    sunLight.position.set(16, 12, -20);
    scene.add(sunLight);

    const moonLight = new THREE.DirectionalLight(0xa4c2ff, 0.0);
    moonLight.position.set(-10, 18, -14);
    scene.add(moonLight);

    const landscape = createInfiniteLandscape(THREE, scene);
    addGardenRover(THREE, scene);
    addGardenTrail(THREE, scene);
    addRidgeModel(THREE, scene);
    const updateBuddha = addBuddhaStatues(THREE, scene);
    addGardenSpaceship(THREE, scene);
    const wildlife = new THREE.Group();
    wildlife.position.y = terrainHeight(0, -2.5);
    scene.add(wildlife);

    // ===== 5. Fireflies Writing Hearts & "for you" in the Night Sky =====
    function sampleSkyTargets(message) {
      const targets = [];

      // Sample cursive text onto offscreen canvas
      const off = document.createElement("canvas");
      off.width = 520;
      off.height = 170;
      const octx = off.getContext("2d");
      octx.fillStyle = "#fff";
      octx.font = "110px 'Great Vibes', 'Cormorant Garamond', cursive";
      octx.textAlign = "center";
      octx.textBaseline = "middle";
      octx.fillText(message, 260, 88);
      const data = octx.getImageData(0, 0, 520, 170).data;

      for (let y = 0; y < 170; y += 5) {
        for (let x = 0; x < 520; x += 5) {
          if (data[(y * 520 + x) * 4 + 3] > 115) {
            targets.push({
              x: (x - 260) * 0.022,
              y: 3.45 + (88 - y) * 0.022,
              z: -2.2 + (Math.random() - 0.5) * 0.35,
              color: new THREE.Color(0xfff0c2)
            });
          }
        }
      }

      // Add 3 floating firefly hearts around the text
      const heartOffsets = [
        { cx: -4.2, cy: 4.5, cz: -2.8, sc: 0.055 },
        { cx: 4.1, cy: 4.4, cz: -2.6, sc: 0.052 },
        { cx: 0.0, cy: 5.2, cz: -3.2, sc: 0.045 }
      ];
      heartOffsets.forEach((ho) => {
        for (let i = 0; i < 42; i++) {
          const t = (i / 42) * Math.PI * 2;
          const hx = 16 * Math.pow(Math.sin(t), 3) * ho.sc;
          const hy = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * ho.sc;
          targets.push({
            x: ho.cx + hx,
            y: ho.cy + hy,
            z: ho.cz,
            color: new THREE.Color(0xffb5d8)
          });
        }
      });

      return targets;
    }

    const skyTargets = sampleSkyTargets(cfg.gardenSkyMessage || "for you");
    const FIREFLY_COUNT = Math.max(420, skyTargets.length);

    const ffPositions = new Float32Array(FIREFLY_COUNT * 3);
    const ffColors = new Float32Array(FIREFLY_COUNT * 3);
    const ffSeeds = new Float32Array(FIREFLY_COUNT * 3);

    for (let i = 0; i < FIREFLY_COUNT; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 1 + Math.random() * 11;
      ffPositions[i * 3] = Math.cos(ang) * rad;
      ffPositions[i * 3 + 1] = 0.6 + Math.random() * 4.5;
      ffPositions[i * 3 + 2] = Math.sin(ang) * rad;

      const tgt = skyTargets[i % skyTargets.length];
      ffColors[i * 3] = tgt.color.r;
      ffColors[i * 3 + 1] = tgt.color.g;
      ffColors[i * 3 + 2] = tgt.color.b;

      ffSeeds[i * 3] = Math.random() * 10;
      ffSeeds[i * 3 + 1] = Math.random() * 10;
      ffSeeds[i * 3 + 2] = Math.random() * 10;
    }

    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute("position", new THREE.BufferAttribute(ffPositions, 3));
    ffGeo.setAttribute("color", new THREE.BufferAttribute(ffColors, 3));

    const ffMat = new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const fireflies = new THREE.Points(ffGeo, ffMat);
    wildlife.add(fireflies);

    // Individual fireflies drift between locations and blink on prime intervals.
    const glowCanvas = document.createElement("canvas");
    glowCanvas.width = glowCanvas.height = 64;
    const glowCtx = glowCanvas.getContext("2d");
    const glowGradient = glowCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glowGradient.addColorStop(0, "rgba(255,255,255,1)");
    glowGradient.addColorStop(0.24, "rgba(255,255,255,1)");
    glowGradient.addColorStop(0.46, "rgba(255,255,255,0.46)");
    glowGradient.addColorStop(1, "rgba(255,255,255,0)");
    glowCtx.fillStyle = glowGradient;
    glowCtx.fillRect(0, 0, 64, 64);
    const glowTexture = new THREE.CanvasTexture(glowCanvas);
    ffMat.map = glowTexture;
    ffMat.size = 0.10;
    ffMat.needsUpdate = true;

    // A separate, steady layer keeps the finished message readable after
    // the drifting fireflies have formed it.
    const signGeo = new THREE.BufferGeometry();
    const signPositions = new Float32Array(skyTargets.length * 3);
    const signColors = new Float32Array(skyTargets.length * 3);
    skyTargets.forEach((target, i) => {
      signPositions.set([target.x, target.y, target.z], i * 3);
      const heart = target.color.g < .6;
      signColors.set(heart ? [2.2, .38, .92] :
        [target.color.r * 2.2, target.color.g * 2.0, target.color.b * 1.5], i * 3);
    });
    signGeo.setAttribute("position", new THREE.BufferAttribute(signPositions, 3));
    signGeo.setAttribute("color", new THREE.BufferAttribute(signColors, 3));
    function signLight(size) {
      return new THREE.PointsMaterial({
        size, map: glowTexture, vertexColors: true, transparent: true,
        opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
      });
    }
    const signCore = signLight(.24);
    const signHalo = signLight(.62);
    wildlife.add(new THREE.Points(signGeo, signCore), new THREE.Points(signGeo, signHalo));
    const driftingFireflies = [];
    const primes = [3, 5, 7, 11, 13, 17];
    for (let i = 0; i < 10; i++) {
      const material = new THREE.SpriteMaterial({
        map: glowTexture, transparent: true, blending: THREE.AdditiveBlending,
        depthWrite: false, opacity: 0
      });
      const sprite = new THREE.Sprite(material);
      const start = new THREE.Vector3((Math.random() - 0.5) * 14, 0.8 + Math.random() * 3.8, (Math.random() - 0.5) * 14);
      sprite.position.copy(start);
      sprite.scale.setScalar(0.28 + Math.random() * 0.18);
      wildlife.add(sprite);
      driftingFireflies.push({ sprite, from: start.clone(), to: start.clone(),
        prime: primes[i % primes.length], nextMove: 1 + Math.random() * 5,
        moveStart: 0, blinkOffset: Math.random() * 17 });
    }

    // ===== 6. Journey Timeline & Animation Loop =====
    let journeyTime = 0;
    let manualNight = null;

    const slider = document.getElementById("timeSlider");
    let dayTime=0, timePaused=false;
    const timeToggle=document.getElementById("timeToggle");
    const pauseTimeIcon=timeToggle.innerHTML;
    const playTimeIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4.8c0-.8.9-1.3 1.6-.8l11 7.2c.6.4.6 1.2 0 1.6L9.6 20c-.7.5-1.6 0-1.6-.8z"/></svg>';
    function updateTimeToggle() {
      timeToggle.innerHTML=timePaused ? playTimeIcon : pauseTimeIcon;
      timeToggle.setAttribute("aria-label",timePaused ? "Play time" : "Pause time");
      timeToggle.setAttribute("aria-pressed",String(timePaused));
    }
    timeToggle.addEventListener("click",()=>{
      timePaused=!timePaused;
      updateTimeToggle();
    });
    const clockEl = document.getElementById("gardenClock");
    const povEl = document.getElementById("gardenPov");

    slider.addEventListener("input", () => {
      manualNight = parseFloat(slider.value);
      dayTime=4.5+manualNight*14.5;
    });

    document.getElementById("replayGardenBtn").addEventListener("click", () => {
      journeyTime = 0;
      setAutoWalk(false); trailComplete=false; approachPoint=null; routeIndex=0;
      dayTime=0; timePaused=false; updateTimeToggle();
      manualNight = null;
      camera.position.set(0, initialY, initialZ);
      controls.reset();
      travelOffset.set(0, 0, 0);
      wildlife.position.set(0, terrainHeight(0, -2.5), 0);
      slider.value = "0";
      povEl.classList.remove("hidden");
    });

    function easeOutCubic(x) {
      return 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
    }

    function formatClock(nightVal) {
      // 18:45 -> 21:05
      const totalMins = Math.round(18 * 60 + 45 + nightVal * 140);
      const hh = Math.floor(totalMins / 60);
      const mm = totalMins % 60;
      const icon = nightVal < 0.45 ? "☀" : "☾";
      return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")} ${icon}`;
    }

    const keys = new Set();
    let autoTravel = false, forwardHeld = false;
    let routeIndex=0, approachPoint=null, trailComplete=false;
    const travelToggle = document.getElementById("travelToggle");
    const forwardButton = document.getElementById("stepForward");
    function setAutoWalk(enabled) {
      autoTravel=enabled;
      travelToggle.textContent=enabled ? "Ⅱ Auto Walk" : "▶ Auto Walk";
      travelToggle.setAttribute("aria-pressed",String(enabled));
    }
    function joinTrail() {
      let best=Infinity;
      for(let i=0;i<trailPoints.length-1;i++) {
        const [x,z]=trailPoints[i], [nx,nz]=trailPoints[i+1];
        const dx=nx-x,dz=nz-z;
        const t=Math.max(0,Math.min(1,((camera.position.x-x)*dx+(camera.position.z-z)*dz)/(dx*dx+dz*dz)));
        const px=x+t*dx,pz=z+t*dz;
        const distance=(camera.position.x-px)**2+(camera.position.z-pz)**2;
        if(distance<best) { best=distance; approachPoint=[px,pz]; routeIndex=i+1; }
      }
    }
    travelToggle.addEventListener("click", () => {
      if(!autoTravel && !trailComplete) joinTrail();
      setAutoWalk(!autoTravel);
    });
    travelToggle.setAttribute("aria-pressed", "false");
    forwardButton.addEventListener("pointerdown", e => { forwardHeld = true; forwardButton.setPointerCapture(e.pointerId); });
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) forwardButton.addEventListener(event, () => { forwardHeld = false; });
    window.addEventListener("keydown", e => {
      if (/^(TEXTAREA|SELECT)$/.test(e.target.tagName) || (e.target.tagName === "INPUT" && e.target.type !== "range")) return;
      if (e.target.type === "range" && e.code.startsWith("Arrow")) return;
      if (["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code)) { keys.add(e.code); e.preventDefault(); }
    });
    window.addEventListener("keyup", e => keys.delete(e.code));
    window.addEventListener("blur", () => { keys.clear(); forwardHeld = false; });
    const travelDir = new THREE.Vector3(), travelRight = new THREE.Vector3(), travelDelta = new THREE.Vector3();
    const travelOffset = new THREE.Vector3();
    function moveThroughGarden(dt) {
      camera.getWorldDirection(travelDir); travelDir.y = 0; travelDir.normalize();
      travelRight.set(-travelDir.z, 0, travelDir.x);
      const f = (keys.has("KeyW") || keys.has("ArrowUp") || forwardHeld ? 1 : 0)
        - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
      const r = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0)
        - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);
      if((f || r) && autoTravel) setAutoWalk(false);
      travelDelta.copy(travelDir).multiplyScalar(f).addScaledVector(travelRight,r);
      if(autoTravel && !trailComplete) {
        let target=approachPoint || trailPoints[routeIndex];
        while(target && Math.hypot(target[0]-camera.position.x,target[1]-camera.position.z)<.22) {
          if(approachPoint) approachPoint=null;
          else routeIndex++;
          target=approachPoint || trailPoints[routeIndex];
        }
        if(!target) {
          trailComplete=true;
          setAutoWalk(false);
          travelDelta.set(0,0,0);
        }
        else {
          const dx=target[0]-camera.position.x,dz=target[1]-camera.position.z;
          const distance=Math.hypot(dx,dz);
          const step=Math.min(distance,2.25*Math.min(dt,.1));
          travelDelta.set(dx/distance*step,0,dz/distance*step);
        }
      }
      else {
        if(autoTravel && trailComplete) travelDelta.copy(travelDir).multiplyScalar(.45);
        if (travelDelta.lengthSq() > 1) travelDelta.normalize();
        travelDelta.multiplyScalar(Math.min(dt, 0.1) * 5);
      }
      // Small steps prevent crossing an obstacle during a slow frame.
      const steps=Math.max(1,Math.ceil(Math.hypot(travelDelta.x,travelDelta.z)/.12));
      const sx=travelDelta.x/steps, sz=travelDelta.z/steps;
      const oldX=camera.position.x, oldZ=camera.position.z;
      for(let i=0;i<steps;i++) {
        if(!gardenBlocked(camera.position.x+sx,camera.position.z)) camera.position.x+=sx;
        if(!gardenBlocked(camera.position.x,camera.position.z+sz)) camera.position.z+=sz;
      }
      travelDelta.x=camera.position.x-oldX;
      travelDelta.z=camera.position.z-oldZ;
      camera.position.x=oldX;
      camera.position.z=oldZ;
      const oldH = terrainHeight(camera.position.x, camera.position.z);
      const newH = terrainHeight(camera.position.x + travelDelta.x, camera.position.z + travelDelta.z);
      travelDelta.y = newH - oldH;
      camera.position.add(travelDelta);
      travelOffset.add(travelDelta);
    }

    let last = performance.now();
    const autoLook=new THREE.Vector3();
    function animate(now) {
      requestAnimationFrame(animate);
      const dt = Math.max(0, (now - last) * 0.001);
      last = now;
      updateBuddha(Math.min(dt, .1));
      const sec = now * 0.001;

      journeyTime += dt;
      if(!timePaused) dayTime+=dt;
      const uNight=Math.min(1,Math.max(0,(dayTime-4.5)/14.5));
      slider.value=uNight.toFixed(3);

      clockEl.textContent = formatClock(uNight);

      if (journeyTime > 5.0) {
        povEl.classList.add("hidden");
      }

      moveThroughGarden(dt);
      controls.update();
      camera.position.y = terrainHeight(camera.position.x, camera.position.z) + eyeHeight;
      if(autoTravel && !trailComplete) {
        const ahead=approachPoint || trailPoints[Math.min(routeIndex+4,trailPoints.length-1)];
        if(routeIndex>=trailPoints.length-5) autoLook.set(BUDDHA_X,terrainHeight(BUDDHA_X,BUDDHA_Z)+1.5,BUDDHA_Z);
        else autoLook.set(ahead[0],terrainHeight(ahead[0],ahead[1])+eyeHeight,ahead[1]);
        controls.lookToward(autoLook,dt);
      }
      skyMesh.position.copy(camera.position);
      landscape.update(camera.position.x, camera.position.z, sec, uNight);

      // Update sky, fog & lighting
      skyUniforms.uNight.value = uNight;
      skyUniforms.uTime.value = sec;
      updateComets(sec, uNight);

      const dayFog = new THREE.Color(0x884c56);
      const nightFog = new THREE.Color(0x090b1b);
      scene.fog.color.copy(dayFog).lerp(nightFog, uNight);

      sunLight.intensity = Math.max(0.05, (1.0 - uNight) * 1.85);
      moonLight.intensity = uNight * 1.05;
      hemiLight.intensity = 1.3 - uNight * 0.48;

      // Fireflies appear in dusk/night and converge to "for you" + hearts
      const ffAppear = Math.min(1, Math.max(0, (uNight - 0.32) / 0.35));
      const formFactor = manualNight !== null
        ? Math.min(1, Math.max(0, (uNight - 0.65) / 0.3))
        : Math.min(1, Math.max(0, (journeyTime - 15.0) / 5.0));

      const signGlow = THREE.MathUtils.smoothstep(formFactor, .68, 1);
      signCore.opacity = signGlow;
      signHalo.opacity = signGlow * .42;
      ffMat.opacity = ffAppear * (1 - signGlow) * (0.78 + 0.2 * Math.sin(sec * 3));
      for (let i = 0; i < driftingFireflies.length; i++) {
        const fly = driftingFireflies[i];
        if (journeyTime >= fly.nextMove) {
          fly.from.copy(fly.sprite.position);
          fly.to.set((Math.random() - 0.5) * 14, 0.8 + Math.random() * 3.8, (Math.random() - 0.5) * 14);
          fly.moveStart = journeyTime;
          fly.nextMove = journeyTime + fly.prime + Math.random() * 5;
        }
        const move = Math.min(1, Math.max(0, (journeyTime - fly.moveStart) / 2.5));
        fly.sprite.position.lerpVectors(fly.from, fly.to, move * move * (3 - 2 * move));
        fly.sprite.position.y += Math.sin(sec * 1.5 + i) * 0.12;
        const blink = (journeyTime + fly.blinkOffset) % fly.prime;
        const pulse = blink < 0.35 ? Math.abs(blink / 0.175 - 1) : 1;
        fly.sprite.material.opacity = ffAppear * pulse;
      }
      const posAttr = ffGeo.attributes.position;
      for (let i = 0; i < FIREFLY_COUNT; i++) {
        const tgt = skyTargets[i % skyTargets.length];
        const s0 = ffSeeds[i * 3];
        const s1 = ffSeeds[i * 3 + 1];
        const s2 = ffSeeds[i * 3 + 2];

        const wanderX = Math.sin(sec * 0.85 + s0) * 5.2 + Math.cos(sec * 0.4 + s1) * 2.5;
        const wanderY = 1.6 + Math.sin(sec * 0.7 + s1) * 1.2 + Math.cos(sec * 0.5 + s2) * 0.8;
        const wanderZ = Math.cos(sec * 0.8 + s2) * 5.2;

        const curl = (1 - formFactor) * 0.85 + 0.035;
        const px = THREE.MathUtils.lerp(wanderX, tgt.x + Math.sin(sec * 2.1 + s0) * curl, formFactor);
        const py = THREE.MathUtils.lerp(wanderY, tgt.y + Math.cos(sec * 2.3 + s1) * curl, formFactor);
        const pz = THREE.MathUtils.lerp(wanderZ, tgt.z + Math.sin(sec * 1.9 + s2) * curl, formFactor);

        posAttr.setXYZ(i, px, py, pz);
      }
      posAttr.needsUpdate = true;

      renderer.render(scene, camera);
    }

    window.addEventListener("resize", () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    requestAnimationFrame(animate);

})().catch(error => { console.error(error); const el = document.createElement("div"); el.textContent = "The garden could not start. Please enable WebGL and refresh."; el.style.cssText = "position:fixed;top:35%;left:10%;width:80%;padding:20px;background:#211827;color:white;z-index:100;text-align:center"; document.body.append(el); });
