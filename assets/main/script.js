const NEBULI_MODE_KEY = 'nebuli-mode';
const DEFAULT_NEBULI_MODE = 'os';
const GAMES_APP_URL = '/games.html?v=9';
const SCREEN_CLOAKING_FULLSCREEN_KEY = 'nebuli-screen-cloaking-fullscreen';
const SCREEN_CLOAKING_SHORTCUT_KEY = 'nebuli-screen-cloaking-shortcut';
const DEFAULT_SCREEN_CLOAKING_SHORTCUT = '`';
const KEYBOARD_SHORTCUTS_STORAGE_KEY = 'nebuli-keyboard-shortcuts';
const KEYBOARD_SHORTCUTS = [
  { id: 'startMenu', label: 'Open Start Menu', defaultBinding: { key: 'Alt', alt: false, ctrl: false, shift: false, meta: false } },
  { id: 'newTab', label: 'New Tab', defaultBinding: { key: 't', alt: true, ctrl: false, shift: false, meta: false } },
  { id: 'closeTab', label: 'Close Current Tab', defaultBinding: { key: 'w', alt: true, ctrl: false, shift: false, meta: false } },
  { id: 'newWindow', label: 'Open New Window', defaultBinding: { key: 'n', alt: true, ctrl: false, shift: false, meta: false } },
  { id: 'shortcuts', label: 'Open Shortcuts', defaultBinding: { key: '?', alt: true, ctrl: false, shift: true, meta: false } }
];
const HIDE_HOME_STATUS_KEY = 'nebuli-hide-home-status';
const HOME_STATUS_KEYS = {
  text: 'nebuli-home-status-text-visible',
  time: 'nebuli-home-status-time-visible',
  battery: 'nebuli-home-status-battery-visible'
};
const PRO_LICENSE_HASHES = new Set([
  'e74aee44047586331774643c0dbe094c95c368cf86c7c8156548e47f90f35ea7',
  'd0ba796d91a49164d7f978328fda75baa61323fa9e0f814f5407f9046d2ac011'
]);

let activeShortcutCapture = null;

function getKeyboardShortcutBindings() {
  const bindings = Object.fromEntries(KEYBOARD_SHORTCUTS.map(shortcut => [shortcut.id, shortcut.defaultBinding]));
  const storedBindings = localStorage.getItem(KEYBOARD_SHORTCUTS_STORAGE_KEY);
  if (!storedBindings) return bindings;

  try {
    const parsedBindings = JSON.parse(storedBindings);
    KEYBOARD_SHORTCUTS.forEach(shortcut => {
      const binding = parsedBindings[shortcut.id];
      if (binding && typeof binding.key === 'string' && binding.key &&
        ['alt', 'ctrl', 'shift', 'meta'].every(modifier => typeof binding[modifier] === 'boolean')) {
        bindings[shortcut.id] = binding;
      }
    });
  } catch (error) {
    console.error('Could not read saved keyboard shortcuts:', error);
  }
  return bindings;
}

function formatKeyboardShortcut(binding) {
  if (binding.key === 'Alt' && !binding.alt && !binding.ctrl && !binding.shift && !binding.meta) return 'Alt';
  const modifiers = [];
  if (binding.ctrl) modifiers.push('Ctrl');
  if (binding.alt) modifiers.push('Alt');
  if (binding.shift && binding.key !== '?') modifiers.push('Shift');
  if (binding.meta) modifiers.push('Meta');
  const key = binding.key === ' ' ? 'Space' : binding.key.length === 1 ? binding.key.toUpperCase() : binding.key;
  return [...modifiers, key].join(' + ');
}

function updateKeyboardShortcutLabels() {
  const bindings = getKeyboardShortcutBindings();
  document.querySelectorAll('.keyboard-shortcut-capture').forEach(button => {
    const binding = bindings[button.dataset.shortcutAction];
    if (binding && button !== activeShortcutCapture?.button) {
      button.textContent = formatKeyboardShortcut(binding);
    }
  });
}

function saveKeyboardShortcutBinding(action, binding) {
  const bindings = getKeyboardShortcutBindings();
  if (!bindings[action]) return;
  bindings[action] = binding;
  localStorage.setItem(KEYBOARD_SHORTCUTS_STORAGE_KEY, JSON.stringify(bindings));
  updateKeyboardShortcutLabels();
}

function isKeyboardShortcutMatch(event, binding) {
  const keyMatches = event.key.toLowerCase() === binding.key.toLowerCase() ||
    (binding.key === '?' && event.key === '/');
  const shiftMatches = event.shiftKey === binding.shift ||
    (binding.key === '?' && event.key === '/' && !event.shiftKey);
  return keyMatches && event.altKey === binding.alt && event.ctrlKey === binding.ctrl &&
    shiftMatches && event.metaKey === binding.meta;
}

let nebuliProActive = false;

async function checkNebuliProSession() {
  const storedKey = localStorage.getItem('nbli-pro');
  if (!storedKey) return false;

  const message = new TextEncoder().encode(storedKey.trim());
  const hashBuffer = await crypto.subtle.digest('SHA-256', message);
  const hash = Array.from(new Uint8Array(hashBuffer), byte => byte.toString(16).padStart(2, '0')).join('');
  if (PRO_LICENSE_HASHES.has(hash)) return true;

  localStorage.removeItem('nbli-pro');
  return false;
}

function isHomeStatusVisible(status) {
  const storedValue = localStorage.getItem(HOME_STATUS_KEYS[status]);
  if (storedValue !== null) return storedValue === 'true';
  return status === 'battery' || localStorage.getItem(HIDE_HOME_STATUS_KEY) !== 'true';
}

function applyHomeStatusVisibility() {
  const statusItems = [
    { key: 'text', id: 'nebuliText' },
    { key: 'time', id: 'centerTime' },
    { key: 'battery', id: 'centerBattery' }
  ];
  statusItems.forEach(item => {
    const element = document.getElementById(item.id);
    if (element) element.hidden = nebuliProActive && !isHomeStatusVisible(item.key);
  });
  document.querySelectorAll('.home-status-visibility').forEach(checkbox => {
    checkbox.checked = nebuliProActive && isHomeStatusVisible(checkbox.dataset.homeStatus);
    checkbox.disabled = !nebuliProActive;
  });
}

checkNebuliProSession().then(isPro => {
  nebuliProActive = isPro;
  applyHomeStatusVisibility();
}).catch(error => {
  console.error('Could not verify Nebuli Pro status:', error);
  applyHomeStatusVisibility();
});

let screenCloakingStream = null;
let screenCloakingVideo = null;
let screenCloakingNativeFullscreen = false;

function getScreenCloakingShortcut() {
  return localStorage.getItem(SCREEN_CLOAKING_SHORTCUT_KEY) || DEFAULT_SCREEN_CLOAKING_SHORTCUT;
}

function isScreenCloakingFullscreenEnabled() {
  return localStorage.getItem(SCREEN_CLOAKING_FULLSCREEN_KEY) !== 'false';
}

function syncScreenCloakingButtons() {
  const sharing = Boolean(screenCloakingStream);
  document.querySelectorAll('.screen-cloaking-start').forEach(button => {
    button.disabled = sharing;
  });
  document.querySelectorAll('.screen-cloaking-stop').forEach(button => {
    button.disabled = !sharing;
  });
}

function getScreenCloakingVideo() {
  if (!screenCloakingVideo) {
    screenCloakingVideo = document.createElement('video');
    screenCloakingVideo.id = 'nebuliScreenCloakingVideo';
    screenCloakingVideo.autoplay = true;
    screenCloakingVideo.playsInline = true;
    screenCloakingVideo.muted = true;
    screenCloakingVideo.style.cssText = 'display:none;position:fixed;inset:0;width:100vw;height:100vh;object-fit:contain;background:#000;z-index:999999;pointer-events:none;';
    document.body.appendChild(screenCloakingVideo);
  }
  return screenCloakingVideo;
}

function attachScreenCloakingStream(stream) {
  if (screenCloakingStream && screenCloakingStream !== stream) {
    stopScreenCloaking();
  }
  screenCloakingStream = stream;
  getScreenCloakingVideo().srcObject = stream;
  const videoTrack = stream.getVideoTracks()[0];
  if (videoTrack) videoTrack.addEventListener('ended', stopScreenCloaking, { once: true });
  syncScreenCloakingButtons();
}

async function startScreenCloaking() {
  if (screenCloakingStream) return;
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    attachScreenCloakingStream(stream);
  } catch (error) {
    console.error('Could not start screen sharing:', error);
  }
}

function stopScreenCloaking() {
  const stream = screenCloakingStream;
  screenCloakingStream = null;
  if (stream) stream.getTracks().forEach(track => track.stop());
  if (screenCloakingVideo) screenCloakingVideo.srcObject = null;
  hideScreenCloakingVideo();
  syncScreenCloakingButtons();
}

function showScreenCloakingVideo() {
  if (!screenCloakingStream) return;
  const video = getScreenCloakingVideo();
  video.style.display = 'block';
  if (isScreenCloakingFullscreenEnabled()) {
    screenCloakingNativeFullscreen = true;
    document.documentElement.requestFullscreen?.().catch(() => {});
  }
}

function hideScreenCloakingVideo() {
  if (screenCloakingVideo) screenCloakingVideo.style.display = 'none';
  if (screenCloakingNativeFullscreen && document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {});
  }
  screenCloakingNativeFullscreen = false;
}

function toggleScreenCloakingVideo() {
  if (!screenCloakingStream) return;
  if (screenCloakingVideo && screenCloakingVideo.style.display !== 'none') {
    hideScreenCloakingVideo();
  } else {
    showScreenCloakingVideo();
  }
}

window.nebuliScreenCloaking = {
  attachStream: attachScreenCloakingStream,
  stop: stopScreenCloaking,
  toggle: toggleScreenCloakingVideo,
  isActive: () => Boolean(screenCloakingStream)
};

document.addEventListener('keydown', event => {
  if (activeShortcutCapture) return;
  if (event.target.closest?.('.screen-cloaking-shortcut')) return;
  if (event.key === getScreenCloakingShortcut()) {
    event.preventDefault();
    toggleScreenCloakingVideo();
  }
});

function getNebuliMode() {
  return localStorage.getItem(NEBULI_MODE_KEY) || DEFAULT_NEBULI_MODE;
}

function setNebuliMode(mode) {
  localStorage.setItem(NEBULI_MODE_KEY, mode);
}

