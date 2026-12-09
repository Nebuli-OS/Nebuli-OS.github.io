const island = document.getElementById('nebuliDynamicIsland');
const islandGlass = document.getElementById('islandGlass');
const islandLiquid = document.getElementById('islandLiquid');
const islandBorder = document.getElementById('islandBorder');
const islandShadowPath = document.getElementById('islandShadowPath');
const islandStarBorder = document.getElementById('islandStarBorder');
const islandStarHighlight = document.getElementById('islandStarHighlight');
const islandShadow = document.getElementById('islandShadow');
const islandLines = document.getElementById('islandLines');
const islandTitle = document.getElementById('islandTitle');
const islandArtist = document.getElementById('islandArtist');
const islandArtwork = document.getElementById('islandArtwork');
const islandMediaCard = document.getElementById('islandMediaCard');
const islandIdleCard = document.getElementById('islandIdleCard');
const islandGameCard = document.getElementById('islandGameCard');
const islandNotificationCard = document.getElementById('islandNotificationCard');
const islandNotificationTitle = document.getElementById('islandNotificationTitle');
const islandNotificationMessage = document.getElementById('islandNotificationMessage');
const islandNotificationAction = document.getElementById('islandNotificationAction');
const islandNotificationClose = document.getElementById('islandNotificationClose');
const islandCollapsedGameIcon = document.getElementById('islandCollapsedGameIcon');
const islandGameArtwork = document.getElementById('islandGameArtwork');
const islandGameTitle = document.getElementById('islandGameTitle');
const islandGameProvider = document.getElementById('islandGameProvider');
const islandCurrentTime = document.getElementById('islandCurrentTime');
const islandDuration = document.getElementById('islandDuration');
const islandProgress = document.getElementById('islandProgress');
const islandPlay = document.getElementById('islandPlay');
const islandPrevious = document.getElementById('islandPrevious');
const islandNext = document.getElementById('islandNext');

const W = island.offsetWidth;
const H = island.offsetHeight;
const RADIUS = parseFloat(getComputedStyle(island).getPropertyValue('--radius')) || 28;
const BORDER = 2;
const BORDER_COLOR = 'rgba(255, 255, 255, 0.65)';
const GLASS_REST = [255, 255, 255, 0.08];
const GLASS_OPEN = [24, 10, 40, 0.42];
const SHADOW = { dy: 10, blur: 30 };
const BLEED = 1.5;
const STEPS = 96;
const START = [50, 0];
const CURVES = [
  [[51.09, 36.96], [73.91, 45.65], [100, 50]],
  [[73.91, 54.35], [51.09, 63.04], [50, 100]],
  [[48.91, 63.04], [26.09, 54.35], [0, 50]],
  [[26.09, 45.65], [48.91, 36.96], [50, 0]]
];
const inset = BORDER / 2;
const sx = (W - 2 * inset) / 100;
const sy = (H - 2 * inset) / 100;
const toPx = ([u, v]) => [inset + u * sx, inset + v * sy];
const fmt = p => p.map(n => n.toFixed(3)).join(',');
const starD = 'M ' + fmt(toPx(START)) + ' ' + CURVES.map(c => 'C ' + c.map(p => fmt(toPx(p))).join(' ')).join(' ') + ' Z';

const starMask = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><path d="${starD}" fill="#000"/></svg>`
)}")`;
for (const prefix of ['', '-webkit-']) {
  islandGlass.style.setProperty(prefix + 'mask-image', starMask);
  islandGlass.style.setProperty(prefix + 'mask-size', '100% 100%');
  islandGlass.style.setProperty(prefix + 'mask-repeat', 'no-repeat');
}

islandLines.setAttribute('viewBox', `0 0 ${W} ${H}`);
islandStarBorder.setAttribute('stroke-width', BORDER);
islandStarBorder.setAttribute('stroke', BORDER_COLOR);
islandStarBorder.setAttribute('d', starD);
islandBorder.setAttribute('stroke-width', BORDER);
islandBorder.setAttribute('stroke', BORDER_COLOR);
islandStarHighlight.setAttribute('d', starD);

