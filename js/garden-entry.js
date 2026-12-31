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

        // ===== Physical Sky Scattering (al-ro/volumetrics) =====
        const float PI = 3.14159265;
        const float PLANET_RADIUS = 6371e3;
        const float ATMO_RADIUS = 6471e3;
        const float SCALE_HEIGHT = 8000.0;
        const vec3 RAYLEIGH_COEFF = vec3(5.802, 13.558, 33.1) * 1e-6;
        const vec3 OZONE_COEFF = vec3(0.650, 1.881, 0.085) * 3e-6;
        const vec3 ATMO_SIGMA_S = RAYLEIGH_COEFF;
        const vec3 ATMO_SIGMA_T = RAYLEIGH_COEFF + OZONE_COEFF;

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

        float fbmCloud(vec2 p) {
          float n = 0.54 * cloudNoise(p);
          n += 0.27 * cloudNoise(p * 2.07 + 13.4);
          n += 0.13 * cloudNoise(p * 4.13 - 8.2);
          n += 0.06 * cloudNoise(p * 8.19 + 4.7);
          return n;
        }

        float cloudDensity(vec2 p, float layer) {
          float base = fbmCloud(p);
          float detail = cloudNoise(p * 5.2 - vec2(uTime * 0.03, uTime * 0.015));
          float profile = sin(layer * PI);
          float d = max(0.0, base - mix(0.66, 0.42, profile)) * profile;
          return max(0.0, d - detail * 0.11) * 1.45;
        }

        float RayleighPhase(float cosTheta) {
          return (3.0 / (16.0 * PI)) * (1.0 + cosTheta * cosTheta);
        }

        float HenyeyGreenstein(float g, float cosTheta) {
          return (1.0 / (4.0 * PI)) * ((1.0 - g * g) / pow(max(0.001, 1.0 + g * g - 2.0 * g * cosTheta), 1.5));
        }

        vec3 multipleOctavesCloud(float density, float cosTheta, vec3 sigmaT) {
          vec3 radiance = vec3(0.0);
          float a = 1.0, b = 1.0, c = 1.0;
          for (int i = 0; i < 4; i++) {
            float phase = mix(HenyeyGreenstein(-0.1 * c, cosTheta), HenyeyGreenstein(0.3 * c, cosTheta), 0.7);
            radiance += b * phase * exp(-sigmaT * density * a);
            a *= 0.22;
            b *= 0.52;
            c *= 0.5;
          }
          return radiance;
        }

        vec2 sphereIntersect(vec3 start, vec3 dir, float radius) {
          float a = dot(dir, dir);
          float b = 2.0 * dot(dir, start);
          float c = dot(start, start) - (radius * radius);
          float d = (b * b) - 4.0 * a * c;
          if (d < 0.0) return vec2(1e5, -1e5);
          return vec2((-b - sqrt(d)) / (2.0 * a), (-b + sqrt(d)) / (2.0 * a));
        }

        float getAtmoLightDensity(vec3 org, vec3 sunDir) {
          float stepL = sphereIntersect(org, sunDir, ATMO_RADIUS).y / 6.0;
          float densityLight = 0.0;
          for (int j = 0; j < 6; j++) {
            float hL = max(0.0, length(org + sunDir * (float(j) + 0.5) * stepL) - PLANET_RADIUS);
            densityLight += exp(-hL / SCALE_HEIGHT);
          }
          return densityLight * stepL;
        }

        vec3 ACESFilm(vec3 x) {
          return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
        }

        vec3 raymarchAtmosphere(vec3 rayDir, vec3 sunDir, vec3 sunColor, float sunStrength) {
          vec3 camPos = vec3(0.0, PLANET_RADIUS + 40.0, 0.0);
          float end = sphereIntersect(camPos, rayDir, ATMO_RADIUS).y;
          float stepS = end / 10.0;
          vec3 samplePoint = camPos;
          vec3 totalTransmittance = vec3(1.0);
          vec3 radiance = vec3(0.0);
          float cosTheta = dot(rayDir, sunDir);
          float phase = RayleighPhase(cosTheta);

          for (int i = 0; i < 10; i++) {
            samplePoint += stepS * rayDir;
            float height = max(0.0, length(samplePoint) - PLANET_RADIUS);
            float density = exp(-height / SCALE_HEIGHT);
            vec2 lightPlanet = sphereIntersect(samplePoint, sunDir, PLANET_RADIUS * 0.96);
            bool occluded = (lightPlanet.x <= lightPlanet.y) && lightPlanet.x > 0.0;
            vec3 inscatter = vec3(0.0);
            if (!occluded) {
              inscatter = sunStrength * sunColor * exp(-ATMO_SIGMA_T * getAtmoLightDensity(samplePoint, sunDir));
            }
            totalTransmittance *= exp(-ATMO_SIGMA_T * density * stepS);
            radiance += totalTransmittance * ATMO_SIGMA_S * density * phase * inscatter * stepS;
          }
          return radiance;
        }

        void main() {
          vec3 rayDir = normalize(vDir);
          float h = clamp(rayDir.y, 0.0, 1.0);

          // Sun dips from golden sunset across dusk into midnight
          float sunElev = mix(0.075, -0.18, smoothstep(0.0, 0.85, uNight));
          vec3 sunDir = normalize(vec3(-0.55, sunElev, -0.82));
          vec3 sunColor = mix(vec3(1.0, 0.78, 0.56), vec3(0.95, 0.42, 0.36), smoothstep(0.0, 0.55, uNight));
          float sunStrength = mix(22.0, 5.0, smoothstep(0.0, 0.8, uNight));

          vec3 atmoRaw = raymarchAtmosphere(vec3(rayDir.x, max(rayDir.y, 0.015), rayDir.z), sunDir, sunColor, sunStrength);
          vec3 atmoSky = pow(ACESFilm(atmoRaw * 1.15), vec3(1.0 / 2.2));

          // Blend physical atmosphere smoothly with romantic rose dusk & deep starry night
          vec3 roseDusk = mix(vec3(0.76, 0.36, 0.46), vec3(0.12, 0.10, 0.25), pow(h, 0.55));
          vec3 nightSky = mix(vec3(0.07, 0.09, 0.20), vec3(0.018, 0.024, 0.068), pow(h, 0.55));
          vec3 sky = mix(atmoSky, roseDusk, smoothstep(0.18, 0.55, uNight) * (1.0 - smoothstep(0.55, 0.92, uNight)) * 0.58);
          sky = mix(sky, nightSky, smoothstep(0.45, 0.94, uNight));

          // Solar glow near setting sun
          float sunDot = dot(rayDir, sunDir);
          sky += sunColor * smoothstep(0.996, 0.9997, sunDot) * (1.0 - smoothstep(0.18, 0.52, uNight)) * 1.6;

          // Stars appear as night deepens
          vec2 starUV = floor(rayDir.xz / max(0.15, rayDir.y + 0.25) * 140.0);
          float starSeed = hash(starUV);
          float starMask = step(0.992, starSeed) * smoothstep(0.04, 0.35, h) * smoothstep(0.35, 0.85, uNight);
          float twinkle = 0.6 + 0.4 * sin(uTime * 2.5 + starSeed * 60.0);
          sky += vec3(1.0, 0.96, 0.90) * starMask * twinkle * 1.4;

          // Rising Moon
          vec3 moonDir = normalize(vec3(0.46, mix(-0.08, 0.34, smoothstep(0.35, 0.95, uNight)), -0.82));
          float mDot = dot(rayDir, moonDir);
          float moonDisc = smoothstep(0.9972, 0.9982, mDot);
          float moonHalo = pow(max(0.0, mDot), 48.0) * 0.48;
          float moonVis = smoothstep(0.32, 0.72, uNight);
          sky += (vec3(1.0, 0.97, 0.90) * moonDisc * 1.4 + vec3(0.75, 0.82, 1.0) * moonHalo) * moonVis;

          // Volumetric Clouds with Henyey-Greenstein & Multi-Octave Scattering (al-ro/volumetrics)
          float cloudVisibility = smoothstep(0.08, 0.28, h);
          if (cloudVisibility > 0.0) {
            vec2 plane = rayDir.xz / max(h, 0.12) * 1.55;
            plane += vec2(uTime * 0.012, uTime * 0.004);
            vec3 lightDir2D = mix(sunDir, moonDir, smoothstep(0.38, 0.75, uNight));
            float cosLight = dot(rayDir, lightDir2D);
            vec3 cloudLightCol = mix(vec3(1.0, 0.78, 0.58), vec3(0.54, 0.66, 0.94), uNight);
            vec3 ambientCloud = mix(vec3(0.44, 0.32, 0.42), vec3(0.09, 0.12, 0.22), uNight);
            vec3 cloudSigmaT = vec3(0.85, 0.88, 0.95);

            float transmission = 1.0;
            vec3 scattered = vec3(0.0);
            for (int j = 0; j < 12; j++) {
              float layer = (float(j) + 0.5) / 12.0;
              vec2 samplePoint = plane * (0.85 + layer * 0.30) + vec2(layer * 0.34, layer * 0.17);
              float density = cloudDensity(samplePoint, layer);
              if (density > 0.002) {
                // Light ray self-shadowing step toward sun/moon
                float lightDepth = 0.0;
                for (int ls = 1; ls <= 3; ls++) {
                  float lLayer = min(0.98, layer + float(ls) * 0.14);
                  vec2 lSample = samplePoint + lightDir2D.xz * float(ls) * 0.11;
                  lightDepth += cloudDensity(lSample, lLayer) * 0.35;
                }
                vec3 multiLit = multipleOctavesCloud(lightDepth, cosLight, cloudSigmaT);
                vec3 stepLit = cloudLightCol * multiLit * 2.4 + ambientCloud * mix(0.6, 1.1, layer);
                float alpha = 1.0 - exp(-density * 0.75);
                scattered += transmission * alpha * stepLit;
                transmission *= 1.0 - alpha;
                if (transmission < 0.02) break;
              }
            }
            sky = mix(sky, sky * transmission + scattered, cloudVisibility * mix(0.88, 0.54, uNight));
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
    for (let i = 0; i < 16; i++) {
      const material = new THREE.SpriteMaterial({
        map: glowTexture, transparent: true, blending: THREE.AdditiveBlending,
        color: i % 3 === 0 ? 0xffd800 : 0xfeff9c,
        depthWrite: false, opacity: 0
      });
      const sprite = new THREE.Sprite(material);
      const start = new THREE.Vector3((Math.random() - 0.5) * 16, 0.7 + Math.random() * 4.2, (Math.random() - 0.5) * 16);
      sprite.position.copy(start);
      sprite.scale.setScalar(0.28 + Math.random() * 0.18);
      wildlife.add(sprite);
      driftingFireflies.push({ sprite, from: start.clone(), to: start.clone(),
        prime: primes[i % primes.length], nextMove: 1 + Math.random() * 5,
        moveStart: 0, blinkOffset: Math.random() * 17, doubleBlink: i % 2 === 0 });
    }

    // ===== Prime-Timed Blooming Glowing Flowers (from flowers-fireflies gist) =====
    const GIST_FLOWER_STYLES = {
      3:  { colors: [0xff7eb9, 0xff5c9f], petals: 5, size: 0.24, center: 0xffea00 },
      5:  { colors: [0x7afcff, 0x00d8ff], petals: 6, size: 0.22, center: 0xffcc00 },
      7:  { colors: [0xfeff9c, 0xffd800], petals: 8, size: 0.28, center: 0xff9900 },
      11: { colors: [0xff9a3c, 0xff6e00], petals: 5, size: 0.26, center: 0xffe066 },
      13: { colors: [0xff65a3, 0xff006e], petals: 7, size: 0.21, center: 0xffe600 },
      17: { colors: [0xe2a9ff, 0xc840ff], petals: 6, size: 0.29, center: 0xffdf00 }
    };
    const gistPetalGeo = new THREE.SphereGeometry(0.14, 8, 6);
    gistPetalGeo.scale(0.58, 1.35, 0.22);
    gistPetalGeo.translate(0, 0.14, 0);
    const gistStemGeo = new THREE.CylinderGeometry(0.012, 0.018, 1, 5);
    gistStemGeo.translate(0, 0.5, 0);
    const gistCenterGeo = new THREE.SphereGeometry(0.055, 8, 6);
    const gistStemMat = new THREE.MeshStandardMaterial({ color: 0x4a9e35, roughness: 0.75 });
    const bloomingFlowers = [];

    function spawnGistFlower(ageOffset = 0, nearCam = false) {
      const prime = primes[Math.floor(Math.random() * primes.length)];
      const style = GIST_FLOWER_STYLES[prime];
      const ang = Math.random() * Math.PI * 2;
      const dist = nearCam ? 1.8 + Math.random() * 9.5 : 2.2 + Math.random() * 14.0;
      const baseX = nearCam ? camera.position.x : 0;
      const baseZ = nearCam ? camera.position.z : 3.5;
      const fx = baseX + Math.cos(ang) * dist;
      const fz = baseZ + Math.sin(ang) * dist;
      if (gardenBlocked(fx, fz)) return;
      const fy = terrainHeight(fx, fz);

      const group = new THREE.Group();
      group.position.set(fx, fy, fz);

      const fullH = 0.42 + Math.random() * 0.46;
      const stem = new THREE.Mesh(gistStemGeo, gistStemMat);
      stem.scale.set(1, 0.001, 1);
      group.add(stem);

      const head = new THREE.Group();
      head.position.y = 0;
      const cMat = new THREE.MeshStandardMaterial({
        color: style.center, emissive: style.center, emissiveIntensity: 0.65, roughness: 0.35
      });
      const centerMesh = new THREE.Mesh(gistCenterGeo, cMat);
      centerMesh.scale.setScalar(0.001);
      head.add(centerMesh);

      const pMat = new THREE.MeshStandardMaterial({
        color: style.colors[0], emissive: style.colors[1], emissiveIntensity: 0.35,
        roughness: 0.45, side: THREE.DoubleSide
      });
      const petals = [];
      for (let k = 0; k < style.petals; k++) {
        const p = new THREE.Mesh(gistPetalGeo, pMat);
        const pa = (k / style.petals) * Math.PI * 2;
        p.rotation.y = pa;
        p.rotation.x = 1.18;
        p.scale.setScalar(0.001);
        head.add(p);
        petals.push(p);
      }
      group.add(head);
      scene.add(group);

      bloomingFlowers.push({
        group, stem, head, centerMesh, petals, pMat, cMat,
        fullH, targetScale: style.size / 0.24,
        born: journeyTime - ageOffset,
        swayPhase: Math.random() * Math.PI * 2,
        swayDur: 8 + Math.random() * 5
      });

      if (bloomingFlowers.length > 68) {
        const oldest = bloomingFlowers.shift();
        scene.remove(oldest.group);
        oldest.pMat.dispose();
        oldest.cMat.dispose();
      }
    }

    for (let i = 0; i < 42; i++) {
      spawnGistFlower(2.0 + Math.random() * 2.0, false);
    }
    const primeNextSpawn = primes.map((p) => p * 1.1);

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
        let pulse = 1.0;
        if (blink < 0.35) pulse = Math.abs(blink / 0.175 - 1);
        else if (fly.doubleBlink && blink > 0.45 && blink < 0.72) pulse = Math.abs((blink - 0.45) / 0.135 - 1);
        fly.sprite.material.opacity = ffAppear * pulse;
      }

      // Prime-timed flower growth, blooming & glowing petals
      for (let pi = 0; pi < primes.length; pi++) {
        if (journeyTime >= primeNextSpawn[pi]) {
          spawnGistFlower(0, true);
          primeNextSpawn[pi] = journeyTime + primes[pi] * 1.35;
        }
      }
      for (let bi = 0; bi < bloomingFlowers.length; bi++) {
        const bf = bloomingFlowers[bi];
        const age = Math.max(0, journeyTime - bf.born);
        const stemGrow = Math.min(1, age / 1.15);
        const stemEase = 1 - Math.pow(1 - stemGrow, 2);
        const hNow = Math.max(0.001, bf.fullH * stemEase);
        bf.stem.scale.set(1, hNow, 1);
        bf.head.position.y = hNow;

        const cGrow = Math.min(1, Math.max(0, (age - 0.45) / 0.5));
        bf.centerMesh.scale.setScalar(Math.max(0.001, cGrow * bf.targetScale));
        bf.cMat.emissiveIntensity = 0.45 + uNight * 1.15;
        bf.pMat.emissiveIntensity = 0.22 + uNight * 0.95;

        for (let pk = 0; pk < bf.petals.length; pk++) {
          const pGrow = Math.min(1, Math.max(0, (age - 0.6 - pk * 0.08) / 0.45));
          const pEase = 1 - Math.pow(1 - pGrow, 2);
          bf.petals[pk].scale.setScalar(Math.max(0.001, pEase * bf.targetScale));
        }

        bf.group.rotation.z = Math.sin(sec * (6.283 / bf.swayDur) + bf.swayPhase) * 0.055;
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