function playIntroSequence(onFadeStart) {
  const overlay = document.createElement('div');
  overlay.id = 'introOverlay';
  overlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: black;
    z-index: 99999;
    display: flex;
    align-items: center;
    justify-content: center;
  `;

  const iframe = document.createElement('iframe');
  iframe.src = '/intro.html';
  iframe.style.cssText = `
    width: 100%;
    height: 100%;
    border: none;
    margin: 0;
    padding: 0;
  `;

  overlay.appendChild(iframe);
  document.body.appendChild(overlay);

  setTimeout(() => {
    if (typeof onFadeStart === 'function') {
      onFadeStart();
    }
    overlay.style.transition = 'opacity 1s ease-out';
    overlay.style.opacity = '0';
    setTimeout(() => {
      overlay.style.display = 'none';
      overlay.remove();
    }, 1000);
  }, 6000);
}

function revealNebuliRootIframe() {
  const rootFrameContainer = document.getElementById('nebuliRootFrameContainer');
  if (rootFrameContainer) {
    rootFrameContainer.style.display = 'block';
  }
}

function removeModeSwitchCover() {
  const modeSwitchCover = document.getElementById('modeSwitchCover');
  if (modeSwitchCover) {
    modeSwitchCover.style.transition = 'opacity 0.4s ease-out';
    modeSwitchCover.style.opacity = '0';
    setTimeout(() => {
      modeSwitchCover.remove();
    }, 400);
  }
}

if (sessionStorage.getItem('nebuli-mode-switch') === '1') {
  sessionStorage.removeItem('nebuli-mode-switch');
  if (getNebuliMode() === 'root') {
    revealNebuliRootIframe();
  }
  window.addEventListener('DOMContentLoaded', removeModeSwitchCover);
} else {
  playIntroSequence(() => {
    if (getNebuliMode() === 'root') {
      revealNebuliRootIframe();
    }
  });
}

const settingsTemplate = document.getElementById('settingsTemplate');

const wrapper = document.getElementById('wrapper');
const tabs = document.getElementById('tabs');
const resizeHandle = document.getElementById('resize-handle');
const minimizeBubble = document.getElementById('minimizeBubble');
const startMenuContainer = document.getElementById('startMenuContainer');
const startMenuBtn = document.getElementById('startMenuBtn');

const frameContainer = document.getElementById("nebuliRootFrameContainer");

function switchToRootMode() {
  setNebuliMode('root');
  sessionStorage.setItem('nebuli-mode-switch', '1');
  playIntroSequence(() => {
    window.location.href = '/nbli-root.html';
  });
}

let wrapperDragState = {
  dragging: false,
  dragOffsetX: 0,
  dragOffsetY: 0,
  targetX: 0,
  targetY: 0,
  currentX: 0,
  currentY: 0,
  animationFrameId: null
};

let bubbleDragState = {
  dragging: false,
  bubbleOffsetX: 0,
  bubbleOffsetY: 0,
  targetX: 0,
  targetY: 0,
  currentX: 0,
  currentY: 0,
  animationFrameId: null
};

let tabDragOffsetX = 0;
let tabPlaceholder = null;
let tabDragging = false;

let appWindows = {};
let appWindowCounter = 0;
let maxZIndex = 105;

let startMenuOpen = false;
let startMenuAnimation = null;

const WINDOW_WIDTH = 900;
const WINDOW_HEIGHT = 650;

const CUSTOM_PROTOCOL = 'nebuli://';
const PROXY_EMBED_URL = '/embed.html#';

const REDIRECTS = {
};

const NEBULI_ROOT_POPUP_SEEN_KEY = 'nebuli-root-popup-seen';

window.addEventListener('load', () => {
  if (localStorage.getItem(NEBULI_ROOT_POPUP_SEEN_KEY) === 'true') return;
  const showNotification = () => {
    window.dispatchEvent(new CustomEvent('nebuli-notification', {
      detail: {
        id: 'nebuli-root',
        title: 'Nebuli Root',
        message: 'Not a big fan of the OS look?',
        actionLabel: 'Try Nebuli Root',
        action: 'settings'
      }
    }));
  };
  if (document.getElementById('introOverlay')) {
    window.setTimeout(showNotification, 7200);
  } else {
    window.setTimeout(showNotification, 800);
  }
});

function updateWrapperPosition() {
  const dx = wrapperDragState.targetX - wrapperDragState.currentX;
  const dy = wrapperDragState.targetY - wrapperDragState.currentY;
  
  if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
    wrapperDragState.currentX += dx * 0.85;
    wrapperDragState.currentY += dy * 0.85;
    
    wrapper.style.left = wrapperDragState.currentX + 'px';
    wrapper.style.top = wrapperDragState.currentY + 'px';
    
    wrapperDragState.animationFrameId = requestAnimationFrame(updateWrapperPosition);
  } else {
    wrapperDragState.currentX = wrapperDragState.targetX;
    wrapperDragState.currentY = wrapperDragState.targetY;
    wrapper.style.left = wrapperDragState.targetX + 'px';
    wrapper.style.top = wrapperDragState.targetY + 'px';
    
    if (wrapperDragState.animationFrameId) {
      cancelAnimationFrame(wrapperDragState.animationFrameId);
      wrapperDragState.animationFrameId = null;
    }
  }
}

function updateBubblePosition() {
  const dx = bubbleDragState.targetX - bubbleDragState.currentX;
  const dy = bubbleDragState.targetY - bubbleDragState.currentY;
  
  if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
    bubbleDragState.currentX += dx * 0.85;
    bubbleDragState.currentY += dy * 0.85;
    
    minimizeBubble.style.left = bubbleDragState.currentX + 'px';
    minimizeBubble.style.top = bubbleDragState.currentY + 'px';
    
    bubbleDragState.animationFrameId = requestAnimationFrame(updateBubblePosition);
  } else {
    bubbleDragState.currentX = bubbleDragState.targetX;
    bubbleDragState.currentY = bubbleDragState.targetY;
    minimizeBubble.style.left = bubbleDragState.targetX + 'px';
    minimizeBubble.style.top = bubbleDragState.targetY + 'px';
    
    if (bubbleDragState.animationFrameId) {
      cancelAnimationFrame(bubbleDragState.animationFrameId);
      bubbleDragState.animationFrameId = null;
    }
  }
}

function raiseWindowToTop(element) {
  maxZIndex++;
  element.style.zIndex = maxZIndex;
  requestAnimationFrame(refreshTaskbarWindowIndicators);
}

let appWindowDragStates = {};

function setupWindowDrag(windowElement, headerElement, windowId) {
  if (!appWindowDragStates[windowId]) {
    appWindowDragStates[windowId] = {
      dragging: false,
      dragOffsetX: 0,
      dragOffsetY: 0,
      startPointerY: 0,
      targetX: 0,
      targetY: 0,
      currentX: 0,
      currentY: 0,
      animationFrameId: null
    };
  }

  function updateWindowPosition() {
    const state = appWindowDragStates[windowId];
    if (!state) return;
    const dx = state.targetX - state.currentX;
    const dy = state.targetY - state.currentY;
    
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
      state.currentX += dx * 0.85;
      state.currentY += dy * 0.85;
      
      windowElement.style.left = state.currentX + 'px';
      windowElement.style.top = state.currentY + 'px';
      
      state.animationFrameId = requestAnimationFrame(updateWindowPosition);
    } else {
      state.currentX = state.targetX;
      state.currentY = state.targetY;
      windowElement.style.left = state.targetX + 'px';
      windowElement.style.top = state.targetY + 'px';
      
      if (state.animationFrameId) {
        cancelAnimationFrame(state.animationFrameId);
        state.animationFrameId = null;
      }
    }
  }

  headerElement.addEventListener('pointerdown', e => {
    const state = appWindowDragStates[windowId];
    if (!state) return;
    state.dragging = true;
    const rect = windowElement.getBoundingClientRect();
    state.dragOffsetX = e.clientX - rect.left;
    state.dragOffsetY = e.clientY - rect.top;
    state.startPointerY = e.clientY;
    
    state.currentX = rect.left;
    state.currentY = rect.top;
    state.targetX = rect.left;
    state.targetY = rect.top;
    
    headerElement.style.cursor = 'grabbing';
    raiseWindowToTop(windowElement);
    e.preventDefault();
  });

  document.addEventListener('pointermove', e => {
    const state = appWindowDragStates[windowId];
    if (!state || !state.dragging) return;

    const maximizeDropZone = document.getElementById('windowMaximizeDropZone');
    if (maximizeDropZone) {
      maximizeDropZone.classList.toggle('active', e.clientY <= 16);
    }

    const windowData = appWindows[windowId];
    if (windowData && windowData.maximized && e.clientY > state.startPointerY + 10) {
      const maximizedRect = windowElement.getBoundingClientRect();
      const horizontalRatio = (e.clientX - maximizedRect.left) / maximizedRect.width;
      maximizeAppWindow(windowId);
      const restoredRect = windowElement.getBoundingClientRect();
      state.currentX = restoredRect.left;
      state.currentY = restoredRect.top;
      state.dragOffsetX = windowElement.offsetWidth * Math.max(0, Math.min(1, horizontalRatio));
    }
    
    let newLeft = e.clientX - state.dragOffsetX;
    let newTop = e.clientY - state.dragOffsetY;
    
    const maxLeft = window.innerWidth - windowElement.offsetWidth;
    const maxTop = window.innerHeight - windowElement.offsetHeight;
    
    if (newLeft < 0) newLeft = 0;
    if (newTop < 0) newTop = 0;
    if (newLeft > maxLeft) newLeft = maxLeft;
    if (newTop > maxTop) newTop = maxTop;
    
    state.targetX = newLeft;
    state.targetY = newTop;
    
    if (!state.animationFrameId) {
      state.animationFrameId = requestAnimationFrame(updateWindowPosition);
    }
  });

  document.addEventListener('pointerup', e => {
    const state = appWindowDragStates[windowId];
    if (state && state.dragging) {
      state.dragging = false;
      headerElement.style.cursor = 'grab';

      const maximizeDropZone = document.getElementById('windowMaximizeDropZone');
      if (maximizeDropZone) maximizeDropZone.classList.remove('active');

      const windowData = appWindows[windowId];
      if (e.clientY <= 16 && windowData && !windowData.maximized) {
        if (state.animationFrameId) {
          cancelAnimationFrame(state.animationFrameId);
          state.animationFrameId = null;
        }
        state.currentX = state.targetX;
        state.currentY = state.targetY;
        windowElement.style.left = state.targetX + 'px';
        windowElement.style.top = state.targetY + 'px';
        maximizeAppWindow(windowId);
      }
    }
  });
}

let appWindowResizeStates = {};

function setupWindowResize(windowElement, windowId) {
  if (!appWindowResizeStates[windowId]) {
    appWindowResizeStates[windowId] = {
      resizing: false,
      startX: 0,
      startY: 0,
      startWidth: 0,
      startHeight: 0,
      targetWidth: 0,
      targetHeight: 0,
      currentWidth: 0,
      currentHeight: 0,
      animationFrameId: null
    };
  }

  const resizeHandle = document.createElement('div');
  resizeHandle.style.cssText = `
    position: absolute;
    bottom: 0;
    right: 0;
    width: 20px;
    height: 20px;
    cursor: nwse-resize;
    z-index: 200;
  `;

  windowElement.appendChild(resizeHandle);

  function updateWindowSize() {
    const state = appWindowResizeStates[windowId];
    if (!state) return;
    const dw = state.targetWidth - state.currentWidth;
    const dh = state.targetHeight - state.currentHeight;
    
    if (Math.abs(dw) > 0.5 || Math.abs(dh) > 0.5) {
      state.currentWidth += dw * 0.85;
      state.currentHeight += dh * 0.85;
      
      windowElement.style.width = state.currentWidth + 'px';
      windowElement.style.height = state.currentHeight + 'px';
      
      state.animationFrameId = requestAnimationFrame(updateWindowSize);
    } else {
      state.currentWidth = state.targetWidth;
      state.currentHeight = state.targetHeight;
      windowElement.style.width = state.targetWidth + 'px';
      windowElement.style.height = state.targetHeight + 'px';
      
      if (state.animationFrameId) {
        cancelAnimationFrame(state.animationFrameId);
        state.animationFrameId = null;
      }
    }
  }

  resizeHandle.addEventListener('pointerdown', e => {
    const state = appWindowResizeStates[windowId];
    if (!state) return;
    state.resizing = true;
    state.startX = e.clientX;
    state.startY = e.clientY;
    state.startWidth = windowElement.offsetWidth;
    state.startHeight = windowElement.offsetHeight;
    state.currentWidth = state.startWidth;
    state.currentHeight = state.startHeight;
    state.targetWidth = state.startWidth;
    state.targetHeight = state.startHeight;
    e.preventDefault();
    resizeHandle.setPointerCapture(e.pointerId);
  });

  resizeHandle.addEventListener('pointermove', e => {
    const state = appWindowResizeStates[windowId];
    if (!state || !state.resizing) return;
    
    let newWidth = state.startWidth + (e.clientX - state.startX);
    let newHeight = state.startHeight + (e.clientY - state.startY);
    
    if (newWidth < 300) newWidth = 300;
    if (newHeight < 200) newHeight = 200;
    if (newWidth > window.innerWidth) newWidth = window.innerWidth;
    if (newHeight > window.innerHeight) newHeight = window.innerHeight;
    
    state.targetWidth = newWidth;
    state.targetHeight = newHeight;
    
    if (!state.animationFrameId) {
      state.animationFrameId = requestAnimationFrame(updateWindowSize);
    }
  });

  resizeHandle.addEventListener('pointerup', e => {
    const state = appWindowResizeStates[windowId];
    if (state) {
      state.resizing = false;
    }
    try { resizeHandle.releasePointerCapture(e.pointerId); } catch {}
  });
}

function createAppWindow(url, title, showUrl, iconUrl) {
  appWindowCounter++;
  const windowId = 'appWindow' + appWindowCounter;
  
  const windowElement = document.createElement('div');
  windowElement.id = windowId;
  windowElement.style.cssText = `
    position: absolute;
    top: ${100 + appWindowCounter * 40}px;
    left: ${100 + appWindowCounter * 40}px;
    width: ${WINDOW_WIDTH}px;
    height: ${WINDOW_HEIGHT}px;
    border-radius: 12px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    background: rgba(255, 255, 255, 0.08);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 10px 30px rgba(0, 0, 0, 0.7);
    user-select: none;
    z-index: ${maxZIndex};
    transition: none;
    min-width: 300px;
    min-height: 200px;
    border: 1px solid rgba(255, 255, 255, 0.3);
    opacity: 0;
    animation: fadeInApp 0.3s ease-out forwards;
  `;

  const style = document.createElement('style');
  style.textContent = `
    @keyframes fadeInApp {
      from {
        opacity: 0;
      }
      to {
        opacity: 1;
      }
    }
  `;
  if (!document.querySelector('style[data-fade-in-app]')) {
    style.setAttribute('data-fade-in-app', 'true');
    document.head.appendChild(style);
  }

  const headerElement = document.createElement('div');
  headerElement.style.cssText = `
    background: rgba(238, 238, 238, 0.2);
    height: 32px;
    cursor: grab;
    user-select: none;
    z-index: 106;
    flex-shrink: 0;
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border-radius: 16px 16px 0 0;
    border: 1px solid rgba(255, 255, 255, 0.3);
    box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    display: flex;
    align-items: center;
    padding: 0 14px;
    gap: 8px;
  `;

  const trafficLights = document.createElement('div');
  trafficLights.style.cssText = `
    display: flex;
    gap: 8px;
  `;

  const closeLight = document.createElement('div');
  closeLight.style.cssText = `
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #ff605c;
    cursor: pointer;
  `;
  closeLight.addEventListener('click', () => closeAppWindow(windowId));

  const minLight = document.createElement('div');
  minLight.style.cssText = `
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #ffbd44;
    cursor: pointer;
  `;
  minLight.addEventListener('click', () => minimizeAppWindow(windowId));

  const maxLight = document.createElement('div');
  maxLight.style.cssText = `
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #00ca4e;
    cursor: pointer;
  `;
  maxLight.addEventListener('click', () => maximizeAppWindow(windowId));

  trafficLights.appendChild(closeLight);
  trafficLights.appendChild(minLight);
  trafficLights.appendChild(maxLight);

  const titleSpan = document.createElement('span');
  titleSpan.className = 'app-window-title';
  titleSpan.textContent = title;
  titleSpan.style.cssText = `
    flex: 1;
    text-align: center;
    font-size: 13px;
    color: #333;
    font-weight: 500;
  `;

  headerElement.appendChild(trafficLights);
  headerElement.appendChild(titleSpan);

  const viewElement = document.createElement('div');
  viewElement.style.cssText = `
    flex: 1;
    position: relative;
    z-index: 109;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
  `;

  const contentContainer = document.createElement('div');
  contentContainer.style.cssText = `
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-direction: column;
  `;

  const iframe = document.createElement('iframe');
  iframe.src = url;
  iframe.addEventListener('focus', () => raiseWindowToTop(windowElement));
  iframe.style.cssText = `
    width: 100%;
    height: 100%;
    border: none;
    margin: 0;
    padding: 0;
  `;

  const titleDisplay = document.createElement('div');
  titleDisplay.textContent = title;
  titleDisplay.style.cssText = `
    font-size: 24px;
    color: #fff;
    font-weight: 600;
    text-align: center;
    position: absolute;
    pointer-events: none;
    display: none;
  `;

  contentContainer.appendChild(iframe);
  contentContainer.appendChild(titleDisplay);
  viewElement.appendChild(contentContainer);

  windowElement.appendChild(headerElement);
  windowElement.appendChild(viewElement);
  document.body.appendChild(windowElement);

  setupWindowDrag(windowElement, headerElement, windowId);
  setupWindowResize(windowElement, windowId);

  windowElement.addEventListener('pointerdown', () => {
    raiseWindowToTop(windowElement);
  });

  appWindows[windowId] = {
    element: windowElement,
    url: url,
    title: title,
    showUrl: showUrl,
    iconUrl: iconUrl,
    iframe: iframe,
    minimized: false,
    maximized: false
  };

  raiseWindowToTop(windowElement);

  return windowId;
}

function createSettingsAppWindow(title, showUrl, iconUrl) {
  appWindowCounter++;
  const windowId = 'appWindow' + appWindowCounter;

  const windowElement = document.createElement('div');
  windowElement.id = windowId;
  windowElement.style.cssText = `
    position: absolute;
    top: ${100 + appWindowCounter * 40}px;
    left: ${100 + appWindowCounter * 40}px;
    width: ${WINDOW_WIDTH}px;
    height: ${WINDOW_HEIGHT}px;
    border-radius: 12px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    background: rgba(255, 255, 255, 0.08);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 10px 30px rgba(0, 0, 0, 0.7);
    user-select: none;
    z-index: ${maxZIndex};
    transition: none;
    min-width: 300px;
    min-height: 200px;
    border: 1px solid rgba(255, 255, 255, 0.3);
    opacity: 0;
    animation: fadeInApp 0.3s ease-out forwards;
  `;

  const style = document.createElement('style');
  style.textContent = `
    @keyframes fadeInApp {
      from {
        opacity: 0;
      }
      to {
        opacity: 1;
      }
    }
  `;
  if (!document.querySelector('style[data-fade-in-app]')) {
    style.setAttribute('data-fade-in-app', 'true');
    document.head.appendChild(style);
  }

  const headerElement = document.createElement('div');
  headerElement.style.cssText = `
    background: rgba(238, 238, 238, 0.2);
    height: 32px;
    cursor: grab;
    user-select: none;
    z-index: 106;
    flex-shrink: 0;
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border-radius: 16px 16px 0 0;
    border: 1px solid rgba(255, 255, 255, 0.3);
    box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    display: flex;
    align-items: center;
    padding: 0 14px;
    gap: 8px;
  `;

  const trafficLights = document.createElement('div');
  trafficLights.style.cssText = `
    display: flex;
    gap: 8px;
  `;

  const closeLight = document.createElement('div');
  closeLight.style.cssText = `
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #ff605c;
    cursor: pointer;
  `;
  closeLight.addEventListener('click', () => closeAppWindow(windowId));

  const minLight = document.createElement('div');
  minLight.style.cssText = `
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #ffbd44;
    cursor: pointer;
  `;
  minLight.addEventListener('click', () => minimizeAppWindow(windowId));

  const maxLight = document.createElement('div');
  maxLight.style.cssText = `
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #00ca4e;
    cursor: pointer;
  `;
  maxLight.addEventListener('click', () => maximizeAppWindow(windowId));

  trafficLights.appendChild(closeLight);
  trafficLights.appendChild(minLight);
  trafficLights.appendChild(maxLight);

  const titleSpan = document.createElement('span');
  titleSpan.textContent = title;
  titleSpan.style.cssText = `
    flex: 1;
    text-align: center;
    font-size: 13px;
    color: #333;
    font-weight: 500;
  `;

  headerElement.appendChild(trafficLights);
  headerElement.appendChild(titleSpan);

  const viewElement = document.createElement('div');
  viewElement.style.cssText = `
    flex: 1;
    position: relative;
    z-index: 109;
    overflow: hidden;
    display: block;
  `;

  const settingsView = document.createElement('div');
  settingsView.className = 'app-window-settings-view';
  settingsView.id = windowId + 'SettingsView';

  const settingsPage = document.createElement('div');
  settingsPage.className = 'settings-page';

  const settingsContent = settingsTemplate.cloneNode(true);
  settingsContent.removeAttribute('id');
  settingsContent.classList.add('settings-layout');
  settingsContent.style.display = 'block';
  settingsPage.appendChild(settingsContent);
  settingsView.appendChild(settingsPage);
  viewElement.appendChild(settingsView);

  windowElement.appendChild(headerElement);
  windowElement.appendChild(viewElement);
  document.body.appendChild(windowElement);

  setupWindowDrag(windowElement, headerElement, windowId);
  setupWindowResize(windowElement, windowId);

  windowElement.addEventListener('pointerdown', () => {
    raiseWindowToTop(windowElement);
  });

  appWindows[windowId] = {
    element: windowElement,
    url: showUrl,
    title: title,
    showUrl: showUrl,
    iconUrl: iconUrl,
    iframe: null,
    minimized: false,
    maximized: false
  };

  setupSettingsBindings(settingsPage);

  raiseWindowToTop(windowElement);

  return windowId;
}

function closeAppWindow(windowId) {
  const windowData = appWindows[windowId];
  if (windowData) {
    windowData.element.remove();
    delete appWindowDragStates[windowId];
    delete appWindowResizeStates[windowId];
    delete appWindows[windowId];
    refreshTaskbarWindowIndicators();
  }
}

function minimizeAppWindow(windowId) {
  const windowData = appWindows[windowId];
  if (windowData) {
    windowData.element.style.display = 'none';
    windowData.minimized = true;
    refreshTaskbarWindowIndicators();
  }
}

function maximizeAppWindow(windowId) {
  const windowData = appWindows[windowId];
  if (windowData) {
    if (!windowData.maximized) {
      windowData.previousState = {
        width: windowData.element.style.width,
        height: windowData.element.style.height,
        top: windowData.element.style.top,
        left: windowData.element.style.left,
        borderRadius: windowData.element.style.borderRadius
      };
      windowData.element.style.width = '100vw';
      windowData.element.style.height = '100vh';
      windowData.element.style.top = '0';
      windowData.element.style.left = '0';
      windowData.element.style.borderRadius = '0';
      windowData.maximized = true;
    } else {
      if (windowData.previousState) {
        windowData.element.style.width = windowData.previousState.width;
        windowData.element.style.height = windowData.previousState.height;
        windowData.element.style.top = windowData.previousState.top;
        windowData.element.style.left = windowData.previousState.left;
        windowData.element.style.borderRadius = windowData.previousState.borderRadius;
      }
      windowData.maximized = false;
    }
  }
}

function restoreAppWindow(windowId) {
  const windowData = appWindows[windowId];
  if (windowData) {
    windowData.element.style.display = 'flex';
    windowData.minimized = false;
    raiseWindowToTop(windowData.element);
  }
}

function toggleStartMenu() {
  if (startMenuOpen) {
    closeStartMenu();
  } else {
    const startMenuFrame = document.getElementById('startMenuFrame');
    if (startMenuFrame) {
      const startMenuUrl = new URL(startMenuFrame.src, window.location.href);
      startMenuUrl.searchParams.set('_', Date.now().toString());
      startMenuFrame.src = startMenuUrl.toString();
    }
    startMenuContainer.style.display = 'block';
    startMenuOpen = true;
    raiseWindowToTop(startMenuContainer);
    animateStartMenu(true);
  }
}

function animateStartMenu(opening) {
  const currentStyle = getComputedStyle(startMenuContainer);
  const currentFrame = {
    opacity: currentStyle.opacity,
    transform: currentStyle.transform
  };
  const isInterruptingAnimation = startMenuAnimation !== null;

  if (startMenuAnimation) {
    startMenuAnimation.cancel();
  }

  const from = opening && !isInterruptingAnimation
    ? { opacity: 0, transform: 'translate(-50%, 24px) scale(0.96)' }
    : currentFrame;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  startMenuAnimation = startMenuContainer.animate(
    opening
      ? [from, { opacity: 1, transform: 'translateX(-50%)' }]
      : [from, { opacity: 0, transform: 'translate(-50%, 24px) scale(0.96)' }],
    {
      duration: reducedMotion ? 1 : opening ? 260 : 180,
      easing: opening ? 'cubic-bezier(0.2, 0.8, 0.2, 1)' : 'ease-in',
      fill: 'forwards'
    }
  );

  startMenuAnimation.onfinish = () => {
    if (!opening && !startMenuOpen) {
      startMenuContainer.style.display = 'none';
    }
    startMenuAnimation.cancel();
    startMenuAnimation = null;
  };
}

function closeStartMenu() {
  if (startMenuOpen) {
    startMenuOpen = false;
    animateStartMenu(false);
  }
}

window.addEventListener('message', (event) => {
  if (event.data && event.data.type) {
    if (event.data.type === 'open_internet') {
      closeStartMenu();
      const iconUrl = TASKBAR_DEFAULT_ICONS.browserBtn.icon;
      addTab('/search.html', 'New Tab', 'nebuli://search', iconUrl);
      wrapper.style.display = 'flex';
      minimizeBubble.style.display = 'none';
      raiseWindowToTop(wrapper);
    } 
    else if (event.data.type === 'open_games') {
      closeStartMenu();
      const iconUrl = TASKBAR_DEFAULT_ICONS.gamesBtn.icon;
      if (appWindowStates.games && appWindows[appWindowStates.games]) {
        const windowData = appWindows[appWindowStates.games];
        if (windowData.minimized) {
          restoreAppWindow(appWindowStates.games);
        } else {
          raiseWindowToTop(windowData.element);
        }
      } else {
        appWindowStates.games = createAppWindow(GAMES_APP_URL, 'Games', 'nebuli://games', iconUrl);
      }
    }
    else if (event.data.type === 'open_tools') {
      closeStartMenu();
      openToolApp(event.data.detail);
    }
    else if (event.data.type === 'open_files') {
      closeStartMenu();
      const iconUrl = TASKBAR_DEFAULT_ICONS.filesBtn.icon;
      if (appWindowStates.files && appWindows[appWindowStates.files]) {
        const windowData = appWindows[appWindowStates.files];
        if (windowData.minimized) {
          restoreAppWindow(appWindowStates.files);
        } else {
          raiseWindowToTop(windowData.element);
        }
      } else {
        appWindowStates.files = createAppWindow('/files.html', 'Files', 'nebuli://files', iconUrl);
      }
    }
    else if (event.data.type === 'open_settings') {
      closeStartMenu();
      openSettingsWindow();
    }
    else if (event.data.type === 'open_more') {
      closeStartMenu();
      const iconUrl = TASKBAR_DEFAULT_ICONS.moreBtn.icon;
      if (appWindowStates.more && appWindows[appWindowStates.more]) {
        const windowData = appWindows[appWindowStates.more];
        if (windowData.minimized) {
          restoreAppWindow(appWindowStates.more);
        } else {
          raiseWindowToTop(windowData.element);
        }
      } else {
        appWindowStates.more = createAppWindow('/more.html', 'More', 'nebuli://more', iconUrl);
      }
    }
    else if (event.data.type === 'open_specific_game') {
      closeStartMenu();
      const iconUrl = TASKBAR_DEFAULT_ICONS.gamesBtn.icon;
      const gameSelection = event.data.detail;

      if (gameSelection && typeof gameSelection === 'object') {
        let windowData;
        if (appWindowStates.games && appWindows[appWindowStates.games]) {
          windowData = appWindows[appWindowStates.games];
          if (windowData.minimized) {
            restoreAppWindow(appWindowStates.games);
          } else {
            raiseWindowToTop(windowData.element);
          }
        } else {
          appWindowStates.games = createAppWindow(GAMES_APP_URL, 'Games', 'nebuli://games', iconUrl);
          windowData = appWindows[appWindowStates.games];
        }

        windowData.iframe.addEventListener('load', () => {
          windowData.iframe.contentWindow.postMessage(
            { type: 'open_game_in_frame', detail: gameSelection },
            window.location.origin
          );
        }, { once: true });
        windowData.iframe.src = GAMES_APP_URL;
        return;
      }

      const gamePath = gameSelection;
      if (appWindowStates.games && appWindows[appWindowStates.games]) {
        const windowData = appWindows[appWindowStates.games];
        windowData.iframe.src = gamePath;
        if (windowData.minimized) {
          restoreAppWindow(appWindowStates.games);
        } else {
          raiseWindowToTop(windowData.element);
        }
      } else {
        appWindowStates.games = createAppWindow(gamePath, 'Games', 'nebuli://games', iconUrl);
      }
    }
    else if (event.data.type === 'open_recent_game') {
      closeStartMenu();
      const iconUrl = TASKBAR_DEFAULT_ICONS.gamesBtn.icon;
      let windowData;
      if (appWindowStates.games && appWindows[appWindowStates.games]) {
        windowData = appWindows[appWindowStates.games];
        if (windowData.minimized) {
          restoreAppWindow(appWindowStates.games);
        } else {
          raiseWindowToTop(windowData.element);
        }
      } else {
        appWindowStates.games = createAppWindow(GAMES_APP_URL, 'Games', 'nebuli://games', iconUrl);
        windowData = appWindows[appWindowStates.games];
      }

      const sendRecentGame = () => windowData.iframe.contentWindow.postMessage(
        { type: 'open_recent_game_in_frame', detail: event.data.detail },
        window.location.origin
      );
      let gamesPageReady = false;
      try {
        gamesPageReady = new URL(windowData.iframe.contentWindow.location.href).pathname.endsWith('/games.html') &&
          windowData.iframe.contentDocument.readyState === 'complete';
      } catch {}
      if (gamesPageReady) {
        sendRecentGame();
      } else {
        windowData.iframe.addEventListener('load', sendRecentGame, { once: true });
        windowData.iframe.src = GAMES_APP_URL;
      }
    }
    else if (event.data.type === 'open_specific_file') {
      closeStartMenu();
      const filePath = event.data.detail;
      const iconUrl = TASKBAR_DEFAULT_ICONS.filesBtn.icon;
      
      const fileUrl = '/files.html?' + filePath;
      
      if (appWindowStates.files && appWindows[appWindowStates.files]) {
        const windowData = appWindows[appWindowStates.files];
        windowData.iframe.src = fileUrl;
        if (windowData.minimized) {
          restoreAppWindow(appWindowStates.files);
        } else {
          raiseWindowToTop(windowData.element);
        }
      } else {
        appWindowStates.files = createAppWindow(fileUrl, 'Files', 'nebuli://files', iconUrl);
      }
    }
    else if (event.data.type === 'close_start') {
      const startMenuFrameIframe = document.getElementById('startMenuFrame');
      if (startMenuFrameIframe && event.source === startMenuFrameIframe.contentWindow) {
        const tabToClose = document.querySelector('.tab.active');
        if (tabToClose) {
          const tabId = tabToClose.dataset.id;
          closeTab(tabId);
        }
      }
    }
  }
});

if (startMenuBtn) {
  startMenuBtn.addEventListener('click', () => {
    if (toolsTaskbarMode) {
      setToolsTaskbarMode(false);
      return;
    }
    toggleStartMenu();
  });
}

document.addEventListener('click', (e) => {
  if (startMenuOpen && !startMenuContainer.contains(e.target) && !startMenuBtn.contains(e.target)) {
    closeStartMenu();
  }
});

tabs.addEventListener('pointerdown', e => {
  if (wrapper.classList.contains('immersive-fullscreen')) return;
  const clickedTab = e.target.closest('.tab');
  const clickedTraffic = e.target.closest('.traffic');
  const clickedNewTab = e.target.closest('#newTab');
  const isInput = e.target.tagName === 'INPUT';
  const isTabClose = e.target.classList.contains('tab-close');
  if (clickedTab || clickedTraffic || clickedNewTab || isInput || isTabClose) return;
  
  wrapperDragState.dragging = true;
  const rect = wrapper.getBoundingClientRect();
  wrapperDragState.dragOffsetX = e.clientX - rect.left;
  wrapperDragState.dragOffsetY = e.clientY - rect.top;
  wrapperDragState.startPointerY = e.clientY;
  
  wrapperDragState.currentX = rect.left;
  wrapperDragState.currentY = rect.top;
  wrapperDragState.targetX = rect.left;
  wrapperDragState.targetY = rect.top;
  
  tabs.style.cursor = 'grabbing';
  wrapper.style.transition = 'none';
  wrapper.style.transform = 'none';
  raiseWindowToTop(wrapper);
  e.preventDefault();
});

document.addEventListener('pointermove', e => {
  if (!wrapperDragState.dragging) return;

  const maximizeDropZone = document.getElementById('windowMaximizeDropZone');
  if (maximizeDropZone) {
    maximizeDropZone.classList.toggle('active', e.clientY <= 16);
  }

  if (wrapper.classList.contains('fullscreen') && e.clientY > wrapperDragState.startPointerY + 10) {
    const horizontalRatio = e.clientX / wrapper.offsetWidth;
    toggleMaximize();
    wrapper.style.transform = 'none';
    const restoredRect = wrapper.getBoundingClientRect();
    wrapperDragState.currentX = restoredRect.left;
    wrapperDragState.currentY = restoredRect.top;
    wrapperDragState.dragOffsetX = wrapper.offsetWidth * Math.max(0, Math.min(1, horizontalRatio));
  }
  
  let newLeft = e.clientX - wrapperDragState.dragOffsetX;
  let newTop = e.clientY - wrapperDragState.dragOffsetY;
  
  const maxLeft = window.innerWidth - wrapper.offsetWidth;
  const maxTop = window.innerHeight - wrapper.offsetHeight;
  
  if (newLeft < 0) newLeft = 0;
  if (newTop < 0) newTop = 0;
  if (newLeft > maxLeft) newLeft = maxLeft;
  if (newTop > maxTop) newTop = maxTop;
  
  wrapperDragState.targetX = newLeft;
  wrapperDragState.targetY = newTop;
  
  if (!wrapperDragState.animationFrameId) {
    wrapperDragState.animationFrameId = requestAnimationFrame(updateWrapperPosition);
  }
});

document.addEventListener('pointerup', e => {
  if (wrapperDragState.dragging) {
    wrapperDragState.dragging = false;
    tabs.style.cursor = 'grab';
    wrapper.style.transition = '';

    const maximizeDropZone = document.getElementById('windowMaximizeDropZone');
    if (maximizeDropZone) maximizeDropZone.classList.remove('active');

    if (e.clientY <= 16 && !wrapper.classList.contains('fullscreen')) {
      if (wrapperDragState.animationFrameId) {
        cancelAnimationFrame(wrapperDragState.animationFrameId);
        wrapperDragState.animationFrameId = null;
      }
      wrapperDragState.currentX = wrapperDragState.targetX;
      wrapperDragState.currentY = wrapperDragState.targetY;
      wrapper.style.left = wrapperDragState.targetX + 'px';
      wrapper.style.top = wrapperDragState.targetY + 'px';
      toggleMaximize();
    }
  }
});

let resizing = false;
let startX, startY, startWidth, startHeight;

if (resizeHandle) {
  resizeHandle.addEventListener('pointerdown', e => {
    if (wrapper.classList.contains('fullscreen') || wrapper.classList.contains('immersive-fullscreen')) return;
    resizing = true;
    startX = e.clientX;
    startY = e.clientY;
    startWidth = wrapper.offsetWidth;
    startHeight = wrapper.offsetHeight;
    e.preventDefault();
    resizeHandle.setPointerCapture(e.pointerId);
  });

  resizeHandle.addEventListener('pointermove', e => {
    if (!resizing) return;
    let newWidth = startWidth + (e.clientX - startX);
    let newHeight = startHeight + (e.clientY - startY);
    if (newWidth < 300) newWidth = 300;
    if (newHeight < 200) newHeight = 200;
    if (newWidth > window.innerWidth) newWidth = window.innerWidth;
    if (newHeight > window.innerHeight) newHeight = window.innerHeight;
    wrapper.style.width = newWidth + 'px';
    wrapper.style.height = newHeight + 'px';
  });

  resizeHandle.addEventListener('pointerup', e => {
    resizing = false;
    try { resizeHandle.releasePointerCapture(e.pointerId); } catch {}
  });
}

const view = document.getElementById('view');
const backBtn = document.getElementById('backBtn');
const forwardBtn = document.getElementById('forwardBtn');
const reloadBtn = document.getElementById('reloadBtn');
const urlInput = document.getElementById('urlInput');
const newTabBtn = document.getElementById('newTab');
const fullscreenBtn = document.getElementById('fullscreenBtn');
const fullscreenIcon = document.getElementById('fullscreenIcon');

let histories = {};
let tabCounter = 0;

function setFavicon(url) {
  let link = document.getElementById('dynamicFavicon');
  if (!link) {
    link = document.createElement('link');
    link.id = 'dynamicFavicon';
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.href = url;
}

function truncateTitle(str) {
  if (!str) return '';
  if (str.length <= 5) return str;
  return str.slice(0, 5) + '...';
}

function getFavicon(url) {
  try {
    const u = new URL(url);
    return `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(u.href)}&size=128`;
  } catch {
    return '/assets/img/internet.svg';
  }
}

function decodeProxyUrl(url) {
  if (!url) return url;

  if (url.includes('/p/light/light/')) {
    try {
      let part = url.split('/p/light/light/')[1];
      if (!part) return url;
      let decoded = decodeURIComponent(part)
        .split('')
        .map((char, ind) => (ind % 2 ? String.fromCharCode(char.charCodeAt() ^ 2) : char))
        .join('');
      return decoded;
    } catch (e) { return url; }
  }

  if (url.includes('/p/sonic/s/')) {
    try {
      let part = url.split('/p/sonic/s/')[1];
      if (!part) return url;
      return decodeURIComponent(part);
    } catch (e) { return url; }
  }

  return url;
}

function getDecodedPageTitle(iframeElement) {
  try {
    const frameDoc = iframeElement.contentDocument || iframeElement.contentWindow.document;
    if (!frameDoc) return null;
    return frameDoc.title || null;
  } catch (e) {
    return null;
  }
}

function syncAddressBar(id, iframeElement, inputElement) {
  const h = histories[id];
  if (!h) return;

  if (document.activeElement === inputElement) {
    return;
  }

  try {
    const frameWin = iframeElement.contentWindow;
    let currentUrl = frameWin.location.href;
    
    let innerIframe = frameWin.document.querySelector('iframe');
    if (innerIframe) {
      try {
        currentUrl = innerIframe.contentWindow.location.href;
      } catch (e) {
      }
    }

    let displayUrl = decodeProxyUrl(currentUrl);
    let isApp = false;
    let shouldSkip = false;

    if (h.showUrl === 'nebuli://search' && currentUrl.includes('/search.html')) {
      shouldSkip = true;
    }

    if (h.showUrl === 'nebuli://settings') {
      shouldSkip = true;
    }

    if (shouldSkip) {
      return;
    }

    for (let slug in REDIRECTS) {
      if (currentUrl.split('#')[0] === REDIRECTS[slug] || currentUrl === REDIRECTS[slug]) {
        displayUrl = CUSTOM_PROTOCOL + slug;
        isApp = true;
        break;
      }
    }

    if (!isApp && (displayUrl === CUSTOM_PROTOCOL + 'home')) {
      displayUrl = '';
    }

    if (currentUrl.includes('/setup.html')) {
      displayUrl = 'nebuli://setup';
    }

    inputElement.value = displayUrl;

    const pageTitle = getDecodedPageTitle(iframeElement);
    if (pageTitle && pageTitle.length > 0) {
      const tab = tabs.querySelector(`.tab[data-id="${id}"]`);
      if (tab) {
        const titleSpan = tab.querySelector('.tab-title');
        if (titleSpan) {
          titleSpan.textContent = truncateTitle(pageTitle);
        }
        tab.title = pageTitle;
      }
    }

    setFavicon(getFavicon(displayUrl || currentUrl));

  } catch (e) {
  }
}

const navigation = {
  back: (iframeElement) => {
    try {
      iframeElement.contentWindow.history.back();
    } catch (e) { }
  },
  
  forward: (iframeElement) => {
    try {
      iframeElement.contentWindow.history.forward();
    } catch (e) { }
  },
  
  reload: (iframeElement) => {
    try {
      iframeElement.contentWindow.location.reload();
    } catch (e) { }
  }
};

function setupTabDrag(tab) {
  let pointerDown = false;
  let startXlocal = 0;
  let startYlocal = 0;
  let localOffsetX = 0;
  tab.addEventListener('pointerdown', e => {
    if (e.target.classList.contains('tab-close')) return;
    if (wrapper.classList.contains('immersive-fullscreen')) return;
    pointerDown = true;
    startXlocal = e.clientX;
    startYlocal = e.clientY;
    const rect = tab.getBoundingClientRect();
    localOffsetX = e.clientX - rect.left;
    try { tab.setPointerCapture(e.pointerId); } catch {}
    e.stopPropagation();
  });
  tab.addEventListener('pointermove', e => {
    if (!pointerDown) return;
    const dx = e.clientX - startXlocal;
    const dy = e.clientY - startYlocal;
    if (!tabDragging && Math.hypot(dx, dy) > 6) {
      tabDragging = true;
      tab.classList.add('dragging');
      tabDragOffsetX = localOffsetX;
      const rect = tab.getBoundingClientRect();
      tab.style.left = e.clientX - tabDragOffsetX + 'px';
      tab.style.top = rect.top + 'px';
      tabPlaceholder = document.createElement('div');
      tabPlaceholder.className = 'tab-placeholder';
      tabs.insertBefore(tabPlaceholder, tab);
    }
    if (!tabDragging) return;
    let newX = e.clientX - tabDragOffsetX;
    tab.style.left = newX + 'px';
    const otherTabs = [...tabs.querySelectorAll('.tab:not(.dragging)')];
    const rects = otherTabs.map(t => t.getBoundingClientRect());
    let bestMatch = null;
    let minDistance = Infinity;
    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i];
      const center = rect.left + rect.width / 2;
      const dist = Math.abs(e.clientX - center);
      if (dist < minDistance) {
        minDistance = dist;
        bestMatch = otherTabs[i];
      }
    }
    if (bestMatch) {
      const rectB = bestMatch.getBoundingClientRect();
      const mid = rectB.left + rectB.width / 2;
      if (e.clientX < mid) {
        tabs.insertBefore(tabPlaceholder, bestMatch);
      } else {
        tabs.insertBefore(tabPlaceholder, bestMatch.nextElementSibling);
      }
    }
  });
  tab.addEventListener('pointerup', e => {
    if (pointerDown && tabDragging) {
      tab.classList.remove('dragging');
      tab.style.left = '';
      tab.style.top = '';
      if (tabPlaceholder && tabPlaceholder.parentNode) {
        tabPlaceholder.replaceWith(tab);
      }
      tabDragging = false;
    }
    pointerDown = false;
    try { tab.releasePointerCapture(e.pointerId); } catch {}
  });
}

function addTab(url, title = 'New Tab', showUrl = null, iconUrl = null) {
  tabCounter++;
  const id = 'tab' + tabCounter;

  const tab = document.createElement('div');
  tab.className = 'tab';
  tab.dataset.id = id;
  tab.setAttribute('role', 'tab');
  tab.setAttribute('tabindex', '0');
  tab.setAttribute('aria-selected', 'false');
  tab.title = title;

  const favicon = document.createElement('img');
  favicon.className = 'favicon';

  const iconSourceUrl = showUrl || url;

  const finalIconUrl = iconUrl || (iconSourceUrl.startsWith('nebuli://') ? getTaskbarIconForInternal(iconSourceUrl) : getFavicon(iconSourceUrl));
  favicon.src = finalIconUrl;
  favicon.alt = '';
  favicon.ariaHidden = true;

  const titleSpan = document.createElement('span');
  titleSpan.className = 'tab-title';
  titleSpan.textContent = truncateTitle(title);

  const closeBtn = document.createElement('button');
  closeBtn.className = 'tab-close';
  closeBtn.textContent = '×';
  closeBtn.title = 'Close tab';
  closeBtn.setAttribute('aria-label', 'Close tab');

  closeBtn.addEventListener('click', e => {
    e.stopPropagation();
    closeTab(id);
  });

  closeBtn.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      closeTab(id);
    }
  });

  tab.addEventListener('click', () => {
    if (!tabDragging) {
      activateTab(id);
    }
  });
  tab.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      activateTab(id);
    }
  });

  setupTabDrag(tab);

  tab.appendChild(favicon);
  tab.appendChild(titleSpan);
  tab.appendChild(closeBtn);

  tabs.appendChild(tab);

  let panel;
  if (url === 'nebuli://settings' || url === 'nebuli://setup') {
    panel = document.createElement('div');
    panel.className = 'panel active settings-page';
    panel.dataset.id = id;
    panel.title = title;

    const settingsContent = settingsTemplate.cloneNode(true);
    settingsContent.id = 'settingsPanelContent' + id;
    settingsContent.classList.add('settings-layout');
    settingsContent.style.display = 'block';
    panel.appendChild(settingsContent);

    histories[id] = { stack: [url], idx: 0, panel: panel, showUrl: showUrl || url, isInternal: true, iconUrl: finalIconUrl };

  } else {
    panel = document.createElement('iframe');
    panel.className = 'panel active';
    panel.dataset.id = id;
    panel.title = title;

    histories[id] = { stack: [url], idx: 0, iframe: panel, showUrl: showUrl || url, isInternal: false, iconUrl: finalIconUrl };
    
    panel.src = url;
  }

  view.appendChild(panel);
  if (panel.tagName === 'IFRAME') {
    panel.addEventListener('focus', () => raiseWindowToTop(wrapper));
  }
  activateTab(id);

  if (url === 'nebuli://settings') {
    setupSettingsBindings(panel);
  } else if (url === 'nebuli://setup') {
    setupSettingsBindings(panel);
    const settingsContent = panel.querySelector('#settingsPanelContent' + id);
    if (settingsContent) {
      const footer = document.createElement('div');
      footer.style.display = 'flex';
      footer.style.gap = '10px';
      footer.style.marginTop = '12px';
      const finishBtn = document.createElement('button');
      finishBtn.textContent = 'Finish Setup';
      finishBtn.style.padding = '10px';
      finishBtn.style.borderRadius = '8px';
      finishBtn.style.border = 'none';
      finishBtn.style.background = '#007aff';
      finishBtn.style.color = '#fff';
      finishBtn.style.cursor = 'pointer';
      finishBtn.addEventListener('click', () => {
        saveAllSettings(panel);
        localStorage.setItem('opened-once', 'true');
        closeTab(id);
        const iconUrl = TASKBAR_DEFAULT_ICONS.browserBtn.icon;
        addTab('/search.html', 'New Tab', 'nebuli://search', iconUrl);
        wrapper.style.display = 'flex';
        minimizeBubble.style.display = 'none';
      });
      const skipBtn = document.createElement('button');
      skipBtn.textContent = 'Skip';
      skipBtn.style.padding = '10px';
      skipBtn.style.borderRadius = '8px';
      skipBtn.style.border = '1px solid #ccc';
      skipBtn.style.background = '#fff';
      skipBtn.style.cursor = 'pointer';
      skipBtn.addEventListener('click', () => {
        localStorage.setItem('opened-once', 'true');
        closeTab(id);
        const iconUrl = TASKBAR_DEFAULT_ICONS.browserBtn.icon;
        addTab('/search.html', 'New Tab', 'nebuli://search', iconUrl);
        wrapper.style.display = 'flex';
        minimizeBubble.style.display = 'none';
      });
      footer.appendChild(finishBtn);
      footer.appendChild(skipBtn);
      settingsContent.appendChild(footer);
    }
  }

  wrapper.style.display = 'flex';
  minimizeBubble.style.display = 'none';

  updateNavButtons();
  refreshTaskbarWindowIndicators();
  return id;
}

function activateTab(id) {
  [...tabs.querySelectorAll('.tab')].forEach(t => {
    t.classList.toggle('active', t.dataset.id == id);
    t.setAttribute('aria-selected', t.dataset.id == id ? 'true' : 'false');
  });
  [...view.querySelectorAll('.panel')].forEach(f => {
    f.classList.toggle('active', f.dataset.id == id);
  });
  const h = histories[id];
  if (h) {
    urlInput.value = h.showUrl;
    updateNavButtons();

    const activeTab = tabs.querySelector(`.tab[data-id="${id}"]`);
    if (activeTab) {
      const tabFavicon = activeTab.querySelector('.favicon');
      if (tabFavicon) {
        setFavicon(tabFavicon.src);
      }
    }
  }
}

function closeTab(id) {
  const tab = tabs.querySelector(`.tab[data-id="${id}"]`);
  const panel = view.querySelector(`.panel[data-id="${id}"]`);
  if (tab) tab.remove();
  if (panel) panel.remove();
  delete histories[id];
  const remainingTabs = [...tabs.querySelectorAll('.tab')];
  if (remainingTabs.length > 0) {
    activateTab(remainingTabs[remainingTabs.length - 1].dataset.id);
  } else {
    wrapper.style.display = 'none';
    minimizeBubble.style.display = 'none';
    setFavicon('/assets/img/internet.svg');
    refreshTaskbarWindowIndicators();
  }
}

function navigate(id, url) {
  const h = histories[id];
  if (!h || h.isInternal) return;

  if (h.idx < h.stack.length - 1) {
    h.stack.splice(h.idx + 1);
  }
  h.stack.push(url);
  h.idx++;
  h.iframe.src = url;
  h.showUrl = url;
  urlInput.value = h.showUrl;
  updateTabDisplay(id, url);
}

function updateTabDisplay(id, url) {
  const tab = tabs.querySelector(`.tab[data-id="${id}"]`);
  if (!tab) return;
  const fav = tab.querySelector('.favicon');
  const h = histories[id];
  const sourceUrl = h.isInternal ? h.showUrl : url;
  const newFaviconUrl = sourceUrl.startsWith('nebuli://') ? getTaskbarIconForInternal(sourceUrl) : getFavicon(sourceUrl);
  if (fav) fav.src = newFaviconUrl;
  setFavicon(newFaviconUrl);
  const titleSpan = tab.querySelector('.tab-title');
  let displayTitle = url;
  try {
    const u = new URL(url);
    displayTitle = u.hostname;
  } catch { }
  tab.title = displayTitle;
  if (titleSpan) {
    titleSpan.textContent = truncateTitle(displayTitle);
  }
}

function goBack() {
  const id = currentTabId();
  const h = histories[id];
  if (h && !h.isInternal) {
    const panel = view.querySelector(`.panel[data-id="${id}"]`);
    if (panel && panel.tagName === 'IFRAME') {
      navigation.back(panel);
    }
  }
}

function goForward() {
  const id = currentTabId();
  const h = histories[id];
  if (h && !h.isInternal) {
    const panel = view.querySelector(`.panel[data-id="${id}"]`);
    if (panel && panel.tagName === 'IFRAME') {
      navigation.forward(panel);
    }
  }
}

function reload() {
  const id = currentTabId();
  const h = histories[id];
  if (h && !h.isInternal) {
    const panel = view.querySelector(`.panel[data-id="${id}"]`);
    if (panel && panel.tagName === 'IFRAME') {
      navigation.reload(panel);
    }
  }
}

function currentTabId() {
  const activeTab = document.querySelector('.tab.active');
  return activeTab ? activeTab.dataset.id : null;
}

function updateNavButtons() {
  const id = currentTabId();
  const h = histories[id];
  if (!h || h.isInternal) {
    backBtn.disabled = true;
    forwardBtn.disabled = true;
    reloadBtn.disabled = true;
  } else {
    backBtn.disabled = false;
    forwardBtn.disabled = false;
    reloadBtn.disabled = false;
  }
}

if (backBtn) backBtn.addEventListener('click', () => goBack());
if (forwardBtn) forwardBtn.addEventListener('click', () => goForward());
if (reloadBtn) reloadBtn.addEventListener('click', () => reload());

urlInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    let val = urlInput.value.trim();
    if (!val) return;
    let realUrl;
    let displayUrl = 'nebuli://web';
    if (val === 'nebuli://settings') {
      openSettingsInOmnibox(true);
      e.preventDefault();
      return;
    }
    const pBase = PROXY_EMBED_URL;
    if (val.startsWith('http://') || val.startsWith('https://')) {
      realUrl = pBase + val;
      displayUrl = val;
    } else if (val.startsWith('nebuli://') || val.startsWith('/')) {
      realUrl = val;
      displayUrl = val;
    } else {
      if (!val.includes('.') && !val.includes(' ')) {
        realUrl = pBase + 'https://duckduckgo.com/?q=' + encodeURIComponent(val);
        displayUrl = 'https://duckduckgo.com/?q=' + encodeURIComponent(val);
      } else {
        realUrl = pBase + 'https://duckduckgo.com/?q=' + encodeURIComponent(val);
        displayUrl = 'https://duckduckgo.com/?q=' + encodeURIComponent(val);
      }
    }
    const id = currentTabId();
    if (id) {
      navigate(id, realUrl);
      urlInput.value = displayUrl;
    }
  }
});

if (newTabBtn) {
  newTabBtn.addEventListener('click', () => {
    const iconUrl = TASKBAR_DEFAULT_ICONS.browserBtn.icon;
    addTab('/search.html', 'New Tab', 'nebuli://search', iconUrl);
    const computed = getComputedStyle(wrapper).display;
    if (computed === 'none') {
      wrapper.style.display = 'flex';
      minimizeBubble.style.display = 'none';
    }
  });
}

const browserBtn = document.getElementById('browserBtn');
const gamesBtn = document.getElementById('gamesBtn');
const toolsBtn = document.getElementById('toolsBtn');
const filesBtn = document.getElementById('filesBtn');
const moreBtn = document.getElementById('moreBtn');
const taskbarSettingsBtn = document.getElementById('taskbarSettingsBtn');
let toolsTaskbarMode = false;
let taskbarModeAnimationTimeout = null;

const TASKBAR_DEFAULT_ICONS = {
  startMenuBtn: { icon: '/assets/img/logo/nebuli.png', title: 'Start Menu', alt: 'Start Menu' },
  browserBtn: { icon: '/assets/img/internet.svg', title: 'Internet', alt: 'Internet' },
  gamesBtn: { icon: '/assets/img/game.svg', title: 'Games', alt: 'Games' },
  toolsBtn: { icon: '/assets/img/tool.svg', title: 'Tools', alt: 'Tools' },
  filesBtn: { icon: '/assets/img/folder.svg', title: 'Files', alt: 'Files' },
  moreBtn: { icon: '/assets/img/more.svg', title: 'More', alt: 'More' },
  taskbarSettingsBtn: { icon: '/assets/img/setting.svg', title: 'Settings', alt: 'Settings' }
};

const TASKBAR_TOOLS_ICONS = {
  startMenuBtn: { icon: '/assets/img/back_arrow.svg', title: 'Back to Apps', alt: 'Back' },
  browserBtn: { icon: '/assets/img/ai.svg', title: 'AI Chat', alt: 'AI Chat' },
  gamesBtn: { icon: '/assets/img/music.svg', title: 'Nebuli Music', alt: 'Nebuli Music' },
  toolsBtn: { icon: '/assets/img/code.svg', title: 'Code Editor', alt: 'Code Editor' },
  filesBtn: { icon: '/assets/img/chat.svg', title: 'Online Chat', alt: 'Online Chat' },
  moreBtn: { icon: '/assets/img/streaming.svg', title: 'Movies & Shows', alt: 'Movies & Shows' },
  taskbarSettingsBtn: { icon: '/assets/img/data.svg', title: 'Data', alt: 'Data' }
};

const TASKBAR_DEFAULT_WINDOW_KEYS = {
  browserBtn: 'browser',
  gamesBtn: 'games',
  toolsBtn: 'tools',
  filesBtn: 'files',
  moreBtn: 'more',
  taskbarSettingsBtn: 'settings'
};

const TASKBAR_TOOLS_WINDOW_KEYS = {
  browserBtn: 'toolsAI',
  gamesBtn: 'toolsMusic',
  toolsBtn: 'toolsEditor',
  filesBtn: 'toolsChat',
  moreBtn: 'toolsMovies'
};

function setToolsTaskbarMode(enabled) {
  if (toolsTaskbarMode === enabled) return;
  toolsTaskbarMode = enabled;

  const taskbar = document.querySelector('.taskbar');
  const transitionClass = enabled ? 'tools-mode-enter' : 'tools-mode-exit';
  const icons = enabled ? TASKBAR_TOOLS_ICONS : TASKBAR_DEFAULT_ICONS;
  const windowKeys = enabled ? TASKBAR_TOOLS_WINDOW_KEYS : TASKBAR_DEFAULT_WINDOW_KEYS;

  taskbar.classList.remove('tools-mode-enter', 'tools-mode-exit');
  void taskbar.offsetWidth;
  taskbar.classList.add(transitionClass);
  clearTimeout(taskbarModeAnimationTimeout);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  taskbarModeAnimationTimeout = setTimeout(() => {
    Object.entries(icons).forEach(([buttonId, iconData]) => {
      const button = document.getElementById(buttonId);
      const image = button && button.querySelector('img');
      if (!button || !image) return;
      image.src = iconData.icon;
      image.alt = iconData.alt;
      button.title = iconData.title;
      button.setAttribute('aria-label', iconData.title);
      if (buttonId !== 'startMenuBtn') {
        const windowKey = windowKeys[buttonId];
        if (windowKey) button.dataset.windowKey = windowKey;
        else button.removeAttribute('data-window-key');
      }
    });

    taskbar.classList.toggle('tools-mode', enabled);
    refreshTaskbarWindowIndicators();
    taskbarModeAnimationTimeout = setTimeout(() => {
      taskbar.classList.remove(transitionClass);
    }, reducedMotion ? 20 : 550);
  }, reducedMotion ? 0 : 450);
}

const TOOL_APP_CONFIG = {
  AI: { url: '/ai.html', title: 'AI', icon: '/assets/img/ai.svg', stateKey: 'toolsAI' },
  Music: { url: '/music.html', title: 'Music', icon: '/assets/img/music.svg', stateKey: 'toolsMusic' },
  Editor: { url: '/code.html', title: 'Code Editor', icon: '/assets/img/code.svg', stateKey: 'toolsEditor' },
  Chat: { url: '/chat.html', title: 'Chat', icon: '/assets/img/chat.svg', stateKey: 'toolsChat' },
  Movies: { url: '/nebuflix.html', title: 'Nebuflix', icon: '/assets/img/streaming.svg', stateKey: 'toolsMovies' }
};

function openToolApp(toolType) {
  const tool = TOOL_APP_CONFIG[toolType];
  if (!tool) return;

  if (appWindowStates[tool.stateKey] && appWindows[appWindowStates[tool.stateKey]]) {
    const windowData = appWindows[appWindowStates[tool.stateKey]];
    if (windowData.minimized) {
      restoreAppWindow(appWindowStates[tool.stateKey]);
    } else {
      raiseWindowToTop(windowData.element);
    }
  } else {
    appWindowStates[tool.stateKey] = createAppWindow(tool.url, tool.title, 'nebuli://tools', tool.icon);
  }
}

let appWindowStates = {
  games: null,
  tools: null,
  toolsAI: null,
  toolsMusic: null,
  toolsEditor: null,
  toolsChat: null,
  toolsMovies: null,
  files: null,
  more: null,
  settings: null
};

function refreshTaskbarWindowIndicators() {
  const buttons = [...document.querySelectorAll('.taskbar [data-window-key]')];
  const windowStates = buttons.map(button => {
    const key = button.dataset.windowKey;
    let element = null;
    let isOpen = false;

    if (key === 'browser') {
      element = wrapper;
      isOpen = tabs.querySelector('.tab') !== null;
    } else {
      const windowData = appWindows[appWindowStates[key]];
      if (windowData) {
        element = windowData.element;
        isOpen = true;
      }
    }

    const isVisible = isOpen && element && getComputedStyle(element).display !== 'none';
    button.classList.toggle('window-open', isOpen);
    button.classList.remove('window-focused');

    return { button, element, isOpen, isVisible };
  });

  const visibleWindows = windowStates.filter(state => state.isVisible);
  const focusedWindow = visibleWindows.reduce((currentTop, state) => {
    const zIndex = Number.parseInt(getComputedStyle(state.element).zIndex, 10) || 0;
    const topZIndex = currentTop
      ? Number.parseInt(getComputedStyle(currentTop).zIndex, 10) || 0
      : -1;
    return zIndex > topZIndex ? state.element : currentTop;
  }, null);

  windowStates.forEach(state => {
    state.button.classList.toggle('window-focused', state.isVisible && state.element === focusedWindow);
  });
}

function getTaskbarIconForInternal(url) {
  if (url.includes('search')) return TASKBAR_DEFAULT_ICONS.browserBtn.icon;
  if (url.includes('games')) return TASKBAR_DEFAULT_ICONS.gamesBtn.icon;
  if (url.includes('tools')) return TASKBAR_DEFAULT_ICONS.toolsBtn.icon;
  if (url.includes('files')) return TASKBAR_DEFAULT_ICONS.filesBtn.icon;
  if (url.includes('more')) return TASKBAR_DEFAULT_ICONS.moreBtn.icon;
  if (url.includes('settings') || url.includes('setup')) return TASKBAR_DEFAULT_ICONS.taskbarSettingsBtn.icon;
  return TASKBAR_DEFAULT_ICONS.browserBtn.icon;
}

if (browserBtn) {
  browserBtn.addEventListener('click', () => {
    if (toolsTaskbarMode) {
      openToolApp('AI');
      return;
    }
    const iconUrl = TASKBAR_DEFAULT_ICONS.browserBtn.icon;
    addTab('/search.html', 'New Tab', 'nebuli://search', iconUrl);
    const computed = getComputedStyle(wrapper).display;
    if (computed === 'none') {
      wrapper.style.display = 'flex';
      minimizeBubble.style.display = 'none';
    }
    raiseWindowToTop(wrapper);
  });
}

if (gamesBtn) {
  gamesBtn.addEventListener('click', () => {
    if (toolsTaskbarMode) {
      openToolApp('Music');
      return;
    }
    const iconUrl = TASKBAR_DEFAULT_ICONS.gamesBtn.icon;
    if (appWindowStates.games && appWindows[appWindowStates.games]) {
      const windowData = appWindows[appWindowStates.games];
      if (windowData.minimized) {
        restoreAppWindow(appWindowStates.games);
      } else {
        raiseWindowToTop(windowData.element);
      }
    } else {
      appWindowStates.games = createAppWindow(GAMES_APP_URL, 'Games', 'nebuli://games', iconUrl);
    }
  });
}

if (toolsBtn) {
  toolsBtn.addEventListener('click', () => {
    if (!toolsTaskbarMode) {
      setToolsTaskbarMode(true);
      return;
    }
    openToolApp('Editor');
  });
}

if (filesBtn) {
  filesBtn.addEventListener('click', () => {
    if (toolsTaskbarMode) {
      openToolApp('Chat');
      return;
    }
    const iconUrl = TASKBAR_DEFAULT_ICONS.filesBtn.icon;
    if (appWindowStates.files && appWindows[appWindowStates.files]) {
      const windowData = appWindows[appWindowStates.files];
      if (windowData.minimized) {
        restoreAppWindow(appWindowStates.files);
      } else {
        raiseWindowToTop(windowData.element);
      }
    } else {
      appWindowStates.files = createAppWindow('/files.html', 'Files', 'nebuli://files', iconUrl);
    }
  });
}

if (moreBtn) {
  moreBtn.addEventListener('click', () => {
    if (toolsTaskbarMode) {
      openToolApp('Movies');
      return;
    }
    const iconUrl = TASKBAR_DEFAULT_ICONS.moreBtn.icon;
    if (appWindowStates.more && appWindows[appWindowStates.more]) {
      const windowData = appWindows[appWindowStates.more];
      if (windowData.minimized) {
        restoreAppWindow(appWindowStates.more);
      } else {
        raiseWindowToTop(windowData.element);
      }
    } else {
      appWindowStates.more = createAppWindow('/more.html', 'More', 'nebuli://more', iconUrl);
    }
  });
}

const trafficClose = document.querySelector('.close');
const trafficMin = document.querySelector('.min');
const trafficMax = document.querySelector('.max');

function applyMaximizedStyles() {
  wrapper.style.width = '100vw';
  wrapper.style.height = '100vh';
  wrapper.style.top = '0';
  wrapper.style.left = '0';
  wrapper.style.transform = 'none';
  minimizeBubble.style.display = 'none';
}

function applyRestoredStyles() {
  wrapper.style.width = '80vw';
  wrapper.style.height = '80vh';
  wrapper.style.top = '10%';
  wrapper.style.left = '50%';
  wrapper.style.transform = 'translateX(-50%)';
}

function toggleMaximize() {
  if (wrapper.classList.contains('immersive-fullscreen')) {
    exitImmersiveFullscreen();
    return;
  }

  const isMaximized = wrapper.classList.toggle('fullscreen');

  if (isMaximized) {
    applyMaximizedStyles();
    trafficMax.title = 'Restore Omnibox';
  } else {
    applyRestoredStyles();
    trafficMax.title = 'Maximize/Restore Omnibox';
  }
  wrapper.style.display = 'flex';
}

function toggleImmersiveFullscreen() {
  const isImmersive = wrapper.classList.contains('immersive-fullscreen');

  if (!isImmersive) {
    wrapper.classList.add('immersive-fullscreen');
    wrapper.classList.remove('fullscreen');

    applyMaximizedStyles();

    if (fullscreenIcon) {
      fullscreenIcon.src = '/assets/img/close.svg';
      fullscreenBtn.title = 'Exit Fullscreen';
    }
    trafficMax.title = 'Maximize/Restore Omnibox';

  } else {
    exitImmersiveFullscreen();
  }
  wrapper.style.display = 'flex';
}

function exitImmersiveFullscreen() {
  wrapper.classList.remove('immersive-fullscreen');
  applyRestoredStyles();

  if (fullscreenIcon) {
    fullscreenIcon.src = '/assets/img/fullscreen.svg';
    fullscreenBtn.title = 'Toggle Fullscreen';
  }
  trafficMax.title = 'Maximize/Restore Omnibox';
}

if (trafficClose) {
  trafficClose.addEventListener('click', () => {
    [...tabs.querySelectorAll('.tab')].forEach(t => {
      const id = t.dataset.id;
      closeTab(id);
    });
    wrapper.style.display = 'none';
    minimizeBubble.style.display = 'none';
    setFavicon('/assets/img/internet.svg');
    refreshTaskbarWindowIndicators();
  });
}

if (trafficMin) {
  trafficMin.addEventListener('click', () => {
    wrapper.style.display = 'none';
    minimizeBubble.style.display = 'flex';
    refreshTaskbarWindowIndicators();
  });
}

if (trafficMax) {
  trafficMax.addEventListener('click', toggleMaximize);
}

if (fullscreenBtn) {
  fullscreenBtn.addEventListener('click', toggleImmersiveFullscreen);
}

if (minimizeBubble) {
  minimizeBubble.addEventListener('click', () => {
    wrapper.style.display = 'flex';
    minimizeBubble.style.display = 'none';
    raiseWindowToTop(wrapper);
  });

  minimizeBubble.addEventListener('pointerdown', e => {
    bubbleDragState.dragging = true;
    bubbleDragState.bubbleOffsetX = e.clientX - minimizeBubble.offsetLeft;
    bubbleDragState.bubbleOffsetY = e.clientY - minimizeBubble.offsetTop;
    bubbleDragState.currentX = minimizeBubble.offsetLeft;
    bubbleDragState.currentY = minimizeBubble.offsetTop;
    bubbleDragState.targetX = minimizeBubble.offsetLeft;
    bubbleDragState.targetY = minimizeBubble.offsetTop;
    minimizeBubble.style.cursor = 'grabbing';
  });
}

document.addEventListener('pointermove', e => {
  if (bubbleDragState.dragging) {
    let newLeft = e.clientX - bubbleDragState.bubbleOffsetX;
    let newTop = e.clientY - bubbleDragState.bubbleOffsetY;
    if (newLeft < 0) newLeft = 0;
    if (newTop < 0) newTop = 0;
    if (newLeft + minimizeBubble.offsetWidth > window.innerWidth) newLeft = window.innerWidth - minimizeBubble.offsetWidth;
    if (newTop + minimizeBubble.offsetHeight > window.innerHeight) newTop = window.innerHeight - minimizeBubble.offsetHeight;
    bubbleDragState.targetX = newLeft;
    bubbleDragState.targetY = newTop;
    if (!bubbleDragState.animationFrameId) {
      bubbleDragState.animationFrameId = requestAnimationFrame(updateBubblePosition);
    }
  }
});

document.addEventListener('pointerup', e => {
  if (bubbleDragState.dragging) {
    bubbleDragState.dragging = false;
    minimizeBubble.style.cursor = 'grab';
  }
});

wrapper.addEventListener('pointerdown', () => {
  raiseWindowToTop(wrapper);
});

setInterval(() => {
  const id = currentTabId();
  if (id) {
    const h = histories[id];
    if (h && !h.isInternal) {
      const panel = view.querySelector(`.panel[data-id="${id}"]`);
      if (panel && panel.tagName === 'IFRAME') {
        syncAddressBar(id, panel, urlInput);
      }
    }
  }
}, 500);

window.addEventListener('load', () => {
  wrapper.style.display = 'none';
  minimizeBubble.style.display = 'none';
  initializeDefaults();
});

const centerTimeEl = document.getElementById('centerTime');
const centerBatteryEl = document.getElementById('centerBattery');
const statusTimeEl = document.getElementById('statusTime');
const statusBatteryEl = document.getElementById('statusBattery');

function updateTime() {
  const now = new Date();
  const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  centerTimeEl.textContent = now.toLocaleTimeString();
  statusTimeEl.textContent = timeString;
}
setInterval(updateTime, 1000);
updateTime();

if ('getBattery' in navigator) {
  navigator.getBattery().then(battery => {
    function updateBattery() {
      const batteryPct = (battery.level * 100).toFixed(0);
      const batteryText = `Battery: ${batteryPct}%`;
      centerBatteryEl.textContent = batteryText;
      statusBatteryEl.textContent = `${batteryPct}%`;
    }
    battery.addEventListener('levelchange', updateBattery);
    updateBattery();
  });
} else {
  centerBatteryEl.textContent = 'Battery: N/A';
  statusBatteryEl.textContent = 'N/A';
}

const canvas = document.getElementById('starfield');
const ctx = canvas.getContext('2d');
const customBackground = document.getElementById('customBackground');
const BACKGROUND_MODE_KEY = 'nebuli-background-mode';
const BACKGROUND_COLOR_KEY = 'nebuli-background-color';
const BACKGROUND_FILE_NAME_KEY = 'nebuli-background-file-name';
const PREINSTALLED_BACKGROUND_KEY = 'nebuli-preinstalled-background';
const BACKGROUND_DB_NAME = 'nebuli-backgrounds';
const BACKGROUND_DB_STORE = 'files';
const PREINSTALLED_BACKGROUNDS = [
  'rainy-valley.mp4',
  'wave-abstract.jpg',
  'cubes.jpg',
  'black_hole.jpg',
  'black-fins.jpg',
  'bloom.jpg',
  'neon-abstract.jpg',
  'rain.gif',
  'hill-abstract.jpg',
  'roses-rain.mp4',
  'black-sand.jpg',
  'rain-drops-on-window.960x540.mp4',
  'streaked-light.jpg',
  'neon-abstract-2.jpg',
  'cherry-tree.mp4',
  'japan-scene.jpg',
  'fluid-abstract.jpg',
  'calm-lake.mp4',
  'fox.gif',
  'landscape.jpg',
  'crystals.jpg'
].map(file => ({
  file,
  path: `/assets/bg/${file}`,
  label: file.replace(/\.[^.]+$/, '').replace(/[_.-]+/g, ' ')
}));
let customBackgroundObjectUrl = null;
let backgroundApplyVersion = 0;
let stars = [];
const STAR_COUNT = 200;

function openBackgroundDatabase() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('This browser does not support persistent background uploads.'));
      return;
    }

    const request = indexedDB.open(BACKGROUND_DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(BACKGROUND_DB_STORE)) {
        request.result.createObjectStore(BACKGROUND_DB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open background storage.'));
  });
}

async function storeCustomBackground(file) {
  const database = await openBackgroundDatabase();
  await new Promise((resolve, reject) => {
    const transaction = database.transaction(BACKGROUND_DB_STORE, 'readwrite');
    transaction.objectStore(BACKGROUND_DB_STORE).put({
      blob: file,
      name: file.name,
      type: getBackgroundMediaType(file)
    }, 'custom');
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error('Could not save the background file.'));
    transaction.onabort = () => reject(transaction.error || new Error('Saving the background file was cancelled.'));
  }).finally(() => database.close());
}

function getBackgroundMediaType(file) {
  if (file.type.startsWith('image/') || file.type.startsWith('video/')) {
    return file.type;
  }

  const extension = file.name.split('.').pop().toLowerCase();
  const mediaTypes = {
    gif: 'image/gif',
    jpeg: 'image/jpeg',
    jpg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    mp4: 'video/mp4',
    m4v: 'video/mp4',
    mov: 'video/quicktime',
    ogv: 'video/ogg',
    webm: 'video/webm'
  };
  return mediaTypes[extension] || '';
}

function createBackgroundMedia(source, mediaType) {
  const media = document.createElement(mediaType.startsWith('video/') ? 'video' : 'img');
  media.src = source;
  media.addEventListener('error', () => {
    console.error(`Could not load background media: ${source}`);
  });
  if (media instanceof HTMLVideoElement) {
    media.autoplay = true;
    media.loop = true;
    media.muted = true;
    media.playsInline = true;
  } else {
    media.alt = '';
  }
  return media;
}

function playBackgroundVideo(media) {
  if (media instanceof HTMLVideoElement) {
    media.play().catch(error => console.error('Could not play background video:', error));
  }
}

async function getCustomBackground() {
  const database = await openBackgroundDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(BACKGROUND_DB_STORE, 'readonly');
      const request = transaction.objectStore(BACKGROUND_DB_STORE).get('custom');
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('Could not read the background file.'));
    });
  } finally {
    database.close();
  }
}

async function deleteCustomBackground() {
  const database = await openBackgroundDatabase();
  try {
    await new Promise((resolve, reject) => {
      const transaction = database.transaction(BACKGROUND_DB_STORE, 'readwrite');
      transaction.objectStore(BACKGROUND_DB_STORE).delete('custom');
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error('Could not remove the background file.'));
      transaction.onabort = () => reject(transaction.error || new Error('Removing the background file was cancelled.'));
    });
  } finally {
    database.close();
  }
}

async function applyBackgroundSettings() {
  const version = ++backgroundApplyVersion;
  const mode = localStorage.getItem(BACKGROUND_MODE_KEY) || 'starry';
  customBackground.replaceChildren();
  customBackground.style.display = 'none';
  if (customBackgroundObjectUrl) {
    URL.revokeObjectURL(customBackgroundObjectUrl);
    customBackgroundObjectUrl = null;
  }

  if (mode === 'color') {
    const storedColor = localStorage.getItem(BACKGROUND_COLOR_KEY) || '#000000';
    const color = /^#[0-9a-f]{6}$/i.test(storedColor) ? storedColor : '#000000';
    canvas.style.display = 'none';
    document.body.style.background = color;
    return;
  }

  if (mode === 'preinstalled') {
    const selectedPath = localStorage.getItem(PREINSTALLED_BACKGROUND_KEY);
    const background = PREINSTALLED_BACKGROUNDS.find(item => item.path === selectedPath);
    if (!background) {
      console.error('The selected pre-installed background is not available.');
      localStorage.setItem(BACKGROUND_MODE_KEY, 'starry');
    } else {
      const extension = background.file.split('.').pop().toLowerCase();
      const mediaType = extension === 'mp4' ? 'video/mp4' : `image/${extension === 'jpg' ? 'jpeg' : extension}`;
      const media = createBackgroundMedia(background.path, mediaType);
      customBackground.appendChild(media);
      playBackgroundVideo(media);
      customBackground.style.display = 'block';
      canvas.style.display = 'none';
      document.body.style.background = 'transparent';
      return;
    }
  }

  if (mode === 'custom') {
    canvas.style.display = 'block';
    document.body.style.background = '';
    try {
      const background = await getCustomBackground();
      if (version !== backgroundApplyVersion) return;
      if (!background || !background.blob) {
        canvas.style.display = 'block';
        document.body.style.background = '';
        return;
      }

      customBackgroundObjectUrl = URL.createObjectURL(background.blob);
      const media = createBackgroundMedia(customBackgroundObjectUrl, background.type);
      customBackground.appendChild(media);
      customBackground.style.display = 'block';
      canvas.style.display = 'none';
      document.body.style.background = 'transparent';
      playBackgroundVideo(media);
      return;
    } catch (error) {
      if (version !== backgroundApplyVersion) return;
      console.error('Could not apply the custom background:', error);
      localStorage.setItem(BACKGROUND_MODE_KEY, 'starry');
    }
  }

  customBackground.replaceChildren();
  customBackground.style.display = 'none';
  canvas.style.display = 'block';
  document.body.style.background = '';
}

function updateBackgroundControls(panel) {
  const backgroundTypeSelect = panel.querySelector('#backgroundTypeSelect');
  const colorSettings = panel.querySelector('#backgroundColorSettings');
  const customSettings = panel.querySelector('#customBackgroundSettings');
  const gallery = panel.querySelector('#preinstalledBackgroundGrid');
  const fileName = panel.querySelector('#backgroundFileName');
  const removeButton = panel.querySelector('#removeBackgroundBtn');

  if (colorSettings) {
    colorSettings.style.display = backgroundTypeSelect && backgroundTypeSelect.value === 'color' ? 'block' : 'none';
  }
  if (customSettings) {
    customSettings.style.display = backgroundTypeSelect && backgroundTypeSelect.value === 'custom' ? 'block' : 'none';
  }
  if (fileName) {
    fileName.textContent = localStorage.getItem(BACKGROUND_FILE_NAME_KEY) || 'No custom background uploaded.';
  }
  if (removeButton) {
    removeButton.style.display = localStorage.getItem(BACKGROUND_FILE_NAME_KEY) ? 'inline-block' : 'none';
  }
  if (gallery) {
    const selectedPath = localStorage.getItem(PREINSTALLED_BACKGROUND_KEY);
    const currentMode = localStorage.getItem(BACKGROUND_MODE_KEY) || 'starry';
    gallery.querySelectorAll('[data-background-path]').forEach(button => {
      const selected = currentMode === 'preinstalled' && button.dataset.backgroundPath === selectedPath;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', selected ? 'true' : 'false');
    });
  }
}

function refreshBackgroundControls() {
  const mode = localStorage.getItem(BACKGROUND_MODE_KEY) || 'starry';
  const storedColor = localStorage.getItem(BACKGROUND_COLOR_KEY) || '#000000';
  const color = /^#[0-9a-f]{6}$/i.test(storedColor) ? storedColor : '#000000';
  document.querySelectorAll('.settings-page').forEach(panel => {
    const backgroundTypeSelect = panel.querySelector('#backgroundTypeSelect');
    const backgroundColorInput = panel.querySelector('#backgroundColorInput');
    if (backgroundTypeSelect) {
      backgroundTypeSelect.value = ['starry', 'color', 'custom', 'preinstalled'].includes(mode) ? mode : 'starry';
    }
    if (backgroundColorInput) backgroundColorInput.value = color;
    updateBackgroundControls(panel);
  });
}

function populatePreinstalledBackgrounds(panel) {
  const gallery = panel.querySelector('#preinstalledBackgroundGrid');
  if (!gallery || gallery.childElementCount) return;

  for (const background of PREINSTALLED_BACKGROUNDS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'preinstalled-background-card';
    button.dataset.backgroundPath = background.path;
    button.setAttribute('aria-label', `Use ${background.label} background`);
    button.setAttribute('aria-pressed', 'false');

    const extension = background.file.split('.').pop().toLowerCase();
    const mediaType = extension === 'mp4' ? 'video/mp4' : `image/${extension === 'jpg' ? 'jpeg' : extension}`;
    const preview = createBackgroundMedia(background.path, mediaType);
    preview.classList.add('preinstalled-background-preview');

    const label = document.createElement('span');
    label.className = 'preinstalled-background-label';
    label.textContent = background.label;

    button.append(preview, label);
    button.addEventListener('click', () => {
      localStorage.setItem(PREINSTALLED_BACKGROUND_KEY, background.path);
      localStorage.setItem(BACKGROUND_MODE_KEY, 'preinstalled');
      refreshBackgroundControls();
      applyBackgroundSettings();
    });
    gallery.appendChild(button);
    playBackgroundVideo(preview);
  }
  updateBackgroundControls(panel);
}

applyBackgroundSettings();

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function randomRange(min, max) {
  return Math.random() * (max - min) + min;
}

class Star {
  constructor() {
    this.reset();
  }
  reset() {
    this.x = randomRange(0, canvas.width);
    this.y = randomRange(0, canvas.height);
    this.size = randomRange(0.5, 1.5);
    this.speed = randomRange(0.2, 1.0);
    this.alpha = randomRange(0.3, 1.0);
  }
  update() {
    this.x -= this.speed;
    if (this.x < 0) this.reset();
  }
  draw() {
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${this.alpha})`;
    ctx.shadowColor = 'white';
    ctx.shadowBlur = 8;
    ctx.fill();
  }
}