const pad = SHADOW.blur * 2 + SHADOW.dy;
for (const id of ['islandShadowFx', 'islandHighlightFx']) {
  const filter = document.getElementById(id);
  filter.setAttribute('x', -pad);
  filter.setAttribute('y', -pad);
  filter.setAttribute('width', W + 2 * pad);
  filter.setAttribute('height', H + 2 * pad);
}
islandShadow.setAttribute('viewBox', `0 0 ${W} ${H}`);
document.getElementById('islandShadowBlur').setAttribute('stdDeviation', SHADOW.blur / 2);
document.getElementById('islandShadowOffset').setAttribute('dy', SHADOW.dy);
islandShadowPath.setAttribute('d', starD);

function tintStar(t) {
  const e = t * t * (3 - 2 * t);
  const c = GLASS_REST.map((v, i) => v + (GLASS_OPEN[i] - v) * e);
  islandGlass.style.background = `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${c[3].toFixed(3)})`;
}

function resample(poly, n) {
  const cum = [0];
  for (let i = 1; i < poly.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]));
  }
  const total = cum[cum.length - 1];
  const out = [];
  let j = 1;
  for (let k = 0; k < n; k++) {
    const target = total * k / n;
    while (j < poly.length - 1 && cum[j] < target) j++;
    const span = cum[j] - cum[j - 1] || 1;
    const t = (target - cum[j - 1]) / span;
    out.push([
      poly[j - 1][0] + (poly[j][0] - poly[j - 1][0]) * t,
      poly[j - 1][1] + (poly[j][1] - poly[j - 1][1]) * t
    ]);
  }
  return out;
}

const starPts = [];
{
  let p0 = toPx(START);
  for (const [c1, c2, end] of CURVES) {
    const a = toPx(c1);
    const b = toPx(c2);
    const e = toPx(end);
    const dense = [];
    for (let k = 0; k <= 300; k++) {
      const t = k / 300;
      const m = 1 - t;
      dense.push([
        m * m * m * p0[0] + 3 * m * m * t * a[0] + 3 * m * t * t * b[0] + t * t * t * e[0],
        m * m * m * p0[1] + 3 * m * m * t * a[1] + 3 * m * t * t * b[1] + t * t * t * e[1]
      ]);
    }
    starPts.push(...resample(dense, STEPS));
    p0 = e;
  }
}

function rectOutline(bleed) {
  const out = [];
  const L = -bleed;
  const Rt = W + bleed;
  const T = -bleed;
  const B = H + bleed;
  const r = RADIUS + bleed;
  const cx = W / 2;
  const cy = H / 2;
  const line = (o, a, b) => {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
    for (let k = 0; k <= n; k++) o.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  };
  const arc = (o, c, a0, a1) => {
    const n = Math.ceil(Math.abs(a1 - a0) * 180 / Math.PI);
    for (let k = 0; k <= n; k++) {
      const a = a0 + (a1 - a0) * k / n;
      o.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
    }
  };
  const q = [[], [], [], []];
  line(q[0], [cx, T], [Rt - r, T]);
  arc(q[0], [Rt - r, T + r], -Math.PI / 2, 0);
  line(q[0], [Rt, T + r], [Rt, cy]);
  line(q[1], [Rt, cy], [Rt, B - r]);
  arc(q[1], [Rt - r, B - r], 0, Math.PI / 2);
  line(q[1], [Rt - r, B], [cx, B]);
  line(q[2], [cx, B], [L + r, B]);
  arc(q[2], [L + r, B - r], Math.PI / 2, Math.PI);
  line(q[2], [L, B - r], [L, cy]);
  line(q[3], [L, cy], [L, T + r]);
  arc(q[3], [L + r, T + r], Math.PI, 1.5 * Math.PI);
  line(q[3], [L + r, T], [cx, T]);
  for (const seg of q) out.push(...resample(seg, STEPS));
  return out;
}

const rectPts = rectOutline(BLEED);
const rectExact = rectOutline(0);
const rectInset = rectOutline(-BORDER / 2);
const COUNT = starPts.length;
const DELAY = 0.04;
const delays = new Float32Array(COUNT);
for (let i = 0; i < COUNT; i++) {
  const u = i % STEPS / STEPS;
  const w = Math.abs(2 * u - 1);
  delays[i] = DELAY * w * w * (3 - 2 * w);
}

