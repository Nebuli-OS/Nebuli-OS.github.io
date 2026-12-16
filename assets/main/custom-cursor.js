const CUSTOM_CURSOR_KEYS = {
  enabled: 'nebuli-custom-cursor-enabled',
  preset: 'nebuli-custom-cursor-preset',
  size: 'nebuli-custom-cursor-size',
  color: 'nebuli-custom-cursor-color',
  hoverColor: 'nebuli-custom-cursor-hover-color',
  glyph: 'nebuli-custom-cursor-glyph',
  image: 'nebuli-custom-cursor-image',
  imageName: 'nebuli-custom-cursor-image-name'
};
const CUSTOM_CURSOR_PRESETS = ['nebuli', 'classic', 'circle', 'crosshair', 'diamond', 'star', 'heart', 'sparkle', 'ring', 'target', 'smiley', 'custom'];
const CUSTOM_CURSOR_PATHS = {
  nebuli: ['M4.037 4.437l15.757 9.117a.5.5 0 0 1-.007.864l-5.999 3.514a.5.5 0 0 0-.182.205l-3.473 6.287a.5.5 0 0 1-.88-.006L4.002 4.932a.5.5 0 0 1 .035-.495z'],
  classic: ['M4 3.5 20 14l-7 1.4-3.4 6.6L4 3.5Z'],
  circle: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Z'],
  crosshair: ['M12 3v18', 'M3 12h18', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z'],
  diamond: ['M12 2.5 21.5 12 12 21.5 2.5 12 12 2.5Z'],
  star: ['m12 2.5 2.9 6.1 6.7 1-4.8 4.7 1.1 6.7-5.9-3.2-5.9 3.2 1.1-6.7-4.8-4.7 6.7-1L12 2.5Z'],
  heart: ['M20.8 8.8c0 5-8.8 11-8.8 11s-8.8-6-8.8-11a4.7 4.7 0 0 1 8.8-2.2 4.7 4.7 0 0 1 8.8 2.2Z'],
  sparkle: ['M12 2.5c1.2 5.2 2.3 6.3 7.5 7.5-5.2 1.2-6.3 2.3-7.5 7.5-1.2-5.2-2.3-6.3-7.5-7.5 5.2-1.2 6.3-2.3 7.5-7.5Z', 'm19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z'],
  ring: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z'],
  target: ['M12 3v4', 'M12 17v4', 'M3 12h4', 'M17 12h4', 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z'],
  smiley: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', 'M8.5 14a4 4 0 0 0 7 0', 'M8.5 9.5h.01', 'M15.5 9.5h.01']
};
let customCursorElement = null;
let customCursorSvg = null;
let customCursorGlyph = null;
let customCursorImage = null;
let customCursorPointerSupported = false;
let customCursorPointerActive = false;
let customCursorFrame = 0;
let customCursorMouseX = 0;
let customCursorMouseY = 0;
let customCursorX = 0;
let customCursorY = 0;
let customCursorAngle = 0;
let customCursorHovering = false;
const customCursorFrameDocuments = new WeakSet();
const customCursorObservedFrames = new WeakSet();

function getCustomCursorSettings() {
  const preset = localStorage.getItem(CUSTOM_CURSOR_KEYS.preset);
  const storedSize = localStorage.getItem(CUSTOM_CURSOR_KEYS.size);
  const size = storedSize === null ? NaN : Number(storedSize);
  const color = localStorage.getItem(CUSTOM_CURSOR_KEYS.color);
  const hoverColor = localStorage.getItem(CUSTOM_CURSOR_KEYS.hoverColor);
  const image = localStorage.getItem(CUSTOM_CURSOR_KEYS.image) || '';
  return {
    enabled: localStorage.getItem(CUSTOM_CURSOR_KEYS.enabled) !== 'false',
    preset: CUSTOM_CURSOR_PRESETS.includes(preset) ? preset : 'nebuli',
    size: Number.isFinite(size) ? Math.min(64, Math.max(16, size)) : 28,
    color: /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#8a2be2',
    hoverColor: /^#[0-9a-f]{6}$/i.test(hoverColor || '') ? hoverColor : '#ffd700',
    glyph: (localStorage.getItem(CUSTOM_CURSOR_KEYS.glyph) || '✦').slice(0, 4),
    image: /^data:image\/(?:png|jpeg|gif|webp);base64,/i.test(image) ? image : ''
  };
}

function renderCustomCursorPreset(preset) {
  while (customCursorSvg.firstChild) customCursorSvg.removeChild(customCursorSvg.firstChild);
  (CUSTOM_CURSOR_PATHS[preset] || CUSTOM_CURSOR_PATHS.nebuli).forEach(pathData => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', pathData);
    if (preset === 'classic') {
      path.setAttribute('fill', 'var(--custom-cursor-color)');
    }
    customCursorSvg.appendChild(path);
  });
}

function updateCustomCursorFrameStyle(frameDocument) {
  if (!frameDocument.documentElement) return;
  let styleElement = frameDocument.getElementById('nebuliCustomCursorFrameStyle');
  if (!styleElement) {
    styleElement = frameDocument.createElement('style');
    styleElement.id = 'nebuliCustomCursorFrameStyle';
    styleElement.textContent = 'html.custom-cursor-active, html.custom-cursor-active * { cursor: none !important; }';
    (frameDocument.head || frameDocument.documentElement).appendChild(styleElement);
  }
  const settings = getCustomCursorSettings();
  frameDocument.documentElement.classList.toggle('custom-cursor-active', settings.enabled && customCursorPointerSupported);
}

function getCustomCursorPosition(clientX, clientY, sourceWindow) {
  let x = clientX;
  let y = clientY;
  let currentWindow = sourceWindow;
  while (currentWindow !== window) {
    const frameElement = currentWindow.frameElement;
    if (!frameElement) break;
    const frameRect = frameElement.getBoundingClientRect();
    const scaleX = currentWindow.innerWidth ? frameElement.clientWidth / currentWindow.innerWidth : 1;
    const scaleY = currentWindow.innerHeight ? frameElement.clientHeight / currentWindow.innerHeight : 1;
    x = frameRect.left + frameElement.clientLeft + x * scaleX;
    y = frameRect.top + frameElement.clientTop + y * scaleY;
    currentWindow = currentWindow.parent;
  }
  return { x, y };
}

function updateCustomCursorHover(target) {
  customCursorHovering = Boolean(
    target &&
    typeof target.closest === 'function' &&
    target.closest('a, button, input, select, textarea, [role="button"], .project-link')
  );
  customCursorElement.classList.toggle('hovering', customCursorHovering);
}

function handleCustomCursorPointerMove(event, sourceWindow) {
  if (event.pointerType !== 'mouse' || localStorage.getItem(CUSTOM_CURSOR_KEYS.enabled) === 'false') return;
  if (!customCursorPointerSupported) {
    customCursorPointerSupported = true;
    applyCustomCursorSettings();
  }
  const position = getCustomCursorPosition(event.clientX, event.clientY, sourceWindow);
  customCursorMouseX = position.x;
  customCursorMouseY = position.y;
  if (!customCursorPointerActive) {
    customCursorX = customCursorMouseX;
    customCursorY = customCursorMouseY;
    customCursorPointerActive = true;
    customCursorElement.classList.add('visible');
  }
  if (!customCursorFrame) customCursorFrame = requestAnimationFrame(animateCustomCursor);
}

function observeCustomCursorFrames(frameDocument) {
  frameDocument.querySelectorAll('iframe').forEach(registerCustomCursorFrame);
  const FrameMutationObserver = frameDocument.defaultView && frameDocument.defaultView.MutationObserver;
  if (!FrameMutationObserver || !frameDocument.documentElement) return;
  new FrameMutationObserver(records => {
    records.forEach(record => {
      record.addedNodes.forEach(node => {
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        if (node.tagName === 'IFRAME') registerCustomCursorFrame(node);
        node.querySelectorAll('iframe').forEach(registerCustomCursorFrame);
      });
    });
  }).observe(frameDocument.documentElement, { childList: true, subtree: true });
}

function syncCustomCursorFrameDocuments(frameDocument, visitedDocuments = new WeakSet()) {
  if (visitedDocuments.has(frameDocument)) return;
  visitedDocuments.add(frameDocument);
  frameDocument.querySelectorAll('iframe').forEach(iframe => {
    registerCustomCursorFrame(iframe);
    const nestedDocument = iframe.contentDocument;
    if (!nestedDocument || !nestedDocument.documentElement) return;
    updateCustomCursorFrameStyle(nestedDocument);
    syncCustomCursorFrameDocuments(nestedDocument, visitedDocuments);
  });
}

function registerCustomCursorFrame(iframe) {
  if (customCursorObservedFrames.has(iframe)) return;
  customCursorObservedFrames.add(iframe);
  const connectFrameDocument = () => {
    const frameDocument = iframe.contentDocument;
    const frameWindow = iframe.contentWindow;
    if (!frameDocument || !frameWindow || !frameDocument.documentElement) return;
    updateCustomCursorFrameStyle(frameDocument);
    if (customCursorFrameDocuments.has(frameDocument)) return;
    customCursorFrameDocuments.add(frameDocument);
    frameDocument.addEventListener('pointermove', event => handleCustomCursorPointerMove(event, frameWindow));
    frameDocument.addEventListener('pointerover', event => updateCustomCursorHover(event.target));
    frameDocument.addEventListener('pointerout', event => {
      if (!event.relatedTarget) {
        customCursorElement.classList.remove('visible');
        customCursorPointerActive = false;
      }
    });
    observeCustomCursorFrames(frameDocument);
  };
  iframe.addEventListener('load', connectFrameDocument);
  connectFrameDocument();
}

function applyCustomCursorSettings() {
  if (!customCursorElement) return;
  const settings = getCustomCursorSettings();
  renderCustomCursorPreset(settings.preset);
  const useImage = settings.preset === 'custom' && Boolean(settings.image);
  const useGlyph = settings.preset === 'custom' && !useImage;
  customCursorElement.style.width = `${settings.size}px`;
  customCursorElement.style.height = `${settings.size}px`;
  customCursorElement.style.setProperty('--custom-cursor-color', settings.color);
  customCursorElement.style.setProperty('--custom-cursor-hover-color', settings.hoverColor);
  customCursorElement.dataset.preset = settings.preset;
  customCursorSvg.hidden = useImage || useGlyph;
  customCursorGlyph.hidden = !useGlyph;
  customCursorImage.hidden = !useImage;
  if (useGlyph) customCursorGlyph.textContent = settings.glyph || '✦';
  if (useImage) customCursorImage.src = settings.image;
  customCursorElement.classList.toggle('hovering', customCursorHovering);
  document.body.classList.toggle('custom-cursor-active', settings.enabled && customCursorPointerSupported);
  syncCustomCursorFrameDocuments(document);
  if (!settings.enabled || !customCursorPointerSupported) {
    customCursorElement.classList.remove('visible');
    customCursorPointerActive = false;
    if (customCursorFrame) cancelAnimationFrame(customCursorFrame);
    customCursorFrame = 0;
  }
}

function animateCustomCursor() {
  if (!customCursorPointerActive || !customCursorElement) {
    customCursorFrame = 0;
    return;
  }
  const distanceX = customCursorMouseX - customCursorX;
  const distanceY = customCursorMouseY - customCursorY;
  customCursorX += distanceX * 0.15;
  customCursorY += distanceY * 0.15;
  if (Math.abs(distanceX) > 0.1 || Math.abs(distanceY) > 0.1) {
    customCursorAngle = Math.atan2(distanceY, distanceX) * (180 / Math.PI);
  }
  const scale = customCursorHovering ? 1.4 : 1;
  customCursorElement.style.left = `${customCursorX}px`;
  customCursorElement.style.top = `${customCursorY}px`;
  customCursorElement.style.transform = `translate(-50%, -50%) rotate(${customCursorAngle}deg) scale(${scale})`;
  customCursorFrame = requestAnimationFrame(animateCustomCursor);
}

function initializeCustomCursor() {
  customCursorElement = document.createElement('div');
  customCursorElement.id = 'nebuliCustomCursor';
  customCursorElement.setAttribute('aria-hidden', 'true');
  customCursorSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  customCursorSvg.setAttribute('viewBox', '0 0 24 24');
  customCursorSvg.setAttribute('focusable', 'false');
  customCursorGlyph = document.createElement('span');
  customCursorGlyph.className = 'custom-cursor-glyph';
  customCursorImage = document.createElement('img');
  customCursorImage.alt = '';
  customCursorElement.append(customCursorSvg, customCursorGlyph, customCursorImage);
  document.body.appendChild(customCursorElement);
  const pointerMedia = window.matchMedia('(hover: hover) and (pointer: fine)');
  customCursorPointerSupported = pointerMedia.matches;
  pointerMedia.addEventListener('change', event => {
    customCursorPointerSupported = event.matches;
    applyCustomCursorSettings();
  });
  renderCustomCursorPreset(getCustomCursorSettings().preset);
  applyCustomCursorSettings();

  document.addEventListener('pointermove', event => handleCustomCursorPointerMove(event, window));
  document.addEventListener('pointerover', event => {
    updateCustomCursorHover(event.target instanceof Element ? event.target : null);
  });
  document.addEventListener('pointerout', event => {
    if (!event.relatedTarget) {
      customCursorElement.classList.remove('visible');
      customCursorPointerActive = false;
    }
  });
  observeCustomCursorFrames(document);
}

function hasAncestorCustomCursor() {
  if (window === window.top) return false;
  try {
    return Boolean(window.parent.document.getElementById('nebuliCustomCursor'));
  } catch (error) {
    if (error.name === 'SecurityError') return false;
    throw error;
  }
}

if (!hasAncestorCustomCursor()) initializeCustomCursor();