function initStars() {
  stars = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    stars.push(new Star());
  }
}

function animateStars() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const star of stars) {
    star.update();
    star.draw();
  }
  requestAnimationFrame(animateStars);
}

initStars();
animateStars();

const taskbar = document.querySelector('.taskbar');
const taskbarCollapsedHint = document.getElementById('taskbarCollapsedHint');
const DEFAULT_POSITION = 'bottom';
const DEFAULT_FULL = false;
const DEFAULT_APPEARANCE_TYPE = 'glassy';
const DEFAULT_SOLID_COLOR = '#333333';
const DEFAULT_GRADIENT_COLOR1 = '#007aff';
const DEFAULT_GRADIENT_COLOR2 = '#5ac8fa';
const DEFAULT_p = 'light';
const DEFAULT_WISP = 'wss://wisp.rhw.one/';
const DEFAULT_BARE = 'https://larp.foundation/tspmo/';
const DEFAULT_COLLAPSE = false;
const POSITIONS = ['bottom', 'top', 'left', 'right'];

let taskbarCollapsed = false;
let taskbarCollapseTimeout = null;

function toggleAppearanceInputs(panel) {
  const currentType = localStorage.getItem('nebuli-taskbar-appearance-type') || DEFAULT_APPEARANCE_TYPE;
  const solidSettings = panel.querySelector('#solidColorSettings');
  const gradientSettings = panel.querySelector('#gradientColorSettings');
  if (solidSettings) solidSettings.style.display = currentType === 'solid' ? 'block' : 'none';
  if (gradientSettings) gradientSettings.style.display = currentType === 'gradient' ? 'block' : 'none';
}