function drawLiquid(qOf, x) {
  const f = Math.min(1, Math.max(0, x / 0.4));
  const opacity = f * f * (3 - 2 * f);
  let d = '';
  let sd = '';
  let od = '';
  let maxQ = 0;
  for (let i = 0; i < COUNT; i++) {
    const q = Math.min(1, Math.max(0, qOf(i)));
    if (q > maxQ) maxQ = q;
    const a = starPts[i];
    const b = rectPts[i];
    const c = rectExact[i];
    const o = rectInset[i];
    const cmd = i ? 'L' : 'M';
    const k = q ** 8;
    d += cmd + (a[0] + (c[0] - a[0]) * q + (b[0] - c[0]) * k).toFixed(2) + ',' +
      (a[1] + (c[1] - a[1]) * q + (b[1] - c[1]) * k).toFixed(2);
    sd += cmd + (a[0] + (c[0] - a[0]) * q).toFixed(2) + ',' + (a[1] + (c[1] - a[1]) * q).toFixed(2);
    od += cmd + (a[0] + (o[0] - a[0]) * q).toFixed(2) + ',' + (a[1] + (o[1] - a[1]) * q).toFixed(2);
  }
  if (maxQ < 0.002) {
    islandLiquid.style.visibility = 'hidden';
    islandBorder.setAttribute('visibility', 'hidden');
    islandShadowPath.setAttribute('d', starD);
  } else {
    const shown = opacity < 0.002 ? 'hidden' : 'visible';
    islandLiquid.style.clipPath = `path("${d}Z")`;
    islandLiquid.style.opacity = opacity;
    islandLiquid.style.visibility = shown;
    islandBorder.setAttribute('d', od + 'Z');
    islandBorder.setAttribute('opacity', opacity);
    islandBorder.setAttribute('visibility', shown);
    islandShadowPath.setAttribute('d', sd + 'Z');
  }
}

const OPEN_SPEED = 24;
const CLOSE_SPEED = 30;
const AIM = 0.04;
const spring = { x: 0, v: 0 };
let target = 0;
let raf = null;
let last = 0;
let finishedAt = null;
const hist = { t: [0], x: [0] };

function readHistory(t) {
  const T = hist.t;
  const X = hist.x;
  let j = T.length - 1;
  if (t >= T[j]) return X[j];
  while (j > 0 && T[j - 1] > t) j--;
  if (j === 0) return X[0];
  const a = (t - T[j - 1]) / (T[j] - T[j - 1]);
  return X[j - 1] + (X[j] - X[j - 1]) * a;
}

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function settle(value) {
  spring.x = value;
  spring.v = 0;
  finishedAt = null;
  hist.t = [last];
  hist.x = [value];
  drawLiquid(() => value, value);
  tintStar(value);
}

function frame(now) {
  const t = now / 1000;
  const dt = Math.min(t - last, 1 / 30);
  last = t;
  if (finishedAt === null) {
    const w = target ? OPEN_SPEED : CLOSE_SPEED;
    const aim = target ? 1 + AIM : -AIM;
    const n = Math.max(1, Math.ceil(dt * 240));
    for (let i = 0; i < n; i++) {
      const h = dt / n;
      spring.v += (-w * w * (spring.x - aim) - 2 * w * spring.v) * h;
      spring.x += spring.v * h;
    }
    if (target ? spring.x >= 1 : spring.x <= 0) {
      spring.x = target;
      spring.v = 0;
      finishedAt = t;
    }
  }
  hist.t.push(t);
  hist.x.push(spring.x);
  while (hist.t.length > 2 && hist.t[1] < t - 0.3) {
    hist.t.shift();
    hist.x.shift();
  }
  if (finishedAt !== null && t - finishedAt >= DELAY) {
    settle(target);
    raf = null;
    return;
  }
  drawLiquid(i => readHistory(t - delays[i]), spring.x);
  tintStar(Math.min(1, Math.max(0, spring.x)));
  raf = requestAnimationFrame(frame);
}

function toggleIsland() {
  target = island.classList.contains('expanded') ? 0 : 1;
  island.classList.toggle('expanded', target === 1);
  island.setAttribute('aria-label', target
    ? remoteGame
      ? `Dynamic Island, playing ${remoteGame.title} from ${remoteGame.artist}`
      : island.classList.contains('notification-active')
        ? `Dynamic Island notification: ${activeNotification?.title || 'Notification'}`
        : island.classList.contains('island-idle')
          ? 'Dynamic Island, no current activity'
          : 'Dynamic Island, expanded'
    : 'Dynamic Island, collapsed');
  document.getElementById('islandCollapsedButton').setAttribute('aria-label', target ? 'Collapse Dynamic Island' : 'Expand Dynamic Island');
  finishedAt = null;
  if (reduceMotion.matches) {
    last = performance.now() / 1000;
    settle(target);
    return;
  }
  if (!raf) {
    last = performance.now() / 1000;
    hist.t = [last];
    hist.x = [spring.x];
    raf = requestAnimationFrame(frame);
  }
}

