/* =====================================================
   PICOLAB — интерактив
   ===================================================== */
(function () {
  "use strict";

  const prefersReduced = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

  /* ===================== ГОД В ФУТЕРЕ ===================== */
  const yearEl = $("#year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ===================== PAUSE ===================== */
  document.addEventListener("visibilitychange", () => {
    document.body.classList.toggle("is-paused", document.hidden);
  });

  /* ===================== ПАУЗА CSS-АНИМАЦИЙ ВНЕ ЭКРАНА ===================== */
  (function initViewportAnims() {
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) =>
          e.target.classList.toggle("is-offscreen", !e.isIntersecting),
        );
      },
      { threshold: 0.01 },
    );
    // hero и тикер крутят тяжёлые анимации (планета, кольца, бегущая строка)
    // даже когда их не видно — помечаем блоки, чтобы CSS поставил паузу
    $$(".hero, .ticker, .section").forEach((el) => io.observe(el));
  })();

  /* ===================== ЗВЁЗДЫ ===================== */
  (function initStars() {
    const canvas = $("#stars");
    if (!canvas || prefersReduced) return;
    const ctx = canvas.getContext("2d");
    let stars = [];
    let w, h;

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
      const count = Math.min(220, Math.floor((w * h) / 9000));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() * 1.4 + 0.3,
        a: Math.random() * 0.7 + 0.2,
        speed: Math.random() * 0.6 + 0.05,
        tw: Math.random() * Math.PI * 2,
      }));
    }

    let starsRaf = null;
    let starsPageVisible = !document.hidden;
    let starsLast = 0;
    const STARS_STEP = 1000 / 30; // 30 кадров/с достаточно для мерцания звёзд

    function draw(ts = 0) {
      if (ts - starsLast < STARS_STEP) {
        starsRaf = starsPageVisible ? requestAnimationFrame(draw) : null;
        return;
      }
      starsLast = ts;
      starsRaf = null;
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        s.tw += 0.02;
        const alpha = s.a * (0.6 + 0.4 * Math.sin(s.tw));
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${alpha})`;
        ctx.fill();
        s.y += s.speed;
        if (s.y > h) {
          s.y = -2;
          s.x = Math.random() * w;
        }
      }
      if (starsPageVisible) {
        starsRaf = requestAnimationFrame(draw);
      }
    }

    // реагируем на смену вкладки
    document.addEventListener("visibilitychange", () => {
      const visible = !document.hidden;
      if (visible === starsPageVisible) return;
      starsPageVisible = visible;
      if (visible && starsRaf === null) {
        starsRaf = requestAnimationFrame(draw);
      }
    });
    resize();
    window.addEventListener("resize", resize);
    draw();
  })();

  /* ===================== КУРСОРНОЕ СВЕЧЕНИЕ ===================== */
  (function initCursorGlow() {
    const glow = $("#cursorGlow");
    if (!glow || prefersReduced) return;
    let x = window.innerWidth / 2,
      y = window.innerHeight / 2;
    let tx = x,
      ty = y;
    let raf = null;
    let idleTimer = null;

    // двигаем через transform (композитный слой), а не left/top (layout)
    function apply() {
      glow.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    }

    function stop() {
      if (raf !== null) {
        cancelAnimationFrame(raf);
        raf = null;
      }
      glow.classList.add("is-idle");
    }

    function loop() {
      raf = null;
      x += (tx - x) * 0.14;
      y += (ty - y) * 0.14;
      apply();
      if (!document.hidden) raf = requestAnimationFrame(loop);
      else glow.classList.add("is-idle");
    }

    window.addEventListener(
      "pointermove",
      (e) => {
        tx = e.clientX;
        ty = e.clientY;
        glow.classList.remove("is-idle");
        clearTimeout(idleTimer);
        idleTimer = setTimeout(stop, 600); // мышь не двигается — выключаем цикл
        if (raf === null && !document.hidden) raf = requestAnimationFrame(loop);
      },
      { passive: true },
    );

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stop();
      else glow.classList.remove("is-idle");
    });

    apply();
  })();

  /* ===================== ПАРАЛЛАКС ===================== */

  (function parallax() {
    const scene = document.querySelector(".orbit-scene");
    if (!scene) return;
    let raf = null,
      tx = 0,
      ty = 0;

    window.addEventListener(
      "pointermove",
      (e) => {
        const x = e.clientX / window.innerWidth - 0.5;
        const y = e.clientY / window.innerHeight - 0.5;
        tx = x * 8;
        ty = y * 8;
        if (raf) return;
        raf = requestAnimationFrame(() => {
          scene.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
          raf = null;
        });
      },
      { passive: true },
    );
  })();

  /* ===================== ПРОГРЕСС СКРОЛЛА ===================== */
  (function initScrollProgress() {
    const bar = $("#scrollProgress");
    if (!bar) return;
    function update() {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? (window.scrollY / max) * 100 : 0;
      bar.style.width = p + "%";
    }
    window.addEventListener("scroll", update, { passive: true });
    update();
  })();

  /* ===================== ТЕМА ===================== */
  (function initTheme() {
    const root = document.documentElement;
    const btn = $("#themeToggle");
    const icon = $("#themeIcon");
    if (!btn) return;

    const saved = localStorage.getItem("picolab-theme");
    const initial =
      saved ||
      (window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "light"
        : "dark");
    applyTheme(initial);

    btn.addEventListener("click", () => {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      applyTheme(next);
      localStorage.setItem("picolab-theme", next);
    });

    function applyTheme(theme) {
      root.dataset.theme = theme;
      if (icon) icon.textContent = theme === "dark" ? "🌙" : "☀️";
    }
  })();

  /* ===================== ХЕДЕР ПРИ СКРОЛЛЕ ===================== */
  (function initHeaderScroll() {
    const header = $("#header");
    if (!header) return;
    function update() {
      if (window.scrollY > 20) header.classList.add("is-scrolled");
      else header.classList.remove("is-scrolled");
    }
    window.addEventListener("scroll", update, { passive: true });
    update();
  })();

  /* ===================== БУРГЕР-МЕНЮ ===================== */
  (function initBurger() {
    const burger = $("#burger");
    const list = $("#navList");
    if (!burger || !list) return;

    burger.addEventListener("click", () => {
      const open = list.classList.toggle("is-open");
      burger.classList.toggle("is-open", open);
      burger.setAttribute("aria-expanded", String(open));
    });

    list.addEventListener("click", (e) => {
      if (e.target.closest("a")) {
        list.classList.remove("is-open");
        burger.classList.remove("is-open");
        burger.setAttribute("aria-expanded", "false");
      }
    });
  })();

  /* ===================== ПЕЧАТАЮЩИЙСЯ ТЕКСТ ===================== */
  (function initTyped() {
    const el = $("#typed");
    if (!el) return;
    const phrases = [
      "Формат PocketQube: 5×5×5 см, 0.25 кг",
      "Активная магнитная стабилизация",
      "Радиоканал UHF 437 МГц, LoRa™ 2400 бод",
      "Радиоканал UHF 437 МГц, GFSK 4800 бод",
      "Солнечные панели на арсениде галлия",
      "Миссия длительностью 6 месяцев",
    ];

    if (prefersReduced) {
      el.textContent = phrases[0];
      return;
    }

    let pi = 0,
      ci = 0,
      deleting = false;

    function tick() {
      const current = phrases[pi];
      if (!deleting) {
        el.textContent = current.slice(0, ++ci);
        if (ci === current.length) {
          deleting = true;
          return setTimeout(tick, 1800);
        }
        setTimeout(tick, 45 + Math.random() * 40);
      } else {
        el.textContent = current.slice(0, --ci);
        if (ci === 0) {
          deleting = false;
          pi = (pi + 1) % phrases.length;
          return setTimeout(tick, 400);
        }
        setTimeout(tick, 22);
      }
    }
    tick();
  })();

  /* ===================== REVEAL + СЧЁТЧИКИ + ПОЛОСЫ ===================== */
  (function initReveal() {
    const items = $$(".reveal");
    if (!("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14, rootMargin: "0px 0px -40px 0px" },
    );

    items.forEach((el) => io.observe(el));
  })();

  (function initCounters() {
    const nums = $$("[data-count]");
    if (!nums.length) return;

    const runCounter = (el) => {
      const target = parseFloat(el.dataset.count);
      const decimals = (el.dataset.count.split(".")[1] || "").length;
      const duration = 1400;
      const start = performance.now();

      function frame(now) {
        const t = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        const value = target * eased;
        el.textContent = decimals ? value.toFixed(decimals) : Math.round(value);
        if (t < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    };

    if (!("IntersectionObserver" in window)) {
      nums.forEach(runCounter);
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            runCounter(entry.target);
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.5 },
    );

    nums.forEach((n) => io.observe(n));
  })();

  (function initCardBars() {
    const cards = $$(".card");
    if (!cards.length || !("IntersectionObserver" in window)) {
      cards.forEach((c) => c.classList.add("is-visible"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.4 },
    );
    cards.forEach((c) => io.observe(c));
  })();

  /* ===================== БАННЕР ФАКТОВ ===================== */
  (function initFactBanner() {
    const banner = $("#factBanner");
    const textEl = $("#factText");
    const dotsEl = $("#factDots");
    if (!banner || !textEl) return;

    const facts = [
      "Первый пикоспутник формата PocketQube был запущен в 2013 году — это был калифорнийский проект $50Sat массой всего 210 граммов.",
      "На низкой околоземной орбите аппарат движется со скоростью около 7,6 км/с — это более 27 000 км/ч.",
      "Солнечная панель размером с ладонь в открытом космосе вырабатывает всего 1–2 ватта — этого хватает для питания бортового компьютера и передатчика.",
      "Один сеанс связи с наземной станцией длится обычно 6–10 минут — это всё время, пока спутник в зоне радиовидимости.",
      "Чтобы сойти с орбиты 550 км естественным путём, аппарату нужно от 5 до 10 лет торможения об остатки атмосферы.",
      "Бортовой компьютер пикоспутника слабее смартфона, но должен работать без сбоев годами — с этим не справляется ни один телефон.",
    ];

    function lockHeight() {
      const current = textEl.textContent;
      textEl.style.minHeight = "0px";
      let max = 0;
      for (const fact of facts) {
        textEl.textContent = fact;
        max = Math.max(max, textEl.offsetHeight);
      }
      textEl.textContent = current;
      textEl.style.minHeight = max + "px";
    }

    // первичный замер после загрузки шрифтов — иначе высота будет занижена
    if (document.fonts?.ready) {
      document.fonts.ready.then(lockHeight);
    } else {
      lockHeight();
    }

    // пересчёт при смене ширины (без зацикливания на высоте)
    let lastWidth = 0;
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0].contentRect.width);
      if (w === lastWidth) return;
      lastWidth = w;
      lockHeight();
    });
    ro.observe(banner);

    let index = 0;
    let timer = null;

    // создаём точки
    facts.forEach((_, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-label", "Факт " + (i + 1));
      b.addEventListener("click", () => {
        index = i;
        render();
        restart();
      });
      dotsEl.appendChild(b);
    });

    function render() {
      textEl.classList.add("is-hiding");
      setTimeout(() => {
        textEl.textContent = facts[index];
        textEl.classList.remove("is-hiding");
      }, 220);
      $$("button", dotsEl).forEach((d, i) =>
        d.classList.toggle("is-active", i === index),
      );
    }

    function next() {
      index = (index + 1) % facts.length;
      render();
    }
    function restart() {
      clearInterval(timer);
      if (!prefersReduced) timer = setInterval(next, 5500);
    }

    textEl.textContent = facts[0];
    $$("button", dotsEl)[0].classList.add("is-active");

    if (!prefersReduced) {
      timer = setInterval(next, 5500);
      banner.addEventListener("mouseenter", () => clearInterval(timer));
      banner.addEventListener("mouseleave", restart);
    }
  })();

  /* ===================== 3D МОДЕЛЬ (GLB) ===================== */
  (async function initModel() {
    const stage = $("#modelStage");
    const container = $("#modelViewer");
    const loaderEl = $("#modelLoader");
    if (!stage || !container) return;

    // console.log("%c[3D] Инициализация просмотрщика…", "color:#22d3ee");

    const MODEL_URL = "./model/sat_fin.glb";
    // console.log("[3D] Путь к модели:", MODEL_URL);

    let THREE, GLTFLoader, OrbitControls;

    let DRACOLoader = null;

    try {
      THREE = await import("three");
      ({ GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js"));
      ({ OrbitControls } =
        await import("three/addons/controls/OrbitControls.js"));
      ({ DRACOLoader } = await import("three/addons/loaders/DRACOLoader.js"));
      console.log("[3D] Three.js версия:", THREE.REVISION);
    } catch (err) {
      console.error("[3D] Не удалось загрузить Three.js:", err);
      showLoaderError(
        "Не удалось загрузить Three.js. Проверьте, что страница открыта через http:// (не file://) и есть интернет.",
      );
      return;
    }

    // --- размеры контейнера с fallback ---
    const rect = container.getBoundingClientRect();
    const W = rect.width || 600;
    const H = rect.height || 420;
    // console.log("[3D] Размер контейнера:", W, "×", H);
    if (!rect.width || !rect.height) {
      console.warn(
        "[3D] Контейнер нулевого размера! Проверьте CSS #modelViewer",
      );
    }

    // --- сцена ---
    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(40, W / H, 0.01, 5000);
    camera.position.set(2.5, 1.8, 3.5);

    // экономный режим на слабых устройствах и при prefers-reduced-motion
    const lowPower =
      prefersReduced || (navigator.hardwareConcurrency || 8) <= 4;
    const renderer = new THREE.WebGLRenderer({
      antialias: !lowPower,
      alpha: true,
      powerPreference: lowPower ? "low-power" : "default",
    });
    renderer.setPixelRatio(
      lowPower ? 1.7 : Math.min(window.devicePixelRatio, 2),
    );
    renderer.setSize(W, H, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    // Проверка, что WebGL реально работает
    if (!renderer.getContext()) {
      showLoaderError("WebGL недоступен в этом браузере");
      return;
    }

    /* ---------- СВЕТ ---------- */

    // Общий мягкий свет — определяет общую яркость и «заливку» теней
    scene.add(new THREE.HemisphereLight(0xffffff, 0x1a1a2e, 1.1));

    // Ключевой источник — как солнце сверху-справа
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(5, 8, 6);
    scene.add(key);

    // Заполняющий — нейтральный, чуть холоднее, смягчает тени с противоположной стороны
    const fill = new THREE.DirectionalLight(0xdfe9ff, 0.9);
    fill.position.set(-5, 2, 3);
    scene.add(fill);

    // Контурный (rim) — лёгкий цветной акцент сзади, подчёркивает силуэт
    const rim = new THREE.DirectionalLight(0x66ccff, 1.0); // было 0x8b5cf6 → теперь голубой
    rim.position.set(0, 1, -6);
    scene.add(rim);

    // Ambient — чтобы совсем тёмные участки не проваливались в чёрный
    scene.add(new THREE.AmbientLight(0xffffff, 0.35));

    // --- управление ---
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 0.3;
    controls.maxDistance = 50;
    controls.autoRotate = !prefersReduced;
    controls.autoRotateSpeed = 3.2;

    renderer.domElement.addEventListener("pointerdown", () => {
      controls.autoRotate = false;
    });
    renderer.domElement.addEventListener("pointerup", () => {
      if (!prefersReduced) {
        clearTimeout(stage._resume);
        stage._resume = setTimeout(() => {
          controls.autoRotate = true;
        }, 2200);
      }
    });

    // --- загрузка ---
    const loader = new GLTFLoader();

    if (!DRACOLoader) {
      showLoaderError(
        "DRACOLoader недоступен — модель в формате Draco не откроется.",
      );
      return;
    }
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath("https://www.gstatic.com/draco/v1/decoders/");
    loader.setDRACOLoader(dracoLoader);

    // console.log("[3D] Начинаю загрузку GLB…");

    loader.load(
      MODEL_URL,
      (gltf) => {
        // console.log(
        //   "[3D] ✅ GLB загружен. Сцен:",
        //   gltf.scene.children.length,
        //   "| Анимаций:",
        //   gltf.animations.length,
        // );

        const model = gltf.scene;

        // --- считаем габариты ---
        let box = new THREE.Box3().setFromObject(model);
        let size = box.getSize(new THREE.Vector3());
        // console.log(
        //   "[3D] Исходные габариты:",
        //   size.x.toFixed(3),
        //   size.y.toFixed(3),
        //   size.z.toFixed(3),
        // );

        // Если модель нулевая — сцена пустая, сообщаем
        if (size.length() === 0) {
          console.error(
            "[3D] Модель имеет нулевые габариты. Возможно, это пустая сцена или только камеры/свет.",
          );
          // Всё равно покажем, чтобы можно было глазами увидеть, что внутри
        }

        // --- нормализуем: центр в (0,0,0), максимальный размер = 1.6 ---
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 1.6 / maxDim;
        model.scale.setScalar(scale);
        // console.log("[3D] Применён масштаб ×", scale.toFixed(4));

        // Пересчитываем после масштаба
        box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        model.position.sub(center);

        // --- подгонка камеры под реальные габариты ---
        const finalBox = new THREE.Box3().setFromObject(model);
        const finalSize = finalBox.getSize(new THREE.Vector3());
        const fitDist = Math.max(finalSize.x, finalSize.y, finalSize.z) * 0.3;
        // console.log(
        //   "[3D] Финальные габариты:",
        //   finalSize.x.toFixed(3),
        //   finalSize.y.toFixed(3),
        //   finalSize.z.toFixed(3),
        // );
        // console.log("[3D] Дистанция камеры:", fitDist.toFixed(2));

        camera.position.set(fitDist, fitDist * 0.65, fitDist * 1.3);
        camera.near = fitDist / 100;
        camera.far = fitDist * 100;
        camera.updateProjectionMatrix();
        controls.target.set(0, 0, 0);
        controls.update();

        // --- обход материалов ---
        let meshCount = 0;
        model.traverse((child) => {
          if (child.isMesh) {
            meshCount++;
            if (child.material) {
              const mats = Array.isArray(child.material)
                ? child.material
                : [child.material];
              mats.forEach((m) => {
                // если материал отсутствует/пустой — даём нормальный fallback
                if (!m || (m.type === "MeshBasicMaterial" && !m.map)) {
                  // оставляем как есть
                }
                m.envMapIntensity = 1.1;
                if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
                m.needsUpdate = true;
              });
            }
          }
        });
        console.log("[3D] Мешей в модели:", meshCount);

        if (meshCount === 0) {
          console.warn(
            "[3D] В модели не найдено мешей! Возможно, всё — curves/points/cameras/lights. Добаю bounding box как визуализацию.",
          );
          const helper = new THREE.Box3Helper(
            new THREE.Box3().setFromObject(model),
            0x22d3ee,
          );
          scene.add(helper);
        }

        scene.add(model);

        // --- первый кадр рендера сразу ---
        renderer.render(scene, camera);

        // Скрываем лоадер
        if (loaderEl) {
          loaderEl.classList.add("is-hidden");
          setTimeout(() => {
            loaderEl.style.display = "none";
          }, 500);
        }

        // console.log("[3D] ✅ Рендер-цикл");

        // --- цикл ---
        // function animate() {
        //   requestAnimationFrame(animate);
        //   controls.update();
        //   renderer.render(scene, camera);
        // }
        // animate();

        /* ---------- Управление циклом рендера ---------- */
        let rafId = null; // id текущего кадра
        let inViewport = false; // блок в поле зрения?
        let pageVisible = !document.hidden; // вкладка активна?
        let needsRender = true; // однократный рендер (после ресайза и т.п.)

        function renderFrame() {
          controls.update();
          renderer.render(scene, camera);
        }

        let lastFrame = 0;
        const TARGET_FPS = 30;
        const FRAME_INTERVAL = 1000 / TARGET_FPS;

        function tick(now) {
          rafId = null;
          if (now - lastFrame >= FRAME_INTERVAL) {
            lastFrame = now;
            renderFrame();
          }
          if (inViewport && pageVisible) {
            rafId = requestAnimationFrame(tick);
          }
        }

        function startLoop() {
          if (rafId === null && inViewport && pageVisible) {
            rafId = requestAnimationFrame(tick);
          }
        }

        function stopLoop() {
          if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
          }
        }

        // ① Пауза, когда вкладка неактивна
        document.addEventListener("visibilitychange", () => {
          pageVisible = !document.hidden;
          if (pageVisible) startLoop();
          else stopLoop();
        });

        // ② Пауза, когда блок прокручен за пределы экрана
        if ("IntersectionObserver" in window) {
          const io = new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              inViewport = entry.isIntersecting;
              if (inViewport) {
                renderFrame(); // сразу отрисовать актуальный кадр
                startLoop();
              } else {
                stopLoop();
              }
            },
            { threshold: 0.01, rootMargin: "120px" }, // небольшая подушка вокруг
          );
          io.observe(container);
        } else {
          // на древних браузерах — просто крутим всегда
          inViewport = true;
          startLoop();
        }

        // ③ Первый запуск
        startLoop();
      },
      (xhr) => {
        if (xhr.total) {
          const pct = Math.round((xhr.loaded / xhr.total) * 100);
          const t = $("#modelLoader .model-loader__text");
          if (t) t.textContent = `Загрузка модели… ${pct}%`;
          console.log(
            "[3D] Прогресс:",
            pct + "%",
            `(${(xhr.loaded / 1024).toFixed(0)} КБ)`,
          );
        } else {
          console.log("[3D] Загружено:", (xhr.loaded / 1024).toFixed(0), "КБ");
        }
      },
      (err) => {
        console.error("[3D] ❌ Ошибка загрузки GLB:", err);
        showLoaderError(
          "Не удалось загрузить model.glb. Откройте консоль (F12) для подробностей. " +
            "Проверьте: файл лежит рядом с index.html, страница открыта через http://, а не file://.",
        );
      },
    );

    // --- ресайз ---
    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    ro.observe(container);

    // --- утилиты ---
    function showLoaderError(msg) {
      if (!loaderEl) return;
      loaderEl.classList.add("is-error");
      const t = $("#modelLoader .model-loader__text");
      if (t) t.textContent = msg;
    }
  })();

  /* ===================== ТАБЫ ===================== */
  (function initTabs() {
    const tabs = $$(".tab");
    const panels = $$(".panel");
    if (!tabs.length) return;

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const id = tab.dataset.tab;
        tabs.forEach((t) => t.classList.toggle("is-active", t === tab));
        panels.forEach((p) => p.classList.toggle("is-active", p.id === id));
      });
    });
  })();

  /* ===================== КАЛЬКУЛЯТОР ОРБИТЫ ===================== */
  (function initCalculator() {
    const form = $("#orbitForm");
    if (!form) return;

    const alt = $("#altitude");
    const incl = $("#incl");
    const mass = $("#mass");
    const altOut = $("#altOut");
    const inclOut = $("#inclOut");
    const massOut = $("#massOut");
    const orbitType = $("#orbitType");
    const ring = $("#orbitRing");
    const resPeriod = $("#resPeriod");
    const resSpeed = $("#resSpeed");
    const resRev = $("#resRev");
    const resCover = $("#resCover");

    const MU = 398600.4418; // км³/с²
    const R_EARTH = 6371;

    function update() {
      const h = parseFloat(alt.value);
      const i = parseFloat(incl.value);
      const m = parseFloat(mass.value);

      altOut.textContent = h + " км";
      inclOut.textContent = i + "°";
      massOut.textContent = m.toFixed(1) + " кг";

      const r = R_EARTH + h;
      const periodSec = 2 * Math.PI * Math.sqrt(Math.pow(r, 3) / MU);
      const speed = Math.sqrt(MU / r); // км/с
      const revs = 86400 / periodSec;
      // простая оценка радиовидимости (для станции с маской 5°):
      const coverageKm =
        Math.sqrt(Math.max(0, r * r - R_EARTH * R_EARTH)) - R_EARTH * 0.087;
      const cover = Math.max(0, coverageKm * 2);

      const min = Math.floor(periodSec / 60);
      const sec = Math.round(periodSec % 60)
        .toString()
        .padStart(2, "0");

      resPeriod.textContent = `${min} мин ${sec} с`;
      resSpeed.textContent = speed.toFixed(2) + " км/с";
      resRev.textContent = revs.toFixed(2);
      resCover.textContent = Math.round(cover) + " км";

      // классификация орбиты
      let type = "Низкая околоземная орбита (НОО)";
      if (i > 80 && i < 105) type = "Солнечно-синхронная орбита (ССО)";
      else if (i > 45 && i <= 80) type = "Наклонная орбита";
      else if (i <= 45 && i > 5) type = "Низкоширотная орбита";
      else if (i <= 5) type = "Экваториальная орбита";
      if (h > 800) type = "Высокая НОО · " + type;
      orbitType.textContent = type;

      // визуализация: кольцо растягивается от 90 до 220 px по диаметру,
      // но не больше 80% меньшей стороны контейнера (иначе не влезает
      // на мобильных, где блок узкий и низкий из-за aspect-ratio 1.25–1.6)
      const scale = 90 + ((h - 160) / (1200 - 160)) * 130;
      const fit = Math.max(
        80,
        Math.min(
          ring.parentElement.clientWidth,
          ring.parentElement.clientHeight,
        ) * 0.8,
      );
      const d = Math.min(scale, fit);
      ring.style.width = d + "px";
      ring.style.height = d + "px";
    }

    [alt, incl, mass].forEach((el) => el.addEventListener("input", update));
    // при повороте/ресайзе пересчитываем кольцо под новую ширину
    window.addEventListener("resize", update);
    update();
  })();

  /* ===================== АККОРДЕОН ===================== */
  (function initAccordion() {
    const acc = $("#accordion");
    if (!acc) return;
    const items = $$(".acc-item", acc);

    items.forEach((item) => {
      const head = $(".acc-head", item);
      head.addEventListener("click", () => {
        const isOpen = item.classList.contains("is-open");
        items.forEach((i) => i.classList.remove("is-open"));
        if (!isOpen) item.classList.add("is-open");
      });
    });

    // открыть первый по умолчанию
    if (items[0]) items[0].classList.add("is-open");
  })();

  /* ===================== ФОРМА ОБРАТНОЙ СВЯЗИ ===================== */
  (function initContactForm() {
    const form = $("#contactForm");
    if (!form) return;

    const fields = {
      name: {
        el: $("#name"),
        test: (v) => v.trim().length >= 2 && v.trim().length <= 20,
        emptyMsg: "Введите имя",
        msg: "Имя должно быть от 2 до 20 символов",
      },
      email: {
        el: $("#email"),
        test: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
        emptyMsg: "Введите e-mail",
        msg: "Введите корректный e-mail",
      },
      message: {
        el: $("#message"),
        test: (v) => v.trim().length >= 10 && v.trim().length <= 200,
        emptyMsg: "Введите сообщение",
        msg: "Сообщение должно быть от 10 до 200 символов",
      },
    };

    function validateField(key) {
      const f = fields[key];
      const value = f.el.value;
      const errEl = document.querySelector(`.error[data-for="${key}"]`);
      const ok = f.test(value);
      const empty = value.trim().length === 0;
      f.el.classList.toggle("is-error", !ok);
      if (errEl) errEl.textContent = !ok ? (empty ? f.emptyMsg : f.msg) : "";
      return ok;
    }

    Object.keys(fields).forEach((key) => {
      fields[key].el.addEventListener("blur", () => validateField(key));
      fields[key].el.addEventListener("input", () => {
        if (fields[key].el.classList.contains("is-error")) validateField(key);
      });
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const results = Object.keys(fields).map(validateField);
      if (!results.every(Boolean)) {
        showToast("⚠️ Проверьте выделенные поля");
        return;
      }

      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;

      try {
        const res = await fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: $("#name").value,
            email: $("#email").value,
            message: $("#message").value,
            website: $("#website").value,
          }),
        });

        const data = await res.json().catch(() => ({}));

        if (res.ok) {
          showToast("✅ Заявка отправлена! Мы свяжемся с вами.");
          form.reset();
          Object.values(fields).forEach((f) =>
            f.el.classList.remove("is-error"),
          );
          $$(".error").forEach((el) => (el.textContent = ""));
        } else {
          showToast("⚠️ " + (data.error || "Не удалось отправить"));
        }
      } catch (err) {
        showToast("⚠️ Ошибка сети. Попробуйте позже");
        console.error(err);
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  })();

  /* ===================== ТОСТ ===================== */
  let toastTimer = null;
  function showToast(message) {
    const toast = $("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3200);
  }

  /* ===================== ПЛАВНАЯ ПРОКРУТКА С УЧЁТОМ ХЕДЕРА ===================== */
  (function initSmoothAnchors() {
    $$('a[href^="#"]').forEach((link) => {
      link.addEventListener("click", (e) => {
        const id = link.getAttribute("href");
        if (id.length < 2) return;
        const target = document.querySelector(id);
        if (!target) return;
        e.preventDefault();
        const headerH = ($("#header")?.offsetHeight || 70) + 12;
        const top =
          target.getBoundingClientRect().top + window.scrollY - headerH;
        window.scrollTo({ top, behavior: prefersReduced ? "auto" : "smooth" });
      });
    });
  })();
})();