function getStoredCustomApps() {
  const stored = localStorage.getItem('nebuli-custom-apps');
  return stored ? JSON.parse(stored) : [];
}

function addStoredCustomApp(url, title) {
  const apps = getStoredCustomApps();
  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname;
    const icon = `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(url)}&size=128`;
    apps.push({ url, title, icon });
    localStorage.setItem('nebuli-custom-apps', JSON.stringify(apps));
  } catch (e) {
    return false;
  }
  return true;
}

function removeCustomApp(index) {
  const apps = getStoredCustomApps();
  apps.splice(index, 1);
  localStorage.setItem('nebuli-custom-apps', JSON.stringify(apps));
}

function renderCustomAppButtons() {
  const container = document.getElementById('customAppsContainer');
  if (!container) return;
  container.innerHTML = '';
  const apps = getStoredCustomApps();
  apps.forEach((app, index) => {
    const btn = document.createElement('button');
    btn.className = 'custom-app-btn';
    btn.dataset.windowKey = 'customApp_' + index;
    btn.title = app.title;
    btn.innerHTML = `<img src="${app.icon}" alt="${app.title}" style="border-radius: 4px;">`;
    const indicator = document.createElement('span');
    indicator.className = 'window-indicator';
    indicator.setAttribute('aria-hidden', 'true');
    btn.appendChild(indicator);
    btn.addEventListener('click', () => {
      const windowKey = 'customApp_' + index;
      if (appWindowStates[windowKey] && appWindows[appWindowStates[windowKey]]) {
        const windowData = appWindows[appWindowStates[windowKey]];
        if (windowData.minimized) {
          restoreAppWindow(appWindowStates[windowKey]);
        } else {
          raiseWindowToTop(windowData.element);
        }
      } else {
        const embedUrl = '/embed.html#' + app.url;
        const newWindowId = createAppWindow(embedUrl, app.title, app.url, app.icon);
        appWindowStates[windowKey] = newWindowId;
      }
    });
    container.appendChild(btn);
  });
  refreshTaskbarWindowIndicators();
}