function closeIsland() {
  if (!island.classList.contains('expanded')) return;
  island.classList.remove('expanded');
  island.setAttribute('aria-label', remoteGame
    ? `Dynamic Island, playing ${remoteGame.title} from ${remoteGame.artist}`
    : island.classList.contains('notification-active')
      ? `Dynamic Island notification: ${activeNotification?.title || 'Notification'}`
      : island.classList.contains('island-idle')
        ? 'Dynamic Island, no current activity'
        : 'Dynamic Island, collapsed');
  document.getElementById('islandCollapsedButton').setAttribute('aria-label', 'Expand Dynamic Island');
  target = 0;
  finishedAt = null;
  if (reduceMotion.matches) {
    last = performance.now() / 1000;
    settle(0);
    return;
  }
  if (!raf) {
    last = performance.now() / 1000;
    hist.t = [last];
    hist.x = [spring.x];
    raf = requestAnimationFrame(frame);
  }
}

island.addEventListener('click', event => {
  if (event.target.closest('.island-control') || island.classList.contains('expanded')) return;
  toggleIsland();
});
island.addEventListener('keydown', event => {
  if (event.target === island && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    toggleIsland();
  }
});
document.addEventListener('pointerdown', event => {
  if (!island.contains(event.target)) closeIsland();
});
window.addEventListener('blur', closeIsland);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeIsland();
});
drawLiquid(() => 0, 0);
tintStar(0);

let remoteMedia = null;
let remoteGame = null;
let preferredMedia = null;
let activeNotification = null;
const attachedMedia = new WeakSet();
const watchedDocuments = new WeakSet();
let activeMedia = null;

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function collectDocuments() {
  const documents = [];
  const visited = new Set();
  const visit = doc => {
    if (!doc || visited.has(doc)) return;
    visited.add(doc);
    documents.push(doc);
    for (const frameElement of doc.querySelectorAll('iframe')) {
      try {
        visit(frameElement.contentDocument || frameElement.contentWindow.document);
      } catch {
      }
    }
  };
  visit(document);
  return documents;
}

function watchFrameClicks() {
  for (const doc of collectDocuments()) {
    if (doc === document || watchedDocuments.has(doc)) continue;
    watchedDocuments.add(doc);
    doc.addEventListener('pointerdown', () => closeIsland(), true);
  }
}

function getMediaRecord(media) {
  const doc = media.ownerDocument;
  const metaTitle = doc.querySelector('meta[property="og:title"]')?.content;
  const title = media.getAttribute('aria-label') ||
    media.getAttribute('title') ||
    metaTitle ||
    doc.title ||
    'Media';
  const artist = media.dataset.artist ||
    doc.querySelector('meta[name="author"]')?.content ||
    media.getAttribute('data-artist') ||
    'Now playing';
  const artwork = media.poster ||
    doc.querySelector('meta[property="og:image"]')?.content ||
    '';
  return {
    title,
    artist,
    artwork,
    playing: !media.paused && !media.ended,
    currentTime: Number.isFinite(media.currentTime) ? media.currentTime : 0,
    duration: Number.isFinite(media.duration) ? media.duration : 0,
    kind: 'element',
    source: doc.title || 'Browser media',
    media
  };
}

function scanMedia() {
  const candidates = [];
  for (const doc of collectDocuments()) {
    for (const media of doc.querySelectorAll('audio,video')) {
      if (!attachedMedia.has(media)) {
        attachedMedia.add(media);
        const select = () => {
          preferredMedia = media;
          updateIsland();
        };
        for (const eventName of ['play', 'pause', 'ended', 'loadedmetadata', 'timeupdate', 'emptied']) {
          media.addEventListener(eventName, select);
        }
      }
      if (media.muted || media.volume === 0 || !media.currentSrc && !media.src) continue;
      if (!media.paused && !media.ended) candidates.push(media);
    }
  }
  const playing = candidates[0];
  if (playing) preferredMedia = playing;
  if (preferredMedia && candidates.includes(preferredMedia)) {
    activeMedia = getMediaRecord(preferredMedia);
  } else {
    preferredMedia = null;
    activeMedia = null;
  }
  updateIsland();
}

