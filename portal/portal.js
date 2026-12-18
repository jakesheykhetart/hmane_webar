/* HMANE Central Portal — flow
 * splash (tap unlocks audio) → intro video (skippable after 3 s) → coded text cards
 * → BEGIN (camera permission) → live AR with halos → experience → back to live AR.
 * Add ?start=ar to the URL to go straight to the camera (e.g. a "back to portal" link).
 */
(function () {
  const CFG = window.HMANE_CONFIG, T = CFG.timing, TXT = CFG.text;
  const $ = (s) => document.querySelector(s);
  // Visitor analytics (analytics.js). Falls back to no-ops if that file is missing.
  const A = window.HMANE_ANALYTICS || { track() {}, screen() {}, experienceOpened() {}, experienceClosed() {}, watchFrame() {}, endVisit() {} };
  const body = document.body;
  const params = new URLSearchParams(location.search);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms) => new Promise(r => setTimeout(r, reduced ? Math.min(ms, 150) : ms));

  // ---------- resume (phone locked, app switched, page reloaded) ----------
  // sessionStorage belongs to this browser tab and is wiped when the tab is closed, so closing the
  // page is what ends a visit. Locking the phone or a browser reload keeps it.
  const RES = CFG.resume || {}, RESUME_KEY = 'hmane:portal:resume';
  const resumeMs = (RES.minutes ?? 30) * 60000;
  function saveResume(patch) {
    if (!resumeMs) return;
    try {
      const cur = JSON.parse(sessionStorage.getItem(RESUME_KEY) || '{}');
      sessionStorage.setItem(RESUME_KEY, JSON.stringify(Object.assign(cur, patch, { t: Date.now() })));
    } catch (e) {}
  }
  function loadResume() {
    if (!resumeMs) return null;
    try {
      const v = JSON.parse(sessionStorage.getItem(RESUME_KEY) || 'null');
      return v && v.inAR && Date.now() - v.t < resumeMs ? v : null;
    } catch (e) { return null; }
  }
  function clearResume() { try { sessionStorage.removeItem(RESUME_KEY); } catch (e) {} }

  const els = {
    splash: $('#splash'), tap: $('#tapToBegin'),
    intro: $('#intro'), video: $('#introVideo'), skip: $('#skipIntro'),
    cards: $('#cards'), welcome: $('#cardWelcome'), galleries: $('#cardGalleries'), begin: $('#beginBtn'),
    ar: $('#ar'), stage: $('#arStage'), help: $('#helpBtn'), hint: $('#hint'),
    chips: $('#foundChips'), edgeGlow: $('#edgeGlow'),
    status: $('#arStatus'), retry: $('#retryBtn'), toast: $('#toast'),
    exp: $('#experience'), frame: $('#expFrame'), expClose: $('#expClose'),
    leave: $('#leaveCheck'), leaveYes: $('#leaveYes'), leaveNo: $('#leaveNo')
  };

  // ---------- copy ----------
  const lines = (arr) => arr.map(t => `<span>${t}</span>`).join('');
  els.tap.textContent = TXT.tapToBegin;
  els.skip.textContent = TXT.skip;
  els.welcome.querySelector('.card__title').innerHTML = lines(TXT.welcomeTitle);
  els.galleries.querySelector('.card__title').textContent = TXT.galleriesTitle;
  els.galleries.querySelector('.card__body').innerHTML = lines(TXT.galleriesBody);
  els.begin.textContent = TXT.begin;
  els.retry.textContent = TXT.retry;
  // thumbnails of the objects to look for (shown while searching)
  // (thumbnails are drawn per floor by renderFloor() below)
  els.expClose.textContent = TXT.backToPortal;
  els.leave.querySelector('.leave-check__title').textContent = TXT.leaveTitle;
  els.leaveYes.textContent = TXT.leaveYes;
  els.leaveNo.textContent = TXT.leaveNo;

  // ---------- media for this screen shape ----------
  const landscape = matchMedia('(orientation: landscape)').matches;
  const media = landscape ? CFG.media.landscape : CFG.media.portrait;
  els.video.src = media.video;
  els.video.load();

  let state = '';
  function show(name) {
    state = name;
    A.screen(name);
    body.className = 'state-' + name;
    for (const s of [els.splash, els.intro, els.cards, els.ar]) s.classList.toggle('is-on', s.id === name || (name === 'help' && s.id === 'ar'));
    if (name === 'help') els.cards.classList.add('is-on');
    els.intro.setAttribute('aria-hidden', name !== 'intro');
    if (name !== 'ar' && typeof closeThumbView === 'function') closeThumbView();
    const fb = document.getElementById('floorBadge'); if (fb) fb.hidden = !(name === 'ar' || name === 'help');
  }

  // ---------- 1. splash ----------
  function startIntro() {
    if (state !== 'splash') return;
    A.track('tapped_to_begin');
    const v = els.video;
    v.muted = false; v.volume = 1;
    // play() must be called inside the tap so audio is allowed
    const p = v.play();
    show('intro');
    if (p && p.catch) p.catch(() => { v.muted = true; v.play().catch(() => endIntro()); });
    setTimeout(() => { if (state === 'intro') { els.skip.hidden = false; els.skip.classList.add('fade-in'); } }, T.skipAppearsAfter);
    setTimeout(warmUpAR, 1200);   // after the video has started smoothly
  }
  els.splash.addEventListener('click', startIntro);

  // ---------- 2. intro ----------
  let introDone = false;
  async function endIntro(skipped) {
    if (introDone) return; introDone = true;
    A.track('intro_finished', { skipped: !!skipped, watched_seconds: Math.round(els.video.currentTime || 0) });
    els.skip.hidden = true;
    if (skipped) {
      els.intro.classList.add('video-out');
      await wait(500);
      els.video.pause();
    }
    els.video.removeAttribute('src'); els.video.load();   // release the decoder and memory
    show('cards');
    await wait(skipped ? 250 : T.afterVideoPause);
    runCards();
  }
  els.video.addEventListener('ended', () => endIntro(false));
  els.skip.addEventListener('click', (e) => { e.stopPropagation(); endIntro(true); });

  // ---------- 3. text cards ----------
  function fade(card, on, ms) {
    card.style.setProperty('--fade', (reduced ? 150 : ms) + 'ms');
    card.classList.toggle('show', on); card.classList.toggle('hide', !on);
  }
  let cardsAdvance = null;
  async function hold(ms) {   // a tap on the card skips the hold
    await Promise.race([wait(ms), new Promise(r => { cardsAdvance = r; })]);
    cardsAdvance = null;
  }
  els.cards.addEventListener('click', (e) => { if (e.target === els.begin) return; cardsAdvance && cardsAdvance(); });

  async function runCards() {
    fade(els.welcome, true, T.welcomeFadeIn);
    await wait(T.welcomeFadeIn);
    await hold(T.welcomeHold);
    fade(els.welcome, false, T.welcomeFadeOut);
    await wait(T.welcomeFadeOut);
    showGalleriesCard(TXT.begin);
  }
  async function showGalleriesCard(label) {
    els.begin.textContent = label;
    fade(els.galleries, true, T.galleriesFadeIn);
    await wait(T.galleriesFadeIn + T.beginButtonDelay);
    els.begin.hidden = false; els.begin.classList.add('fade-in');
    els.begin.focus({ preventScroll: true });
  }

  els.begin.addEventListener('click', (e) => {
    e.stopPropagation();
    if (state === 'help') { closeHelp(); return; }
    A.track('begin_pressed');
    enterAR();
  });

  // ---------- 4. live AR ----------
  let arMounted = false;
  function setStatus(text, { loading = false, retry = false } = {}) {
    els.status.hidden = !text;
    els.status.classList.toggle('loading', loading);
    els.status.querySelector('.ar-status__text').textContent = text || '';
    els.retry.hidden = !retry;
  }
  function setHint(found) {
    els.hint.classList.toggle('found', found);
    els.hint.querySelector('.hint__text').textContent = found ? TXT.hintFound : searchingText();
    if (!found) setSight([]);
  }
  // Found objects: a "Tap to explore" button each; in close-up (outline doesn't fit on screen, or the
  // halo hasn't locked yet) the screen edges glow and the hint says a tap anywhere works.
  let closeTimer = null;
  function setSight(list) {
    const ids = list.map(x => x.obj.id).join(',');
    if (els.chips.dataset.ids !== ids) {
      els.chips.dataset.ids = ids;
      els.chips.innerHTML = '';
      for (const { obj } of list) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'found-chip';
        b.innerHTML = `<img src="${obj.thumb}" alt=""><span class="found-chip__text"><span class="found-chip__title"></span><span class="found-chip__action"></span></span>`;
        b.querySelector('.found-chip__title').textContent = obj.title;
        b.querySelector('.found-chip__action').textContent = TXT.chipAction || 'Tap to explore';
        b.setAttribute('aria-label', (TXT.chipAction || 'Tap to explore') + ': ' + obj.title);
        b.addEventListener('click', (e) => { e.stopPropagation(); window.HMANE_AR.openSighted(obj.id) || openExperience(obj); });
        els.chips.appendChild(b);
      }
    }
    els.chips.hidden = !list.length;
    const anyHalo = list.some(x => x.mode === 'halo');
    const close = list.length > 0 && !anyHalo && list.some(x => x.mode === 'close');
    els.hint.classList.toggle('found', list.length > 0);
    els.hint.classList.toggle('has-chips', list.length > 0);
    els.hint.querySelector('.hint__text').textContent =
      !list.length ? searchingText() : anyHalo || list.length > 1 ? TXT.hintFound : (TXT.hintClose || TXT.hintFound);
    // brief delay so the edges don't flash while the halo is still locking on
    clearTimeout(closeTimer);
    if (close) closeTimer = setTimeout(() => els.edgeGlow.classList.add('on'), 350);
    else els.edgeGlow.classList.remove('on');
  }

  // ---------- full-screen thumbnail view ----------
  // Tapping a thumbnail shows that object large over a blurred, darkened camera view; the X (top right),
  // a tap on the background or Esc closes it. Uses obj.photo if set (a larger image), else obj.thumb.
  document.body.insertAdjacentHTML('beforeend',
    '<div id="thumbView" class="thumb-view" role="dialog" aria-modal="true" hidden>' +
    '<img class="thumb-view__img" alt="">' +
    '<button class="thumb-view__close" type="button" aria-label="Close">' +
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5 L19 19 M19 5 L5 19"/></svg></button></div>');
  const tv = { el: $('#thumbView'), img: $('#thumbView .thumb-view__img'), close: $('#thumbView .thumb-view__close') };
  let tvLastFocus = null;
  function openThumbView(o) {
    tvLastFocus = document.activeElement;
    tv.img.src = o.photo || o.thumb;
    tv.img.alt = o.title;
    tv.el.hidden = false;
    requestAnimationFrame(() => tv.el.classList.add('on'));
    tv.close.focus({ preventScroll: true });
    A.track('thumbnail_opened', { object: o.id });
  }
  function closeThumbView() {
    if (tv.el.hidden) return;
    tv.el.classList.remove('on');
    setTimeout(() => { tv.el.hidden = true; tv.img.removeAttribute('src'); }, 220);
    tvLastFocus && tvLastFocus.focus && tvLastFocus.focus({ preventScroll: true });
  }
  tv.close.addEventListener('click', (e) => { e.stopPropagation(); closeThumbView(); });
  tv.el.addEventListener('click', (e) => { if (e.target === tv.el) closeThumbView(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeThumbView(); });

  // ---------- floors ----------
  // The portal names the floor the visitor is on and only shows the thumbnails of objects on that
  // floor. Until the floor is known it says "Finding your floor…"; after floors.fallbackMs it shows
  // the default floor's thumbnails anyway so nobody is left without a hint.
  const FL = CFG.floors || {};
  const floorName = (n) => (FL.labels && FL.labels[n]) || (n + '');
  let FLOOR = { floor: null, start() {}, stop() {}, sawObject() {} };   // replaced once floor-detect.js loads
  let floorFallback = false, floorFallbackTimer = null, thumbsFor = undefined;
  els.floorBadge = $('#floorBadge');
  if (!els.floorBadge) {
    $('#arUi').insertAdjacentHTML('afterbegin', '<div id="floorBadge" class="floor-badge unknown" role="status" hidden></div>');
    els.floorBadge = $('#floorBadge');
  }
  // TensorFlow.js and the floor model load only once the camera is running, so they don't slow the intro.
  // Same TensorFlow.js version as the one inside MindAR (they share one engine).
  const loadScript = (src) => new Promise((res, rej) => {
    const sc = document.createElement('script'); sc.src = src; sc.async = true;
    sc.onload = res; sc.onerror = () => rej(new Error('failed to load ' + src)); document.head.appendChild(sc);
  });
  let floorLoading = null;
  function loadFloorDetection() {
    if (!floorLoading) floorLoading = (async () => {
      if (FL.enabled === false) return;
      if (!window.tf) await loadScript(FL.tfjs || 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.16.0/dist/tf.min.js');
      if (!window.HMANE_FLOOR) await loadScript(FL.script || 'floor-detect.js');
      FLOOR = window.HMANE_FLOOR;
      FLOOR.onChange = onFloorChange;
      if (FLOOR.floor != null) onFloorChange(FLOOR.floor, FLOOR.source);
    })().catch(e => console.warn('Floor detection unavailable:', e));
    return floorLoading;
  }
  function shownFloor() { return FLOOR.floor != null ? FLOOR.floor : floorFallback ? FL.defaultFloor : null; }
  function objectsOn(floor) { return CFG.objects.filter(o => !o.floor || o.floor === floor); }
  function floorsWithObjects() { return [...new Set(CFG.objects.map(o => o.floor).filter(Boolean))].sort(); }
  function searchingText() {
    const f = shownFloor();
    if (f == null) return TXT.findingFloor;
    if (!objectsOn(f).length) {
      const where = floorsWithObjects().map(floorName).join(TXT.floorJoin || ' & ');
      return (TXT.noExperiencesHere || 'Experiences are on the {floors}').replace('{floors}', where);
    }
    return TXT.hintSearching;
  }
  function renderFloor() {
    const f = shownFloor();
    if (els.floorBadge) {
      els.floorBadge.hidden = !(state === 'ar' || state === 'help');
      els.floorBadge.textContent = FLOOR.floor != null ? floorName(FLOOR.floor) : TXT.findingFloor;
      els.floorBadge.classList.toggle('unknown', FLOOR.floor == null);
    }
    if (thumbsFor !== f) {
      thumbsFor = f;
      const list = f == null ? [] : objectsOn(f);
      const box = els.hint.querySelector('.hint__thumbs');
      box.innerHTML = '';
      for (const o of list) {   // each thumbnail opens a full-screen view of the object
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'thumb-btn';
        b.setAttribute('aria-label', (TXT.thumbOpen || 'View') + ': ' + o.title);
        b.innerHTML = `<img src="${o.thumb}" alt="">`;
        b.addEventListener('click', (e) => { e.stopPropagation(); openThumbView(o); });
        box.appendChild(b);
      }
      els.hint.classList.toggle('no-thumbs', !list.length);
    }
    if (!els.hint.classList.contains('has-chips')) els.hint.querySelector('.hint__text').textContent = searchingText();
  }
  function onFloorChange(floor, source) {
    clearTimeout(floorFallbackTimer); floorFallback = false;
    A.track('floor_detected', { floor, source });
    renderFloor();
  }
  function startFloorDetection() {
    if (FLOOR.floor == null && FL.fallbackMs > 0) {
      clearTimeout(floorFallbackTimer);
      floorFallbackTimer = setTimeout(() => { if (FLOOR.floor == null) { floorFallback = true; renderFloor(); } }, FL.fallbackMs);
    }
    renderFloor();
    loadFloorDetection().then(() => FLOOR.start(() => { const AR = window.HMANE_AR, sys = AR && AR.running && AR._sys && AR._sys(); return sys && sys.video; }));
  }

  async function waitForAR() {
    while (!window.HMANE_AR) await new Promise(r => setTimeout(r, 50));
    return window.HMANE_AR;
  }

  let cameraAskedAt = 0, cameraStarts = 0;
  async function enterAR(statusText) {
    cameraAskedAt = performance.now();
    saveResume({ inAR: true });
    show('ar');
    els.begin.hidden = true;
    fade(els.galleries, false, 300);
    setHint(false);
    setStatus(statusText || TXT.startingCamera, { loading: true });
    const AR = await ensureMounted();
    await AR.start();
  }
  async function ensureMounted() {
    const AR = await waitForAR();
    if (!arMounted) {
      arMounted = true;
      AR.onVideo = () => {                       // show the camera as soon as it's live
        setStatus('');
        startFloorDetection();
        A.track('camera_started', { restart: cameraStarts++ > 0, wait_ms: cameraAskedAt ? Math.round(performance.now() - cameraAskedAt) : null });
        cameraAskedAt = 0;
      };
      AR.onReady = () => setStatus('');
      AR.onError = (d) => {
        setStatus(TXT.cameraError, { retry: true });
        A.track('camera_blocked', { error: String((d && (d.error || d.name || d.message)) || d || 'unknown').slice(0, 80) });
      };
      AR.onSightChange = (list) => {
        list.forEach(x => FLOOR.sawObject(x.obj));   // a recognised object proves which floor this is
        if (state === 'ar') setSight(list);
      };
      AR.onTap = openExperience;
      AR.mount(els.stage);
    }
    return AR;
  }
  // Warm up tracking in the background during the intro (no camera needed), then build the AR scene
  async function warmUpAR() {
    const AR = await waitForAR();
    await AR.prewarm();
    await ensureMounted();
  }
  els.retry.addEventListener('click', () => { A.track('camera_retry'); location.href = location.pathname + '?start=ar'; });

  // help overlay ("?") — the Galleries card on top of the camera
  els.help.addEventListener('click', () => {
    A.track('help_opened');
    show('help');
    els.welcome.classList.remove('show');
    showGalleriesCard(TXT.resume);
  });
  function closeHelp() {
    els.begin.hidden = true;
    fade(els.galleries, false, 300);
    show('ar');
  }

  // ---------- 5. experiences ----------
  let inExperience = null;
  function openExperience(obj) {
    if (inExperience) return;
    A.experienceOpened(obj);
    if (obj.open === 'tab') {
      // must open synchronously inside the tap, or browsers block it
      const a = document.createElement('a');
      a.href = obj.url; a.target = '_blank'; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
      toast(TXT.openedInNewTab);
      return;   // camera is released/restored by the visibility handler below
    }
    inExperience = obj;
    saveResume({ exp: obj.id });
    setTimeout(() => {
      window.HMANE_AR.stop();                      // free the camera for the experience
      const u = new URL(obj.url, location.href);
      u.searchParams.set('from', 'portal');
      els.frame.src = u.toString();
      els.exp.hidden = false;
      els.exp.classList.add('is-on');               // .screen layers are invisible until switched on
      body.classList.add('in-experience');
      A.screen('experience:' + obj.id);
    }, 280);                                       // let the tap flash read first
  }
  function closeExperience(how) {
    if (!inExperience) return;
    A.experienceClosed(how || 'back_button');
    inExperience = null;
    saveResume({ exp: null });
    hideLeaveCheck();
    els.frame.src = 'about:blank';
    els.exp.hidden = true;
    els.exp.classList.remove('is-on');
    body.classList.remove('in-experience');
    show('ar'); setHint(false);
    setStatus(TXT.startingCamera, { loading: true });
    window.HMANE_AR.start();
  }
  // Leave check (2026-11-30): the Portal button asks YES / NO before exiting.
  // NO is the default; tapping outside the card or pressing Esc also counts as NO.
  function showLeaveCheck() {
    if (!inExperience || !els.leave.hidden) return;
    A.track('leave_asked', { object: inExperience.id });
    els.leave.hidden = false;
    els.leaveNo.focus();
  }
  function hideLeaveCheck() { els.leave.hidden = true; }
  function cancelLeave() {
    if (els.leave.hidden) return;
    A.track('leave_cancelled', { object: inExperience && inExperience.id });
    hideLeaveCheck();
    els.expClose.focus();
  }
  els.expClose.addEventListener('click', showLeaveCheck);
  els.leaveYes.addEventListener('click', () => closeExperience('back_button'));
  els.leaveNo.addEventListener('click', cancelLeave);
  els.leave.addEventListener('click', (e) => { if (e.target === els.leave) cancelLeave(); });
  addEventListener('keydown', (e) => {
    if (els.leave.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); cancelLeave(); }
    else if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === els.leaveNo ? els.leaveYes : els.leaveNo).focus(); }
  });
  A.watchFrame(els.frame);   // counts finished chapters inside the experience
  // An experience can send the visitor back itself when it finishes:
  //   window.parent.postMessage({ type: 'hmane:experience-complete' }, '*');
  window.addEventListener('message', (e) => {
    if (e.source !== els.frame.contentWindow) return;
    const t = e.data && e.data.type;
    if (t === 'hmane:experience-complete') closeExperience('finished');
    else if (t === 'hmane:exit') closeExperience('exit');
  });

  let toastTimer;
  function toast(msg) {
    els.toast.textContent = msg; els.toast.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { els.toast.hidden = true; }, 4500);
  }

  // ---------- coming back after the phone was locked / the app was switched ----------
  // The browser kills the camera while the page is hidden. Release it ourselves when hidden and start
  // it again on return. If the visitor was inside an experience whose live camera died (Rosetta
  // chapters 1–2), reload that experience; it picks up at the visitor's saved chapter.
  let hiddenAt = 0;
  function cameraTrack(videoEl) {
    const so = videoEl && videoEl.srcObject;
    return so && so.getVideoTracks ? so.getVideoTracks()[0] : null;
  }
  function portalCameraDead() {
    const AR = window.HMANE_AR, sys = AR && AR.running && AR._sys && AR._sys();
    const t = sys && cameraTrack(sys.video);
    return !!(sys && (!t || t.readyState === 'ended'));
  }
  function restartPortalCamera(text) {
    const AR = window.HMANE_AR;
    if (!AR || !arMounted || inExperience || !(state === 'ar' || state === 'help')) return;
    setStatus(text || TXT.startingCamera, { loading: true });
    if (AR.running) AR.stop();
    AR.start();
  }
  function experienceCameraDead() {
    try {
      const d = els.frame.contentDocument;
      if (!d) return false;
      const wrap = d.getElementById('ar-wrap');
      if (!wrap || getComputedStyle(wrap).display === 'none') return false;   // not in a live-camera part
      const v = d.querySelector('a-scene video');
      const t = cameraTrack(v);
      return !!v && (!t || t.readyState === 'ended');
    } catch (e) { return false; }   // cross-origin experience: nothing we can check
  }
  function reloadExperience() {
    if (!inExperience) return;
    const u = new URL(inExperience.url, location.href);
    u.searchParams.set('from', 'portal');   // no nr=1, so the experience resumes at the saved chapter
    A.track('experience_reloaded', { object: inExperience.id, reason: 'camera_lost' });
    els.frame.src = u.toString();
  }
  function onHide() {
    hiddenAt = Date.now();
    saveResume({});
    const AR = window.HMANE_AR;
    if (AR && arMounted && !inExperience) AR.stop();
  }
  function onShow(how) {
    const away = hiddenAt ? Math.round((Date.now() - hiddenAt) / 1000) : null;
    hiddenAt = 0;
    if (state === 'ar' || state === 'help' || inExperience) A.track('portal_returned', { how, away_seconds: away, in_experience: inExperience ? inExperience.id : null });
    if (inExperience) {
      // give the browser a moment to hand the camera back before deciding it's gone
      setTimeout(() => { if (inExperience && experienceCameraDead()) reloadExperience(); }, 1200);
      return;
    }
    restartPortalCamera();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) onHide(); else onShow('visible'); });
  addEventListener('pagehide', () => saveResume({}));
  // Restored from the browser's back/forward cache: the old camera stream is gone
  addEventListener('pageshow', (e) => { if (e.persisted) onShow('bfcache'); });

  // Watchdog: some phones end the camera without hiding the page (a call, Siri, another app grabbing it)
  if ((RES.cameraCheckMs ?? 2000) > 0) setInterval(() => {
    if (document.hidden) return;
    if (!inExperience && portalCameraDead()) { A.track('camera_lost'); restartPortalCamera(); }
  }, RES.cameraCheckMs ?? 2000);
  // keep the resume timestamp fresh while the visitor is active
  ['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, () => { if (state === 'ar' || inExperience) saveResume({}); }, { passive: true }));

  // ---------- idle reset for museum tablets ----------
  if (CFG.idleResetMinutes > 0) {
    let idle;
    const arm = () => { clearTimeout(idle); idle = setTimeout(() => { if (state !== 'splash' && !inExperience) { A.endVisit('idle_reset'); clearResume(); location.href = location.pathname; } }, CFG.idleResetMinutes * 60000); };
    ['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, arm, { passive: true }));
    arm();
  }

  // ---------- diagnostics: add ?debug=1 to the URL ----------
  if (params.get('debug') === '1') {
    const hud = document.createElement('pre');
    hud.className = 'debug-hud';
    document.body.appendChild(hud);
    setInterval(() => {
      const AR = window.HMANE_AR, sc = AR && AR.sceneEl;
      const sys = sc && sc.systems && sc.systems['mindar-image-system'];
      const v = sys && sys.video, ctl = sys && sys.controller;
      const st = (ctl && ctl.trackingStates) || [];
      hud.textContent = [
        'state: ' + state + (AR && AR.running ? ' · AR running' : ' · AR off'),
        'camera: ' + (v && v.videoWidth ? v.videoWidth + '×' + v.videoHeight : '—'),
        (() => { const s = AR && AR.stats; if (!s) return 'search: —';
          const secs = Math.max(1, (performance.now() - s.t0) / 1000), pc = (a, b) => b ? Math.round(100 * a / b) + '%' : '—';
          return 'search ' + (s.search / secs).toFixed(1) + '/s, hits ' + pc(s.searchHits, s.search) + ' · track ok ' + pc(s.trackOk, s.track) + ' (' + s.track + ')'; })(),
        'tracking keyframe: ' + (window.HMANE_TRACK_KEYFRAME ? '128 px' : '256 px'),
        (() => { const F = window.HMANE_FLOOR; if (!F) return 'floor: —';
          const pr = F.probs ? Object.entries(F.probs).map(([k, v]) => k + 'F ' + Math.round(v * 100) + '%').join(' ') : (F.error ? 'model error' : F.ready ? 'waiting' : 'loading');
          return 'floor: ' + (F.floor != null ? F.floor + ' (' + F.source + ')' : '?') + ' · ' + pr; })(),
        ...CFG.objects.map(o => {
          const views = o.targets || [{ index: o.targetIndex, name: 'main' }];
          const on = views.find(v => st[v.index] && st[v.index].showing);
          const lock = views.find(v => st[v.index] && st[v.index].isTracking);
          const sight = (AR._sight || []).find(x => x.obj.id === o.id);
          return o.id + ': ' + (!st.length ? '—' : on ? 'TRACKED (' + (on.name || on.index) + ')' : lock ? 'locking…' : 'searching') +
            (sight ? '  · FOUND [' + sight.mode + ']' : '');
        })
      ].join('\n');
    }, 300);
  }

  // ---------- go ----------
  const resumed = params.get('start') === 'ar' ? null : loadResume();
  if (params.get('start') === 'ar') { introDone = true; els.video.removeAttribute('src'); enterAR(); }
  else if (resumed) {
    // The page was reloaded mid-visit (phone locked for a while, browser freed memory): skip the
    // splash and intro and go back to where the visitor was.
    introDone = true; els.video.removeAttribute('src');
    const obj = resumed.exp && CFG.objects.find(o => o.id === resumed.exp && o.open !== 'tab');
    A.track('visit_resumed', { into: obj ? 'experience' : 'camera', object: obj ? obj.id : null, away_seconds: Math.round((Date.now() - resumed.t) / 1000) });
    if (obj) {
      show('ar'); setHint(false);
      ensureMounted().then(() => openExperience(obj));
    } else enterAR(TXT.resumingCamera);
  }
  else show('splash');
})();