function loadCustomApps(panel) {
  const customAppsList = panel.querySelector('#customAppsList');
  if (!customAppsList) return;
  customAppsList.innerHTML = '';
  const apps = getStoredCustomApps();
  apps.forEach((app, index) => {
    const appItem = document.createElement('div');
    appItem.className = 'custom-app-item';
    const hostname = new URL(app.url).hostname || '';
    appItem.innerHTML = `
      <div class="custom-app-item-info">
        <img src="${app.icon}" alt="${app.title}" class="custom-app-item-icon" onerror="this.src='https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(app.url)}&size=128'">
        <div class="custom-app-item-details">
          <div class="custom-app-item-title">${app.title}</div>
          <div class="custom-app-item-url">${app.url}</div>
        </div>
      </div>
      <button class="custom-app-item-remove" data-index="${index}">Remove</button>
    `;
    appItem.querySelector('.custom-app-item-remove').addEventListener('click', () => {
      removeCustomApp(index);
      loadCustomApps(panel);
      renderCustomAppButtons();
    });
    customAppsList.appendChild(appItem);
  });
}

function loadAllSettings(panel) {
  const taskbarFullCheckbox = panel.querySelector('#taskbarFullCheckbox');
  const taskbarCollapseCheckbox = panel.querySelector('#taskbarCollapseCheckbox');
  const taskbarPositionSelect = panel.querySelector('#taskbarPositionSelect');
  const appearanceTypeSelect = panel.querySelector('#appearanceTypeSelect');
  const solidColorInput = panel.querySelector('#solidColorInput');
  const gradientColor1Input = panel.querySelector('#gradientColor1Input');
  const gradientColor2Input = panel.querySelector('#gradientColor2Input');
  const backgroundTypeSelect = panel.querySelector('#backgroundTypeSelect');
  const backgroundColorInput = panel.querySelector('#backgroundColorInput');
  const pSelect = panel.querySelector('#pSelect');
  const wispInput = panel.querySelector('#wispInput');
  const bareInput = panel.querySelector('#bareInput');
  const isFull = localStorage.getItem('nebuli-taskbar-full');
  const isCollapse = localStorage.getItem('nebuli-taskbar-collapse');
  const position = localStorage.getItem('nebuli-taskbar-position');
  const appearanceType = localStorage.getItem('nebuli-taskbar-appearance-type');
  const solidColor = localStorage.getItem('nebuli-taskbar-solid-color');
  const color1 = localStorage.getItem('nebuli-taskbar-gradient-color1');
  const color2 = localStorage.getItem('nebuli-taskbar-gradient-color2');
  const p = localStorage.getItem('nebuli-p');
  const wisp = localStorage.getItem('wisp');
  const bare = localStorage.getItem('bare');
  const backgroundMode = localStorage.getItem(BACKGROUND_MODE_KEY);
  const backgroundColor = localStorage.getItem(BACKGROUND_COLOR_KEY);
  const customCursorSettings = getCustomCursorSettings();

  if (taskbarFullCheckbox) {
    taskbarFullCheckbox.checked = isFull === 'true';
  }
  if (taskbarCollapseCheckbox) {
    taskbarCollapseCheckbox.checked = isCollapse === 'true';
  }
  if (taskbarPositionSelect) {
    taskbarPositionSelect.value = POSITIONS.includes(position) ? position : DEFAULT_POSITION;
  }
  if (appearanceTypeSelect) {
    appearanceTypeSelect.value = appearanceType || DEFAULT_APPEARANCE_TYPE;
  }
  if (solidColorInput) {
    solidColorInput.value = solidColor || DEFAULT_SOLID_COLOR;
  }
  if (gradientColor1Input) {
    gradientColor1Input.value = color1 || DEFAULT_GRADIENT_COLOR1;
  }
  if (gradientColor2Input) {
    gradientColor2Input.value = color2 || DEFAULT_GRADIENT_COLOR2;
  }
  if (backgroundTypeSelect) {
    backgroundTypeSelect.value = ['starry', 'color', 'custom', 'preinstalled'].includes(backgroundMode) ? backgroundMode : 'starry';
  }
  if (backgroundColorInput) {
    backgroundColorInput.value = /^#[0-9a-f]{6}$/i.test(backgroundColor || '') ? backgroundColor : '#000000';
  }
  if (pSelect) {
    pSelect.value = p || DEFAULT_p;
  }
  if (wispInput) {
    wispInput.value = wisp || DEFAULT_WISP;
  }
  if (bareInput) {
    bareInput.value = bare || DEFAULT_BARE;
  }
  const customCursorEnabled = panel.querySelector('#customCursorEnabled');
  const customCursorPreset = panel.querySelector('#customCursorPreset');
  const customCursorSize = panel.querySelector('#customCursorSize');
  const customCursorSizeValue = panel.querySelector('#customCursorSizeValue');
  const customCursorColor = panel.querySelector('#customCursorColor');
  const customCursorHoverColor = panel.querySelector('#customCursorHoverColor');
  const customCursorGlyph = panel.querySelector('#customCursorGlyph');
  const customCursorImageName = panel.querySelector('#customCursorImageName');
  const removeCustomCursorImage = panel.querySelector('#removeCustomCursorImage');
  if (customCursorEnabled) customCursorEnabled.checked = customCursorSettings.enabled;
  if (customCursorPreset) customCursorPreset.value = customCursorSettings.preset;
  if (customCursorSize) customCursorSize.value = String(customCursorSettings.size);
  if (customCursorSizeValue) customCursorSizeValue.value = `${customCursorSettings.size} px`;
  if (customCursorColor) customCursorColor.value = customCursorSettings.color;
  if (customCursorHoverColor) customCursorHoverColor.value = customCursorSettings.hoverColor;
  if (customCursorGlyph) customCursorGlyph.value = customCursorSettings.glyph === '✦' && !localStorage.getItem(CUSTOM_CURSOR_KEYS.glyph) ? '' : customCursorSettings.glyph;
  if (customCursorImageName) customCursorImageName.textContent = localStorage.getItem(CUSTOM_CURSOR_KEYS.imageName) || 'No custom image uploaded.';
  if (removeCustomCursorImage) removeCustomCursorImage.disabled = !customCursorSettings.image;
  applyCustomCursorSettings();
  panel.querySelectorAll('.home-status-visibility').forEach(checkbox => {
    checkbox.checked = nebuliProActive && isHomeStatusVisible(checkbox.dataset.homeStatus);
    checkbox.disabled = !nebuliProActive;
  });

  const modeSwitchInput = panel.querySelector('#modeSwitchInput');
  if (modeSwitchInput) {
    modeSwitchInput.checked = getNebuliMode() === 'root';
  }

  const screenCloakingFullscreen = panel.querySelector('.screen-cloaking-fullscreen');
  const screenCloakingShortcut = panel.querySelector('.screen-cloaking-shortcut');
  if (screenCloakingFullscreen) screenCloakingFullscreen.checked = isScreenCloakingFullscreenEnabled();
  if (screenCloakingShortcut) screenCloakingShortcut.value = getScreenCloakingShortcut() === ' ' ? 'Space' : getScreenCloakingShortcut();

  loadCustomApps(panel);
  updateBackgroundControls(panel);

  if (panel) toggleAppearanceInputs(panel);
}