function currentMedia() {
  if (activeMedia?.playing) return activeMedia;
  if (remoteMedia && Date.now() - remoteMedia.updatedAt < 2500 && remoteMedia.data.playing && remoteMedia.data.title) return remoteMedia.data;
  return null;
}

function updateIsland() {
  if (!islandTitle) return;
  const game = remoteGame;
  const media = game ? null : currentMedia();
  const notification = game || media ? null : activeNotification;
  const isGame = Boolean(game);
  const isNotification = Boolean(notification);
  const isIdle = !media && !game && !notification;
  const hadMedia = island.classList.contains('has-media');
  island.classList.toggle('has-media', Boolean(media || game));
  island.classList.toggle('playing', Boolean(media?.playing || game));
  island.classList.toggle('game-active', isGame);
  island.classList.toggle('notification-active', isNotification);
  island.classList.toggle('island-idle', isIdle);
  if (isIdle) {
    if (hadMedia) closeIsland();
    island.setAttribute('aria-label', 'Dynamic Island, no current activity');
  }
  islandIdleCard.hidden = !isIdle;
  islandNotificationCard.hidden = !isNotification;
  islandMediaCard.hidden = isGame || isIdle || isNotification;
  islandGameCard.hidden = !isGame;
  if (notification) {
    islandNotificationTitle.textContent = notification.title;
    islandNotificationMessage.textContent = notification.message;
    islandNotificationAction.textContent = notification.actionLabel || 'Open';
    islandNotificationAction.hidden = !notification.action;
    island.setAttribute('aria-label', `Dynamic Island notification: ${notification.title}`);
  }
  if (game) {
    islandGameTitle.textContent = game.title;
    islandGameProvider.textContent = game.artist;
    islandGameArtwork.src = game.artwork || '/assets/img/game.svg';
    islandGameArtwork.alt = `${game.title} icon`;
    islandCollapsedGameIcon.src = game.artwork || '/assets/img/game.svg';
    islandCollapsedGameIcon.alt = '';
    island.setAttribute('aria-label', `Dynamic Island, playing ${game.title} from ${game.artist}`);
  }
  islandTitle.textContent = media?.title || 'Nothing playing';
  islandArtist.textContent = media?.artist || 'Start audio or video to show controls';
  if (media?.artwork) {
    islandArtwork.src = media.artwork;
    islandArtwork.hidden = false;
    document.getElementById('islandTrackGlyph').hidden = true;
  } else {
    islandArtwork.removeAttribute('src');
    islandArtwork.hidden = true;
    document.getElementById('islandTrackGlyph').hidden = false;
  }
  const duration = Number.isFinite(media?.duration) ? media.duration : 0;
  const currentTime = Number.isFinite(media?.currentTime) ? media.currentTime : 0;
  islandCurrentTime.textContent = formatTime(currentTime);
  islandDuration.textContent = formatTime(duration);
  islandProgress.value = duration > 0 ? Math.round(currentTime / duration * 1000) : 0;
  const isMusic = media?.kind === 'music';
  islandPrevious.hidden = !isMusic;
  islandNext.hidden = !isMusic;
  islandPlay.disabled = !media || isGame;
  islandProgress.disabled = !media || isGame || duration <= 0;
  islandPlay.hidden = isGame;
  islandProgress.closest('.island-timeline').hidden = isGame;
  islandPrevious.hidden = isGame || !isMusic;
  islandNext.hidden = isGame || !isMusic;
  const playing = Boolean(media?.playing);
  islandPlay.querySelector('img').src = playing ? '/assets/img/pause.svg' : '/assets/img/play.svg';
  islandPlay.setAttribute('aria-label', playing ? 'Pause media' : 'Play media');
  islandPlay.title = playing ? 'Pause media' : 'Play media';
}

function sendMusicControl(action, currentTime = 0) {
  if (!remoteMedia?.source) return false;
  remoteMedia.source.postMessage({
    type: 'nebuli-dynamic-island:control',
    action,
    currentTime
  }, location.origin);
  return true;
}