function saveAllSettings(panel) {
  const taskbarFullCheckbox = panel.querySelector('#taskbarFullCheckbox');
  const taskbarCollapseCheckbox = panel.querySelector('#taskbarCollapseCheckbox');
  const taskbarPositionSelect = panel.querySelector('#taskbarPositionSelect');
  const appearanceTypeSelect = panel.querySelector('#appearanceTypeSelect');
  const solidColorInput = panel.querySelector('#solidColorInput');
  const gradientColor1Input = panel.querySelector('#gradientColor1Input');
  const gradientColor2Input = panel.querySelector('#gradientColor2Input');
  const pSelect = panel.querySelector('#pSelect');
  const wispInput = panel.querySelector('#wispInput');
  const bareInput = panel.querySelector('#bareInput');
  if (taskbarFullCheckbox) {
    localStorage.setItem('nebuli-taskbar-full', taskbarFullCheckbox.checked ? 'true' : 'false');
  }
  if (taskbarCollapseCheckbox) {
    localStorage.setItem('nebuli-taskbar-collapse', taskbarCollapseCheckbox.checked ? 'true' : 'false');
  }
  if (taskbarPositionSelect) {
    localStorage.setItem('nebuli-taskbar-position', taskbarPositionSelect.value);
  }
  if (appearanceTypeSelect) {
    localStorage.setItem('nebuli-taskbar-appearance-type', appearanceTypeSelect.value);
  }
  if (solidColorInput) {
    localStorage.setItem('nebuli-taskbar-solid-color', solidColorInput.value);
  }
  if (gradientColor1Input) {
    localStorage.setItem('nebuli-taskbar-gradient-color1', gradientColor1Input.value);
  }
  if (gradientColor2Input) {
    localStorage.setItem('nebuli-taskbar-gradient-color2', gradientColor2Input.value);
  }
  if (pSelect) {
    localStorage.setItem('nebuli-p', pSelect.value);
  }
  if (wispInput) {
    localStorage.setItem('wisp', wispInput.value);
  }
  if (bareInput) {
    localStorage.setItem('bare', bareInput.value);
  }

  toggleAppearanceInputs(panel);
  applyTaskbarSettings();
}

function collapseTaskbar() {
  if (taskbarCollapsed) return;
  taskbarCollapsed = true;
  taskbar.style.opacity = '0';
  taskbar.style.pointerEvents = 'none';
  
  const isFull = localStorage.getItem('nebuli-taskbar-full') === 'true';
  const position = localStorage.getItem('nebuli-taskbar-position') || DEFAULT_POSITION;
  
  taskbarCollapsedHint.style.display = 'block';
  
  if (isFull) {
    if (position === 'bottom') {
      taskbarCollapsedHint.className = 'collapsed-full-bottom';
    } else if (position === 'top') {
      taskbarCollapsedHint.className = 'collapsed-full-top';
    } else if (position === 'left') {
      taskbarCollapsedHint.className = 'collapsed-full-left';
    } else if (position === 'right') {
      taskbarCollapsedHint.className = 'collapsed-full-right';
    }
  } else {
    if (position === 'bottom') {
      taskbarCollapsedHint.className = 'collapsed-bottom';
    } else if (position === 'top') {
      taskbarCollapsedHint.className = 'collapsed-top';
    } else if (position === 'left') {
      taskbarCollapsedHint.className = 'collapsed-left';
    } else if (position === 'right') {
      taskbarCollapsedHint.className = 'collapsed-right';
    }
  }
}

function expandTaskbar() {
  if (!taskbarCollapsed) return;
  taskbarCollapsed = false;
  taskbar.style.opacity = '1';
  taskbar.style.pointerEvents = 'auto';
  taskbarCollapsedHint.style.display = 'none';
  
  if (taskbarCollapseTimeout) {
    clearTimeout(taskbarCollapseTimeout);
  }
}

function scheduleTaskbarCollapse() {
  if (!localStorage.getItem('nebuli-taskbar-collapse') || localStorage.getItem('nebuli-taskbar-collapse') !== 'true') {
    return;
  }
  
  if (taskbarCollapseTimeout) {
    clearTimeout(taskbarCollapseTimeout);
  }
  
  taskbarCollapseTimeout = setTimeout(() => {
    collapseTaskbar();
  }, 2000);
}

function setupTaskbarCollapseListeners() {
  const isCollapseEnabled = localStorage.getItem('nebuli-taskbar-collapse') === 'true';
  
  if (isCollapseEnabled) {
    taskbar.addEventListener('mouseenter', expandTaskbar);
    taskbar.addEventListener('mouseleave', scheduleTaskbarCollapse);
    taskbarCollapsedHint.addEventListener('mouseenter', expandTaskbar);
    taskbarCollapsedHint.addEventListener('mouseleave', scheduleTaskbarCollapse);
  }
}

function removeTaskbarCollapseListeners() {
  taskbar.removeEventListener('mouseenter', expandTaskbar);
  taskbar.removeEventListener('mouseleave', scheduleTaskbarCollapse);
  taskbarCollapsedHint.removeEventListener('mouseenter', expandTaskbar);
  taskbarCollapsedHint.removeEventListener('mouseleave', scheduleTaskbarCollapse);
}

function applyTaskbarSettings() {
  if (!taskbar) return;
  const position = localStorage.getItem('nebuli-taskbar-position') || DEFAULT_POSITION;
  const isFull = localStorage.getItem('nebuli-taskbar-full') === 'true';
  const appearanceType = localStorage.getItem('nebuli-taskbar-appearance-type') || DEFAULT_APPEARANCE_TYPE;
  const solidColor = localStorage.getItem('nebuli-taskbar-solid-color') || DEFAULT_SOLID_COLOR;
  const color1 = localStorage.getItem('nebuli-taskbar-gradient-color1') || DEFAULT_GRADIENT_COLOR1;
  const color2 = localStorage.getItem('nebuli-taskbar-gradient-color2') || DEFAULT_GRADIENT_COLOR2;

  POSITIONS.forEach(p => taskbar.classList.remove(`pos-${p}`));
  taskbar.classList.add(`pos-${position}`);
  taskbar.classList.toggle('taskbar-full', isFull);

  ['glassy', 'solid', 'gradient'].forEach(a => taskbar.classList.remove(`appearance-${a}`));
  taskbar.classList.add(`appearance-${appearanceType}`);

  taskbar.style.background = '';
  if (appearanceType === 'solid') {
    taskbar.style.background = solidColor;
  } else if (appearanceType === 'gradient') {
    taskbar.style.background = `linear-gradient(45deg, ${color1}, ${color2})`;
  }

  if (isFull) {
    if (position === 'left' || position === 'right') {
      taskbar.style.top = '0';
      taskbar.style.bottom = '0';
      taskbar.style.height = '100vh';
      taskbar.style.width = getComputedStyle(document.documentElement).getPropertyValue('--taskbar-h') || '48px';
      taskbar.style.left = position === 'left' ? '0' : '';
      taskbar.style.right = position === 'right' ? '0' : '';
      taskbar.style.transform = 'none';
    } else if (position === 'top' || position === 'bottom') {
      taskbar.style.left = '0';
      taskbar.style.right = '0';
      taskbar.style.width = '100vw';
      taskbar.style.height = getComputedStyle(document.documentElement).getPropertyValue('--taskbar-h') || '48px';
      taskbar.style.top = position === 'top' ? '0' : '';
      taskbar.style.bottom = position === 'bottom' ? '0' : '';
      taskbar.style.transform = 'none';
    }
  } else {
    taskbar.style.top = '';
    taskbar.style.bottom = '';
    taskbar.style.height = '';
    taskbar.style.width = '';
    taskbar.style.left = '';
    taskbar.style.right = '';
    taskbar.style.transform = '';
  }
  
  removeTaskbarCollapseListeners();
  setupTaskbarCollapseListeners();
  expandTaskbar();
}

function setupSettingsBindings(panel) {
  loadAllSettings(panel);
  populatePreinstalledBackgrounds(panel);
  const resetBtn = panel.querySelector('#resetAllSettingsBtn');
  const taskbarFullCheckbox = panel.querySelector('#taskbarFullCheckbox');
  const taskbarCollapseCheckbox = panel.querySelector('#taskbarCollapseCheckbox');
  const taskbarPositionSelect = panel.querySelector('#taskbarPositionSelect');
  const appearanceTypeSelect = panel.querySelector('#appearanceTypeSelect');
  const solidColorInput = panel.querySelector('#solidColorInput');
  const gradientColor1Input = panel.querySelector('#gradientColor1Input');
  const gradientColor2Input = panel.querySelector('#gradientColor2Input');
  const backgroundTypeSelect = panel.querySelector('#backgroundTypeSelect');
  const backgroundColorInput = panel.querySelector('#backgroundColorInput');
  const backgroundFileInput = panel.querySelector('#backgroundFileInput');
  const removeBackgroundBtn = panel.querySelector('#removeBackgroundBtn');
  const pSelect = panel.querySelector('#pSelect');
  const wispInput = panel.querySelector('#wispInput');
  const bareInput = panel.querySelector('#bareInput');
  const addAppBtn = panel.querySelector('#addAppBtn');
  const appUrlInput = panel.querySelector('#appUrlInput');
  const appTitleInput = panel.querySelector('#appTitleInput');
  const modeSwitchInput = panel.querySelector('#modeSwitchInput');
  const screenCloakingStart = panel.querySelector('.screen-cloaking-start');
  const screenCloakingStop = panel.querySelector('.screen-cloaking-stop');
  const screenCloakingFullscreen = panel.querySelector('.screen-cloaking-fullscreen');
  const screenCloakingShortcut = panel.querySelector('.screen-cloaking-shortcut');
  const keyboardShortcutButtons = panel.querySelectorAll('.keyboard-shortcut-capture');
  const customCursorEnabled = panel.querySelector('#customCursorEnabled');
  const customCursorPreset = panel.querySelector('#customCursorPreset');
  const customCursorSize = panel.querySelector('#customCursorSize');
  const customCursorColor = panel.querySelector('#customCursorColor');
  const customCursorHoverColor = panel.querySelector('#customCursorHoverColor');
  const customCursorGlyph = panel.querySelector('#customCursorGlyph');
  const customCursorImage = panel.querySelector('#customCursorImage');
  const customCursorImageName = panel.querySelector('#customCursorImageName');
  const removeCustomCursorImage = panel.querySelector('#removeCustomCursorImage');

  const saveCustomCursorSettings = () => {
    if (customCursorEnabled) localStorage.setItem(CUSTOM_CURSOR_KEYS.enabled, customCursorEnabled.checked ? 'true' : 'false');
    if (customCursorPreset) localStorage.setItem(CUSTOM_CURSOR_KEYS.preset, customCursorPreset.value);
    if (customCursorSize) localStorage.setItem(CUSTOM_CURSOR_KEYS.size, customCursorSize.value);
    if (customCursorColor) localStorage.setItem(CUSTOM_CURSOR_KEYS.color, customCursorColor.value);
    if (customCursorHoverColor) localStorage.setItem(CUSTOM_CURSOR_KEYS.hoverColor, customCursorHoverColor.value);
    if (customCursorGlyph) localStorage.setItem(CUSTOM_CURSOR_KEYS.glyph, customCursorGlyph.value.trim().slice(0, 4) || '✦');
    const sizeValue = panel.querySelector('#customCursorSizeValue');
    if (sizeValue && customCursorSize) sizeValue.value = `${customCursorSize.value} px`;
    applyCustomCursorSettings();
  };
  if (customCursorEnabled) customCursorEnabled.addEventListener('change', saveCustomCursorSettings);
  if (customCursorPreset) customCursorPreset.addEventListener('change', saveCustomCursorSettings);
  if (customCursorSize) customCursorSize.addEventListener('input', saveCustomCursorSettings);
  if (customCursorColor) customCursorColor.addEventListener('input', saveCustomCursorSettings);
  if (customCursorHoverColor) customCursorHoverColor.addEventListener('input', saveCustomCursorSettings);
  if (customCursorGlyph) customCursorGlyph.addEventListener('input', saveCustomCursorSettings);
  if (customCursorImage) {
    customCursorImage.addEventListener('change', () => {
      const file = customCursorImage.files && customCursorImage.files[0];
      if (!file) return;
      if (!['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(file.type) || file.size > 256 * 1024) {
        alert('Choose a PNG, JPEG, GIF, or WebP image up to 256 KB.');
        customCursorImage.value = '';
        return;
      }
      const reader = new FileReader();
      reader.addEventListener('load', () => {
        if (typeof reader.result !== 'string' || !/^data:image\/(?:png|jpeg|gif|webp);base64,/i.test(reader.result)) {
          alert('The selected cursor image could not be read.');
          return;
        }
        try {
          localStorage.setItem(CUSTOM_CURSOR_KEYS.image, reader.result);
          localStorage.setItem(CUSTOM_CURSOR_KEYS.imageName, file.name);
          localStorage.setItem(CUSTOM_CURSOR_KEYS.preset, 'custom');
          if (customCursorPreset) customCursorPreset.value = 'custom';
          if (customCursorImageName) customCursorImageName.textContent = file.name;
          if (removeCustomCursorImage) removeCustomCursorImage.disabled = false;
          applyCustomCursorSettings();
        } catch (error) {
          console.error('Could not save the custom cursor image:', error);
          alert('The cursor image could not be saved in this browser. Please choose a smaller image.');
        }
      });
      reader.addEventListener('error', () => {
        console.error('Could not read the selected custom cursor image.');
        alert('The selected cursor image could not be read.');
      });
      reader.readAsDataURL(file);
    });
  }
  if (removeCustomCursorImage) {
    removeCustomCursorImage.addEventListener('click', () => {
      localStorage.removeItem(CUSTOM_CURSOR_KEYS.image);
      localStorage.removeItem(CUSTOM_CURSOR_KEYS.imageName);
      if (customCursorImage) customCursorImage.value = '';
      if (customCursorImageName) customCursorImageName.textContent = 'No custom image uploaded.';
      removeCustomCursorImage.disabled = true;
      applyCustomCursorSettings();
    });
  }
  if (screenCloakingStart) screenCloakingStart.addEventListener('click', startScreenCloaking);
  if (screenCloakingStop) screenCloakingStop.addEventListener('click', stopScreenCloaking);
  if (screenCloakingFullscreen) {
    screenCloakingFullscreen.addEventListener('change', () => {
      localStorage.setItem(SCREEN_CLOAKING_FULLSCREEN_KEY, screenCloakingFullscreen.checked ? 'true' : 'false');
    });
  }
  if (screenCloakingShortcut) {
    screenCloakingShortcut.addEventListener('keydown', event => {
      event.preventDefault();
      event.stopPropagation();
      if (['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return;
      localStorage.setItem(SCREEN_CLOAKING_SHORTCUT_KEY, event.key);
      screenCloakingShortcut.value = event.key === ' ' ? 'Space' : event.key;
    });
    screenCloakingShortcut.addEventListener('click', () => screenCloakingShortcut.select());
  }
  keyboardShortcutButtons.forEach(button => {
    button.addEventListener('click', () => {
      altUsedWithAnotherKey = false;
      if (activeShortcutCapture) {
        activeShortcutCapture = null;
        updateKeyboardShortcutLabels();
      }
      activeShortcutCapture = {
        button,
        action: button.dataset.shortcutAction
      };
      button.textContent = 'Press a key combination…';
      button.focus();
    });
  });
  updateKeyboardShortcutLabels();
  panel.querySelectorAll('.home-status-visibility').forEach(checkbox => {
    checkbox.addEventListener('change', () => {
      if (!nebuliProActive) {
        checkbox.checked = false;
        return;
      }
      localStorage.setItem(HOME_STATUS_KEYS[checkbox.dataset.homeStatus], checkbox.checked ? 'true' : 'false');
      applyHomeStatusVisibility();
    });
  });
  syncScreenCloakingButtons();

  if (taskbarFullCheckbox) taskbarFullCheckbox.addEventListener('change', () => saveAllSettings(panel));
  if (taskbarCollapseCheckbox) taskbarCollapseCheckbox.addEventListener('change', () => saveAllSettings(panel));
  if (taskbarPositionSelect) taskbarPositionSelect.addEventListener('change', () => saveAllSettings(panel));
  if (appearanceTypeSelect) appearanceTypeSelect.addEventListener('change', () => saveAllSettings(panel));
  if (solidColorInput) solidColorInput.addEventListener('input', () => saveAllSettings(panel));
  if (gradientColor1Input) gradientColor1Input.addEventListener('input', () => saveAllSettings(panel));
  if (gradientColor2Input) gradientColor2Input.addEventListener('input', () => saveAllSettings(panel));
  if (backgroundTypeSelect) {
    backgroundTypeSelect.addEventListener('change', () => {
      const mode = backgroundTypeSelect.value;
      if (mode === 'preinstalled' && !PREINSTALLED_BACKGROUNDS.some(background => background.path === localStorage.getItem(PREINSTALLED_BACKGROUND_KEY))) {
        localStorage.setItem(PREINSTALLED_BACKGROUND_KEY, PREINSTALLED_BACKGROUNDS[0].path);
      }
      localStorage.setItem(BACKGROUND_MODE_KEY, mode);
      refreshBackgroundControls();
      applyBackgroundSettings();
    });
  }
  if (backgroundColorInput) {
    backgroundColorInput.addEventListener('input', () => {
      localStorage.setItem(BACKGROUND_COLOR_KEY, backgroundColorInput.value);
      refreshBackgroundControls();
      if ((localStorage.getItem(BACKGROUND_MODE_KEY) || 'starry') === 'color') {
        applyBackgroundSettings();
      }
    });
  }
  if (backgroundFileInput) {
    backgroundFileInput.addEventListener('change', async () => {
      const file = backgroundFileInput.files && backgroundFileInput.files[0];
      if (!file) return;
      const mediaType = getBackgroundMediaType(file);
      if (!mediaType) {
        alert('Choose a supported image or video file.');
        backgroundFileInput.value = '';
        return;
      }
      try {
        await storeCustomBackground(file);
        localStorage.setItem(BACKGROUND_FILE_NAME_KEY, file.name);
        localStorage.setItem(BACKGROUND_MODE_KEY, 'custom');
        refreshBackgroundControls();
        applyBackgroundSettings();
      } catch (error) {
        console.error('Could not save the custom background:', error);
        alert('The background could not be saved in this browser. Please try a smaller file or another browser.');
      }
    });
  }
  if (removeBackgroundBtn) {
    removeBackgroundBtn.addEventListener('click', async () => {
      try {
        await deleteCustomBackground();
        localStorage.removeItem(BACKGROUND_FILE_NAME_KEY);
        localStorage.setItem(BACKGROUND_MODE_KEY, 'starry');
        refreshBackgroundControls();
        applyBackgroundSettings();
      } catch (error) {
        console.error('Could not remove the custom background:', error);
        alert('The custom background could not be removed. Please try again.');
      }
    });
  }
  if (pSelect) pSelect.addEventListener('change', () => saveAllSettings(panel));
  if (wispInput) wispInput.addEventListener('input', () => saveAllSettings(panel));
  if (bareInput) bareInput.addEventListener('input', () => saveAllSettings(panel));

  if (modeSwitchInput) {
    modeSwitchInput.addEventListener('change', () => {
      if (modeSwitchInput.checked) {
        switchToRootMode();
      } else {
        modeSwitchInput.checked = true;
      }
    });
  }

  if (addAppBtn) {
    addAppBtn.addEventListener('click', () => {
      const url = appUrlInput.value.trim();
      const title = appTitleInput.value.trim();
      
      if (!url || !title) {
        alert('Please fill in both URL and title');
        return;
      }

      const success = addStoredCustomApp(url, title);
      if (success) {
        appUrlInput.value = '';
        appTitleInput.value = '';
        loadCustomApps(panel);
        renderCustomAppButtons();
      } else {
        alert('Invalid URL');
      }
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', async () => {
      localStorage.removeItem('nebuli-taskbar-full');
      localStorage.removeItem('nebuli-taskbar-collapse');
      localStorage.removeItem('nebuli-taskbar-position');
      localStorage.removeItem('nebuli-taskbar-appearance-type');
      localStorage.removeItem('nebuli-taskbar-solid-color');
      localStorage.removeItem('nebuli-taskbar-gradient-color1');
      localStorage.removeItem('nebuli-taskbar-gradient-color2');
      localStorage.removeItem(BACKGROUND_MODE_KEY);
      localStorage.removeItem(BACKGROUND_COLOR_KEY);
      localStorage.removeItem(BACKGROUND_FILE_NAME_KEY);
      localStorage.removeItem(PREINSTALLED_BACKGROUND_KEY);
      localStorage.removeItem('nebuli-p');
      localStorage.removeItem('wisp');
      localStorage.removeItem('bare');
      localStorage.removeItem(SCREEN_CLOAKING_FULLSCREEN_KEY);
      localStorage.removeItem(SCREEN_CLOAKING_SHORTCUT_KEY);
      localStorage.removeItem(KEYBOARD_SHORTCUTS_STORAGE_KEY);
      Object.values(CUSTOM_CURSOR_KEYS).forEach(key => localStorage.removeItem(key));
      localStorage.removeItem(HIDE_HOME_STATUS_KEY);
      Object.values(HOME_STATUS_KEYS).forEach(key => localStorage.removeItem(key));

      try {
        await deleteCustomBackground();
      } catch (error) {
        console.error('Could not clear the stored custom background during settings reset:', error);
        alert('Other settings were reset, but the uploaded background file could not be removed.');
      }
      applyBackgroundSettings();
      refreshBackgroundControls();
      loadAllSettings(panel);
      updateKeyboardShortcutLabels();
      applyHomeStatusVisibility();
      saveAllSettings(panel);
      syncScreenCloakingButtons();
    });
  }

  const settingsPills = panel.querySelectorAll('.settings-pill');
  const sectionContents = panel.querySelectorAll('[data-section-content]');
  const categoryButtons = panel.querySelectorAll('.settings-category-button');
  const settingsGroups = panel.querySelectorAll('.settings-nav-group');
  const settingsSearchInput = panel.querySelector('.settings-search-input');
  const settingsSearchResults = panel.querySelector('.settings-search-results');

  function showCategory(category) {
    settingsGroups.forEach(group => {
      const activeGroup = group.dataset.settingsGroup === category;
      group.classList.toggle('expanded', activeGroup);
      group.querySelectorAll('.settings-pill').forEach(pill => {
        pill.hidden = !activeGroup;
        pill.classList.remove('active');
        pill.removeAttribute('aria-current');
      });
    });
    categoryButtons.forEach(button => {
      const active = button.dataset.category === category;
      button.classList.toggle('active', active);
      button.setAttribute('aria-expanded', String(active));
    });
    sectionContents.forEach(content => {
      content.style.display = content.dataset.sectionContent === `category-${category}` ? 'block' : 'none';
    });
    panel.querySelector('.settings-content').scrollTop = 0;
  }

  function showSection(section, target = null) {
    const navigationItem = [...settingsPills].find(pill => pill.dataset.section === section);
    if (!navigationItem) return;
    const activeGroup = navigationItem.closest('.settings-nav-group');
    settingsGroups.forEach(group => {
      const active = group === activeGroup;
      group.classList.toggle('expanded', active);
      group.querySelectorAll('.settings-pill').forEach(pill => {
        pill.hidden = !active;
        pill.classList.toggle('active', pill === navigationItem);
        if (pill === navigationItem) pill.setAttribute('aria-current', 'page');
        else pill.removeAttribute('aria-current');
      });
    });
    categoryButtons.forEach(button => {
      const active = button.closest('.settings-nav-group') === activeGroup;
      button.classList.toggle('active', active);
      button.setAttribute('aria-expanded', String(active));
    });
    sectionContents.forEach(content => {
      content.style.display = content.dataset.sectionContent === section ? 'block' : 'none';
    });
    panel.querySelector('.settings-content').scrollTop = 0;
    if (target) target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function clearSettingsSearch() {
    if (!settingsSearchInput || !settingsSearchResults) return;
    settingsSearchInput.value = '';
    settingsSearchResults.replaceChildren();
    settingsSearchResults.hidden = true;
  }

  categoryButtons.forEach(button => {
    button.addEventListener('click', () => {
      showCategory(button.dataset.category);
      clearSettingsSearch();
    });
  });

  settingsPills.forEach(pill => {
    pill.addEventListener('click', () => {
      showSection(pill.dataset.section);
      clearSettingsSearch();
    });
  });

  panel.querySelectorAll('[data-open-section]').forEach(card => {
    card.addEventListener('click', () => showSection(card.dataset.openSection));
  });

  if (settingsSearchInput) {
    settingsSearchInput.addEventListener('input', () => {
      const query = settingsSearchInput.value.trim().toLowerCase();
      settingsSearchResults.replaceChildren();
      settingsSearchResults.hidden = !query;
      if (!query) return;

      const addedResults = new Set();
      const addResult = (title, subtitle, destination, target = null) => {
        const key = `${destination}|${title}`;
        if (addedResults.has(key)) return;
        addedResults.add(key);
        const result = document.createElement('button');
        result.type = 'button';
        result.className = 'settings-search-result';
        const resultTitle = document.createElement('span');
        resultTitle.textContent = title;
        const resultSubtitle = document.createElement('small');
        resultSubtitle.textContent = subtitle;
        result.append(resultTitle, resultSubtitle);
        result.addEventListener('click', () => {
          if (destination.startsWith('category-')) {
            showCategory(destination.slice('category-'.length));
            if (target) target.scrollIntoView({ block: 'center', behavior: 'smooth' });
          } else {
            showSection(destination, target);
          }
          clearSettingsSearch();
        });
        settingsSearchResults.appendChild(result);
      };

      categoryButtons.forEach(button => {
        if (button.textContent.toLowerCase().includes(query)) {
          addResult(button.textContent.trim(), 'Category', `category-${button.dataset.category}`);
        }
      });
      settingsPills.forEach(pill => {
        const searchText = `${pill.textContent} ${pill.dataset.search || ''}`.toLowerCase();
        if (searchText.includes(query)) {
          addResult(pill.textContent.trim(), pill.closest('.settings-nav-group')
            .querySelector('.settings-category-button').textContent.trim(), pill.dataset.section);
        }
      });
      panel.querySelectorAll('.settings-category-switcher').forEach(switcher => {
        if (switcher.dataset.search.includes(query)) {
          addResult('Root/OS Switcher', 'Main Settings', 'category-main', switcher);
        }
      });
      panel.querySelectorAll('.settings-content label:not(.settings-search)').forEach(label => {
        if (label.closest('.mode-switch-toggle')) return;
        const container = label.closest('[data-section-content]');
        if (!container) return;
        const control = label.querySelector('input:not(.mode-switch-input), select, textarea, button');
        const controlText = control
          ? [control.getAttribute('placeholder'), control.getAttribute('aria-label'), control.id,
            ...Array.from(control.options || [], option => option.textContent)].filter(Boolean).join(' ')
          : '';
        const title = label.textContent.trim().replace(/\s+/g, ' ');
        if (`${title} ${controlText}`.toLowerCase().includes(query)) {
          const sectionTitle = container.querySelector('.settings-section-title, h1')?.textContent.trim() ||
            container.dataset.sectionContent;
          addResult(title || sectionTitle, sectionTitle, container.dataset.sectionContent, label);
        }
      });
      panel.querySelectorAll('.settings-section button').forEach(button => {
        const container = button.closest('[data-section-content]');
        if (!container) return;
        const title = (button.textContent || button.getAttribute('aria-label') ||
          button.getAttribute('title') || '').trim().replace(/\s+/g, ' ');
        if (!title.toLowerCase().includes(query)) return;
        const sectionTitle = container.querySelector('.settings-section-title, h1')?.textContent.trim() ||
          container.dataset.sectionContent;
        addResult(title, sectionTitle, container.dataset.sectionContent, button);
      });
      if (!settingsSearchResults.childElementCount) {
        const emptyState = document.createElement('small');
        emptyState.className = 'settings-search-empty';
        emptyState.textContent = 'No settings found.';
        settingsSearchResults.appendChild(emptyState);
      }
    });
    settingsSearchInput.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      const firstResult = settingsSearchResults.querySelector('.settings-search-result');
      if (firstResult) {
        event.preventDefault();
        firstResult.click();
      }
    });
  }

  applyTaskbarSettings();
}

function openSettingsInOmnibox(forceNewTab = false) {
  const existingTab = [...tabs.querySelectorAll('.tab')].find(t => {
    const history = histories[t.dataset.id];
    return history && history.showUrl === 'nebuli://settings';
  });
  const settingsIconUrl = document.querySelector('#taskbarSettingsBtn img').src;

  if (existingTab && !forceNewTab) {
    activateTab(existingTab.dataset.id);
  } else {
    addTab('nebuli://settings', 'Settings', 'nebuli://settings', settingsIconUrl);
  }

  wrapper.style.display = 'flex';
  wrapper.classList.remove('fullscreen');
  wrapper.classList.remove('immersive-fullscreen');
  applyRestoredStyles();
  minimizeBubble.style.display = 'none';
  raiseWindowToTop(wrapper);

  if (fullscreenIcon) {
    fullscreenIcon.src = '/assets/img/fullscreen.svg';
    fullscreenBtn.title = 'Toggle Fullscreen';
  }
  trafficMax.title = 'Maximize/Restore Omnibox';
}

function openSettingsWindow() {
  const iconUrl = taskbarSettingsBtn.querySelector('img').src;
  if (appWindowStates.settings && appWindows[appWindowStates.settings]) {
    const windowData = appWindows[appWindowStates.settings];
    if (windowData.minimized) {
      restoreAppWindow(appWindowStates.settings);
    } else {
      raiseWindowToTop(windowData.element);
    }
  } else {
    appWindowStates.settings = createSettingsAppWindow('Settings', 'nebuli://settings', iconUrl);
  }
}

function openShortcutsSettings() {
  openSettingsWindow();
  const settingsWindow = appWindows[appWindowStates.settings];
  const shortcutsPill = settingsWindow?.element.querySelector('.settings-pill[data-section="shortcuts"]');
  if (shortcutsPill) shortcutsPill.click();
}

if (taskbarSettingsBtn) {
  taskbarSettingsBtn.addEventListener('click', e => {
    e.stopPropagation();
    if (toolsTaskbarMode) {
      showDataPopup();
      return;
    }
    openSettingsWindow();
  });
}

applyTaskbarSettings();
renderCustomAppButtons();

function handleFirstOpen() {
  const isOpenedOnce = localStorage.getItem('opened-once');
  if (isOpenedOnce !== 'true') {
    const setupIconUrl = getTaskbarIconForInternal('/setup.html');
    addTab('/setup.html', 'Setup', 'nebuli://setup', setupIconUrl);
    wrapper.style.display = 'flex';
  }
}

window.addEventListener('load', handleFirstOpen);

window.addEventListener('message', event => {
  if (event.data && event.data.action === 'close-embed') {
    const setupTab = [...tabs.querySelectorAll('.tab')].find(t => {
      const history = histories[t.dataset.id];
      return history && history.stack.includes('/setup.html');
    });

    if (setupTab) {
      closeTab(setupTab.dataset.id);
    }

    localStorage.setItem('opened-once', 'true');

    if ([...tabs.querySelectorAll('.tab')].length === 0) {
      wrapper.style.display = 'none';
      minimizeBubble.style.display = 'none';
    }
  }
});

function initializeDefaults() {
  if (!localStorage.getItem('wisp')) {
    localStorage.setItem('wisp', DEFAULT_WISP);
  }
  if (!localStorage.getItem('bare')) {
    localStorage.setItem('bare', DEFAULT_BARE);
  }
  if (!localStorage.getItem('nebuli-p')) {
    localStorage.setItem('nebuli-p', DEFAULT_p);
  }
}

function getLocalStorageSnapshot() {
  const data = Object.create(null);
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    data[key] = localStorage.getItem(key);
  }
  return data;
}

function parseLocalStorageData(text) {
  const data = JSON.parse(text);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Data must be a JSON object of key-value strings.');
  }
  for (const [key, value] of Object.entries(data)) {
    if (typeof value !== 'string') {
      throw new Error(`The value for "${key}" must be a string.`);
    }
  }
  return data;
}