function sendMediaControl(action, currentTime = 0) {
  const media = currentMedia();
  if (!media) return;
  if (media.kind === 'music') {
    sendMusicControl(action, currentTime);
    return;
  }
  const element = media.media;
  if (!element) return;
  if (action === 'toggle') {
    if (element.paused) {
      element.play().catch(error => console.error('Could not play island media:', error));
    } else {
      element.pause();
    }
  } else if (action === 'seek' && Number.isFinite(currentTime) && Number.isFinite(element.duration)) {
    element.currentTime = Math.min(element.duration, Math.max(0, currentTime));
  }
}

islandPlay.addEventListener('click', event => {
  event.stopPropagation();
  sendMediaControl('toggle');
});
islandPrevious.addEventListener('click', event => {
  event.stopPropagation();
  sendMediaControl('previous');
});
islandNext.addEventListener('click', event => {
  event.stopPropagation();
  sendMediaControl('next');
});
islandProgress.addEventListener('input', event => {
  event.stopPropagation();
  const media = currentMedia();
  if (media?.duration > 0) {
    sendMediaControl('seek', islandProgress.value / 1000 * media.duration);
  }
});

islandNotificationAction.addEventListener('click', event => {
  event.stopPropagation();
  if (!activeNotification) return;
  const action = activeNotification.action;
  if (activeNotification.id === 'nebuli-root') {
    localStorage.setItem('nebuli-root-popup-seen', 'true');
  }
  if (action === 'settings') {
    if (typeof window.openSettingsWindow === 'function') window.openSettingsWindow();
  }
  activeNotification = null;
  updateIsland();
  closeIsland();
});

islandNotificationClose.addEventListener('click', event => {
  event.stopPropagation();
  if (activeNotification?.id === 'nebuli-root') {
    localStorage.setItem('nebuli-root-popup-seen', 'true');
  }
  activeNotification = null;
  updateIsland();
  closeIsland();
});

window.addEventListener('nebuli-notification', event => {
  const data = event.detail;
  if (!data || typeof data.title !== 'string') return;
  activeNotification = {
    id: typeof data.id === 'string' ? data.id : 'notification',
    title: data.title,
    message: typeof data.message === 'string' ? data.message : '',
    actionLabel: typeof data.actionLabel === 'string' ? data.actionLabel : 'Open',
    action: typeof data.action === 'string' ? data.action : ''
  };
  updateIsland();
  if (!island.classList.contains('expanded')) toggleIsland();
});

window.addEventListener('message', event => {
  if (event.origin !== location.origin || !event.data) return;
  if (event.data.type === 'nebuli-dynamic-island:game') {
    const data = event.data.game;
    if (!data || typeof data.name !== 'string' || typeof data.provider !== 'string') return;
    remoteGame = {
      source: event.source,
      kind: 'game',
      title: data.name,
      artist: data.provider,
      artwork: typeof data.icon === 'string' && data.icon ? data.icon : '/assets/img/game.svg',
      playing: true
    };
    updateIsland();
    if (!island.classList.contains('expanded')) toggleIsland();
    return;
  }
  if (event.data.type === 'nebuli-dynamic-island:game-stop') {
    if (remoteGame && remoteGame.source === event.source) {
      remoteGame = null;
      updateIsland();
    }
    return;
  }
  if (event.data.type !== 'nebuli-dynamic-island:update') return;
  const data = event.data.media;
  if (!data || typeof data.title !== 'string' || typeof data.playing !== 'boolean') return;
  remoteMedia = {
    source: event.source,
    updatedAt: Date.now(),
    data: {
      title: data.title,
      artist: typeof data.artist === 'string' ? data.artist : 'Now playing',
      artwork: typeof data.artwork === 'string' ? data.artwork : '',
      playing: data.playing,
      currentTime: Number.isFinite(data.currentTime) ? data.currentTime : 0,
      duration: Number.isFinite(data.duration) ? data.duration : 0,
      kind: data.kind === 'music' ? 'music' : 'remote',
      source: typeof data.source === 'string' ? data.source : 'Browser media'
    }
  };
  updateIsland();
});

setInterval(() => {
  watchFrameClicks();
  scanMedia();
  if (remoteMedia && Date.now() - remoteMedia.updatedAt >= 2500) {
    remoteMedia = null;
    updateIsland();
  }
}, 500);