function applyLocalStorageData(data, replace) {
  const previousData = getLocalStorageSnapshot();
  try {
    if (replace) {
      Object.keys(previousData).forEach(key => {
        if (!Object.prototype.hasOwnProperty.call(data, key)) localStorage.removeItem(key);
      });
    }
    Object.entries(data).forEach(([key, value]) => localStorage.setItem(key, value));
  } catch (error) {
    localStorage.clear();
    Object.entries(previousData).forEach(([key, value]) => localStorage.setItem(key, value));
    throw error;
  }
}

function showDataPopup() {
  if (document.getElementById('dataPopupOverlay')) return;

  const overlay = document.createElement('div');
  overlay.id = 'dataPopupOverlay';
  overlay.className = 'data-popup-overlay';

  const dialog = document.createElement('section');
  dialog.className = 'data-popup';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'dataPopupTitle');

  const header = document.createElement('header');
  header.className = 'data-popup-header';

  const title = document.createElement('h2');
  title.id = 'dataPopupTitle';
  title.textContent = 'Nebuli Data';

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'data-popup-close';
  closeButton.title = 'Close';
  closeButton.setAttribute('aria-label', 'Close data manager');
  const closeIcon = document.createElement('img');
  closeIcon.src = '/assets/img/close.svg';
  closeIcon.alt = '';
  closeButton.appendChild(closeIcon);

  const editor = document.createElement('textarea');
  editor.className = 'data-popup-editor';
  editor.setAttribute('aria-label', 'Local storage data as JSON');
  editor.spellcheck = false;
  editor.value = JSON.stringify(getLocalStorageSnapshot(), null, 2);

  const status = document.createElement('div');
  status.className = 'data-popup-status';
  status.setAttribute('role', 'status');

  const actions = document.createElement('div');
  actions.className = 'data-popup-actions';

  const saveButton = document.createElement('button');
  saveButton.type = 'button';
  saveButton.className = 'data-popup-primary';
  saveButton.textContent = 'Save Changes';

  const exportButton = document.createElement('button');
  exportButton.type = 'button';
  exportButton.textContent = 'Export';

  const importButton = document.createElement('button');
  importButton.type = 'button';
  importButton.textContent = 'Import';

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.nbli,application/json';
  fileInput.hidden = true;

  function escapeHandler(event) {
    if (event.key === 'Escape') closePopup();
  }

  const closePopup = () => {
    document.removeEventListener('keydown', escapeHandler);
    overlay.remove();
    taskbarSettingsBtn.focus();
  };

  const setStatus = (message, isError = false) => {
    status.textContent = message;
    status.classList.toggle('error', isError);
  };

  saveButton.addEventListener('click', () => {
    try {
      const data = parseLocalStorageData(editor.value);
      applyLocalStorageData(data, true);
      editor.value = JSON.stringify(getLocalStorageSnapshot(), null, 2);
      setStatus('Saved. Reload the page to apply restored data.');
    } catch (error) {
      setStatus(error.message || 'Could not save this data.', true);
    }
  });

  exportButton.addEventListener('click', () => {
    const timestamp = new Date().toISOString().replace(/:/g, '-');
    const blob = new Blob([JSON.stringify(getLocalStorageSnapshot())], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const download = document.createElement('a');
    download.href = url;
    download.download = `${timestamp}.nbli`;
    download.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus('Data exported.');
  });

  importButton.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = parseLocalStorageData(reader.result);
        applyLocalStorageData(data, false);
        editor.value = JSON.stringify(getLocalStorageSnapshot(), null, 2);
        setStatus('Data imported. Reload the page to apply restored settings.');
      } catch (error) {
        setStatus(error.message || 'Invalid .nbli file.', true);
      }
    };
    reader.onerror = () => setStatus('Could not read this file.', true);
    reader.readAsText(file);
  });

  closeButton.addEventListener('click', closePopup);
  overlay.addEventListener('click', event => {
    if (event.target === overlay) closePopup();
  });

  header.append(title, closeButton);
  actions.append(saveButton, exportButton, importButton, fileInput);
  dialog.append(header, editor, status, actions);
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);
  document.addEventListener('keydown', escapeHandler);
  editor.focus();
}

let altUsedWithAnotherKey = false;

function runKeyboardShortcut(action) {
  if (action === 'startMenu') {
    toggleStartMenu();
  } else if (action === 'newTab') {
    const iconUrl = TASKBAR_DEFAULT_ICONS.browserBtn.icon;
    addTab('/search.html', 'New Tab', 'nebuli://search', iconUrl);
    if (getComputedStyle(wrapper).display === 'none') {
      wrapper.style.display = 'flex';
      minimizeBubble.style.display = 'none';
    }
  } else if (action === 'closeTab') {
    const activeTab = document.querySelector('.tab.active');
    if (activeTab) closeTab(activeTab.dataset.id);
  } else if (action === 'newWindow') {
    if (getComputedStyle(wrapper).display === 'none') {
      const iconUrl = TASKBAR_DEFAULT_ICONS.browserBtn.icon;
      addTab('/search.html', 'New Tab', 'nebuli://search', iconUrl);
      wrapper.style.display = 'flex';
      minimizeBubble.style.display = 'none';
    }
  } else if (action === 'shortcuts') {
    openShortcutsSettings();
  }
}

document.addEventListener('keydown', event => {
  if (activeShortcutCapture) {
    event.preventDefault();
    event.stopPropagation();
    if (event.altKey && event.key !== 'Alt') altUsedWithAnotherKey = true;
    if (event.key === 'Escape') {
      activeShortcutCapture = null;
      updateKeyboardShortcutLabels();
      return;
    }
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) {
      activeShortcutCapture.pendingModifier = event.key;
      return;
    }
    const capture = activeShortcutCapture;
    activeShortcutCapture = null;
    saveKeyboardShortcutBinding(capture.action, {
      key: event.key,
      alt: event.altKey,
      ctrl: event.ctrlKey,
      shift: event.shiftKey,
      meta: event.metaKey
    });
    return;
  }

  const bindings = getKeyboardShortcutBindings();
  if (event.target.closest?.('.screen-cloaking-shortcut') ||
    (event.target.closest?.('input, textarea, select, [contenteditable="true"]') &&
      !isKeyboardShortcutMatch(event, bindings.shortcuts))) return;
  if (event.key === 'Alt') {
    altUsedWithAnotherKey = false;
    event.preventDefault();
    return;
  }
  if (event.altKey) altUsedWithAnotherKey = true;

  KEYBOARD_SHORTCUTS.forEach(shortcut => {
    if (shortcut.id !== 'startMenu' && isKeyboardShortcutMatch(event, bindings[shortcut.id])) {
      event.preventDefault();
      runKeyboardShortcut(shortcut.id);
    } else if (shortcut.id === 'startMenu' && event.key !== 'Alt' &&
      isKeyboardShortcutMatch(event, bindings[shortcut.id])) {
      event.preventDefault();
      runKeyboardShortcut(shortcut.id);
    }
  });
});

document.addEventListener('keyup', event => {
  if (activeShortcutCapture && ['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) {
    event.preventDefault();
    event.stopPropagation();
    const capture = activeShortcutCapture;
    activeShortcutCapture = null;
    saveKeyboardShortcutBinding(capture.action, {
      key: capture.pendingModifier || event.key,
      alt: false,
      ctrl: false,
      shift: false,
      meta: false
    });
    return;
  }

  if (!['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return;
  if (event.key === 'Alt') event.preventDefault();
  if (event.key !== 'Alt' || !altUsedWithAnotherKey) {
    const bindings = getKeyboardShortcutBindings();
    KEYBOARD_SHORTCUTS.forEach(shortcut => {
      if (isKeyboardShortcutMatch(event, bindings[shortcut.id])) runKeyboardShortcut(shortcut.id);
    });
  }
  if (event.key === 'Alt') altUsedWithAnotherKey = false;
});