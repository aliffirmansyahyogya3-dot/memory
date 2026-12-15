const starterMemories = [];
const STORAGE_KEY = 'ours-memory-notebook-v3';
const COVER_EMOJI_KEY = 'ours-memory-cover-emojis-v1';
const $ = id => document.getElementById(id);
let memories = readMemories();
let coverEmojis = readCoverEmojis();
let pageFlip = null;
let isOpen = false;
let editingIndex = null;
let pendingEmojiPage = 0;
let placingEmoji = '';
let placingPhoto = '';
let pendingPhotoFiles = [];
let stickerDrag = null;
let suppressStickerClick = false;
let soundEnabled = true;
let audioContext = null;
let toastTimer;
let wheelReady = true;
let pendingPageIndex = 0;
try { soundEnabled = localStorage.getItem('ours-notebook-sound') !== 'off'; } catch {}

function readMemories() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved.map(memory => ({ ...memory, photoStickers: photoStickersFor(memory), emojis: Array.isArray(memory.emojis) ? memory.emojis : [] })) : structuredClone(starterMemories);
  }
  catch { return structuredClone(starterMemories); }
}
function readCoverEmojis() {
  try {
    const saved = JSON.parse(localStorage.getItem(COVER_EMOJI_KEY));
    return Array.isArray(saved) ? saved.filter(item => item && typeof item.emoji === 'string') : [];
  } catch { return []; }
}
function persistCoverEmojis() {
  try { localStorage.setItem(COVER_EMOJI_KEY, JSON.stringify(coverEmojis)); return true; }
  catch { showToast('Could not save the cover sticker in this browser.'); return false; }
}
function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(memories)); return true; }
  catch { showToast('Browser storage is full. Try removing a photo.'); return false; }
}
function esc(value = '') {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
function dateLabel(value) {
  if (!value) return 'a day to remember';
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? 'a day to remember' : date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
}
function photoStickersFor(memory) {
  if (Array.isArray(memory?.photoStickers)) return memory.photoStickers.filter(photo => photo && typeof photo.src === 'string').map(photo => ({
    x: 50, y: 50, width: 30, crop: 1, cropX: 50, cropY: 50, border: '#fffdf5', locked: false, ...photo
  }));
  const oldPhotos = Array.isArray(memory?.photos) ? memory.photos : typeof memory?.photo === 'string' ? [memory.photo] : [];
  return oldPhotos.filter(photo => typeof photo === 'string').map((src, index) => ({
    src, x: 28 + (index % 3) * 22, y: 35 + (Math.floor(index / 3) % 3) * 22,
    width: 30, crop: 1, cropX: 50, cropY: 50, border: '#fffdf5', locked: false
  }));
}
function stickerLayerMarkup(memory, pageIndex) {
  const stickers = Array.isArray(memory?.emojis) ? memory.emojis : [];
  const items = stickers.map((sticker, index) => {
    const x = Math.max(6, Math.min(94, Number(sticker.x) || 50));
    const y = Math.max(8, Math.min(92, Number(sticker.y) || 48));
    const emoji = esc(sticker.emoji || '💖');
    const locked = Boolean(sticker.locked);
    return `<div class="emoji-sticker-wrap${locked ? ' is-locked' : ''}${y > 58 ? ' menu-above' : ''}" data-page-index="${pageIndex}" data-sticker-index="${index}" style="left:${x}%;top:${y}%"><button class="emoji-sticker" type="button" aria-label="${emoji} sticker${locked ? ', pinned' : ', draggable'}" aria-expanded="false">${emoji}</button><span class="sticker-menu" hidden><button type="button" data-sticker-action="pin">${locked ? 'Unpin' : 'Pin'}</button><button type="button" data-sticker-action="delete">Delete</button></span></div>`;
  }).join('');
  const photos = photoStickersFor(memory).map((photo, index) => {
    const x = Math.max(5, Math.min(95, Number(photo.x) || 50));
    const y = Math.max(7, Math.min(93, Number(photo.y) || 50));
    const width = Math.max(14, Math.min(68, Number(photo.width) || 30));
    const crop = Math.max(1, Math.min(2.5, Number(photo.crop) || 1));
    const cropX = Math.max(0, Math.min(100, Number.isFinite(Number(photo.cropX)) ? Number(photo.cropX) : 50));
    const cropY = Math.max(0, Math.min(100, Number.isFinite(Number(photo.cropY)) ? Number(photo.cropY) : 50));
    const aspectRatio = Math.max(.35, Math.min(3.5, Number(photo.aspectRatio) || (4 / 3)));
    const border = /^#[0-9a-f]{6}$/i.test(photo.border || '') ? photo.border : '#fffdf5';
    const locked = Boolean(photo.locked);
    return `<div class="page-photo-sticker${locked ? ' is-locked' : ''}${y > 58 ? ' menu-above' : ''}${x < 28 ? ' menu-right' : x > 72 ? ' menu-left' : ''}" data-page-index="${pageIndex}" data-photo-index="${index}" style="left:${x}%;top:${y}%;width:${width}%;--photo-aspect:${aspectRatio};--photo-border:${border};--photo-crop:${crop};--photo-crop-x:${cropX}%;--photo-crop-y:${cropY}%"><button class="page-photo-image" type="button" aria-label="Photo sticker${locked ? ', pinned' : ', draggable'}" aria-expanded="false"><img src="${esc(photo.src)}" alt="Photo sticker"></button>${locked ? '' : '<button class="photo-resize-handle" type="button" aria-label="Resize photo"></button>'}<div class="photo-sticker-menu" hidden><button type="button" data-photo-action="pin">${locked ? 'Unpin' : 'Pin'}</button><button type="button" data-photo-action="delete">Delete</button><label>Zoom / crop <input type="range" min="100" max="250" step="5" value="${Math.round(crop * 100)}" data-photo-action="crop"></label><label>Crop left/right <input type="range" min="0" max="100" value="${cropX}" data-photo-action="crop-x"></label><label>Crop up/down <input type="range" min="0" max="100" value="${cropY}" data-photo-action="crop-y"></label><label>Border <input type="color" value="${border}" data-photo-action="border"></label></div></div>`;
  }).join('');
  return `<div class="sticker-layer${pageIndex === 'cover' ? ' cover-sticker-layer' : ''}">${photos}${items}</div>`;
}
function coverStickerLayerMarkup() {
  return stickerLayerMarkup({ emojis: coverEmojis, photoStickers: [] }, 'cover');
}
function refreshCoverStickerLayers() {
  const template = document.createElement('template');
  template.innerHTML = coverStickerLayerMarkup();
  document.querySelectorAll('.cover-sticker-layer').forEach(layer => layer.replaceWith(template.content.cloneNode(true)));
}
function pageMarkup(memory, number) {
  const pageIndex = number - 1;
  const title = memory?.title?.trim() || '';
  const text = memory?.text?.trim() || '';
  const date = memory?.date ? `<div class="date-line">${esc(dateLabel(memory.date))}</div>` : '';
  const heading = title ? `<h2 class="memory-title">${esc(title)}</h2>` : '';
  const note = text ? `<p class="memory-note">${esc(text)}</p>` : '';
  const content = [date, heading, note].filter(Boolean).join('');
  return `<div class="flip-page" data-density="soft"><div class="page-sheet" data-page-index="${pageIndex}"><div class="page-holes" aria-hidden="true"></div><div class="page-margin"></div><div class="memory-content">${content}</div>${stickerLayerMarkup(memory, pageIndex)}<span class="page-doodle">♡</span></div></div>`;
}
function makeCoverPage(back = false) {
  const wrapper = document.createElement('div');
  wrapper.innerHTML = back
    ? '<div class="flip-page book-cover-page" data-density="hard"><div class="cover-page-surface cover-back-surface"><span class="cover-back-frame"></span><span>kept with love</span><b>♡</b></div></div>'
    : '<div class="flip-page book-cover-page" data-density="hard"><div class="cover-page-surface cover-front-surface"></div></div>';
  const page = wrapper.firstElementChild;
  if (!back) {
    const surface = page.querySelector('.cover-front-surface');
    surface.append($('frontCover').querySelector('.cover-front-design').cloneNode(true));
    surface.insertAdjacentHTML('beforeend', coverStickerLayerMarkup());
  }
  return page;
}
function makePageElements() {
  const pages = [makeCoverPage(), ...memories.map((memory, index) => {
    const node = document.createElement('div');
    node.innerHTML = pageMarkup(memory, index + 1);
    const page = node.firstElementChild;
    guardPhotoMenuEvents(page);
    return page;
  })];
  if (memories.length === 0) {
    for (let index = 0; index < 2; index++) {
      const blank = document.createElement('div');
      blank.innerHTML = pageMarkup(null, index + 1);
      guardPhotoMenuEvents(blank.firstElementChild);
      pages.push(blank.firstElementChild);
    }
  } else if (memories.length % 2) {
    const blank = document.createElement('div');
    blank.innerHTML = pageMarkup(null, memories.length + 1);
    guardPhotoMenuEvents(blank.firstElementChild);
    pages.push(blank.firstElementChild);
  }
  pages.push(makeCoverPage(true));
  return pages;
}
function guardPhotoMenuEvents(root) {
  root?.querySelectorAll('.photo-sticker-menu').forEach(menu => {
    menu.addEventListener('pointerdown', event => event.stopPropagation());
    const wrap = menu.closest('.page-photo-sticker');
    const pageIndex = Number(wrap.dataset.pageIndex);
    const photoIndex = Number(wrap.dataset.photoIndex);
    const photo = memories[pageIndex]?.photoStickers?.[photoIndex];
    const image = wrap.querySelector('.page-photo-image img');
    if (photo && image) {
      image.style.objectPosition = `${photo.cropX ?? 50}% ${photo.cropY ?? 50}%`;
      image.style.transformOrigin = `${photo.cropX ?? 50}% ${photo.cropY ?? 50}%`;
      image.style.transform = `scale(${photo.crop ?? 1})`;
    }
    menu.querySelectorAll('[data-photo-action^="crop"],[data-photo-action="border"]').forEach(control => {
      control.addEventListener('pointerdown', event => {
        event.stopPropagation();
        if (control.type !== 'range') return;
        try { control.setPointerCapture(event.pointerId); } catch {}
        setPhotoRangeFromPointer(control, event.clientX);
        updatePhotoSetting(control, false);
      });
      control.addEventListener('pointermove', event => {
        if (control.type !== 'range' || !control.hasPointerCapture?.(event.pointerId)) return;
        event.stopPropagation();
        setPhotoRangeFromPointer(control, event.clientX);
        updatePhotoSetting(control, false);
      });
      control.addEventListener('pointerup', event => {
        if (control.type !== 'range') return;
        event.stopPropagation();
        updatePhotoSetting(control, true);
      });
      control.addEventListener('pointercancel', event => {
        if (control.type === 'range') updatePhotoSetting(control, true);
        event.stopPropagation();
      });
      control.addEventListener('input', () => updatePhotoSetting(control, false));
      control.addEventListener('change', () => updatePhotoSetting(control, true));
    });
  });
}
function setPhotoRangeFromPointer(control, clientX) {
  const rect = control.getBoundingClientRect();
  if (!rect.width) return;
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  const min = Number(control.min || 0);
  const max = Number(control.max || 100);
  const step = Number(control.step || 1);
  const stepped = Math.round((min + ratio * (max - min) - min) / step) * step + min;
  control.value = String(Math.max(min, Math.min(max, stepped)));
}
function drawSpiral() {
  const coil = $('coil');
  const pageHeight = $('spread').clientHeight || 560;
  const count = Math.max(20, Math.min(46, Math.floor(pageHeight / 17)));
  const pitch = pageHeight / count;
  $('spread').style.setProperty('--ring-pitch', `${pitch}px`);
  const loops = Array.from({ length: count }, (_, i) => {
    const middle = i * pitch + pitch / 2;
    const top = middle - 6.5;
    const bottom = middle + 6.5;
    return `<path class="wire-shadow" d="M5 ${middle} C5 ${top + 1} 8 ${top} 12 ${top} H24 C28 ${top} 31 ${top + 1} 31 ${middle} C31 ${bottom - 1} 28 ${bottom} 24 ${bottom} H12 C8 ${bottom} 5 ${bottom - 1} 5 ${middle}Z"/><path class="wire-highlight" d="M7 ${middle - 1} C7 ${top + 2} 9 ${top + 1} 12 ${top + 1} H24 C27 ${top + 1} 29 ${top + 3} 29 ${middle}"/>`;
  }).join('');
  coil.innerHTML = `<svg viewBox="0 0 36 ${pageHeight}" preserveAspectRatio="none" role="presentation">${loops}</svg>`;
}
function updateCounter(pageIndex = pageFlip?.getCurrentPageIndex() || 0) {
  if (!pageFlip) return;
  $('notebook').classList.toggle('cover-centered', pageIndex === 0);
  const portrait = pageFlip.getOrientation() === 'portrait';
  const paddedMemoryCount = memories.length ? memories.length + (memories.length % 2) : 2;
  $('notebook').classList.toggle('back-cover-centered', pageIndex >= paddedMemoryCount + 1);
  if (pageIndex === 0) {
    $('pageStatus').textContent = 'Cover';
    $('previousButton').disabled = true;
    $('nextButton').disabled = false;
    $('editLeftButton').disabled = true;
    $('editRightButton').disabled = true;
    return;
  }
  if (pageIndex >= paddedMemoryCount + 1) {
    $('pageStatus').textContent = 'Back cover';
    $('previousButton').disabled = false;
    $('nextButton').disabled = true;
    $('editLeftButton').disabled = true;
    $('editRightButton').disabled = true;
    return;
  }
  const memoryPageIndex = pageIndex - 1;
  if (memoryPageIndex >= memories.length) {
    $('pageStatus').textContent = memories.length ? 'Blank page' : 'Blank pages';
    $('previousButton').disabled = false;
    $('nextButton').disabled = false;
    $('editLeftButton').disabled = true;
    $('editRightButton').disabled = true;
    return;
  }
  if (!memories.length) return;
  const start = memoryPageIndex + 1;
  const end = Math.min(memoryPageIndex + (portrait ? 1 : 2), memories.length);
  $('pageStatus').textContent = `${start}–${Math.max(start, end)} / ${memories.length}`;
  $('previousButton').disabled = false;
  $('nextButton').disabled = false;
  $('editLeftButton').disabled = memoryPageIndex >= memories.length;
  $('editRightButton').disabled = memoryPageIndex + 1 >= memories.length;
}
function currentMemoryPageIndex() {
  const pageIndex = pageFlip?.getCurrentPageIndex();
  return Number.isInteger(pageIndex) ? Math.max(0, pageIndex - 1) : pendingPageIndex;
}
function buildBook() {
  if (pageFlip) return;
  if (!window.St?.PageFlip) {
    showToast('Run npm install, then restart the notebook.');
    return;
  }
  const root = $('spread');
  const pages = makePageElements();
  pageFlip = new St.PageFlip(root, {
    width: 500,
    height: 700,
    size: 'stretch',
    minWidth: 150,
    maxWidth: 850,
    minHeight: 220,
    maxHeight: 1190,
    usePortrait: false,
    startPage: pendingPageIndex + 1,
    drawShadow: true,
    maxShadowOpacity: .28,
    flippingTime: 850,
    showCover: true,
    mobileScrollSupport: false,
    useMouseEvents: true,
    showPageCorners: true,
    disableFlipByClick: true
  });
  pageFlip.on('flip', event => updateCounter(event.data));
  pageFlip.on('changeState', event => {
    if (event.data === 'flipping') {
      playPaperSound();
      $('notebook').classList.remove('cover-centered', 'back-cover-centered');
    }
  });
  pageFlip.loadFromHTML(pages);
  drawSpiral();
  $('notebook').classList.add('ready');
  updateCounter(pendingPageIndex + 1);
  pageFlip.turnToPage(pendingPageIndex + 1);
}
function burstHearts() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = $('heartBurst');
  const context = canvas.getContext('2d');
  const width = window.innerWidth;
  const height = window.innerHeight;
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  canvas.hidden = false;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  const sprite = document.createElement('canvas');
  sprite.width = 36;
  sprite.height = 36;
  const heartContext = sprite.getContext('2d');
  heartContext.font = '32px Arial';
  heartContext.textAlign = 'center';
  heartContext.textBaseline = 'middle';
  const gradient = heartContext.createLinearGradient(5, 4, 30, 32);
  gradient.addColorStop(0, '#ffb6ca');
  gradient.addColorStop(.5, '#ed6d91');
  gradient.addColorStop(1, '#c94b79');
  heartContext.fillStyle = gradient;
  heartContext.fillText('♥︎', 18, 18);
  const particles = Array.from({ length: 1000 }, () => {
    const angle = Math.random() * Math.PI * 2;
    const speed = .06 + Math.random() * .25;
    return {
      x: width * (.5 + (Math.random() - .5) * .16),
      y: height * (.58 + (Math.random() - .5) * .12),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - .11,
      size: 7 + Math.random() * 21,
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - .5) * .002,
      delay: Math.random() * 420,
      lifetime: 1550 + Math.random() * 950
    };
  });
  const started = performance.now();
  function frame(now) {
    const elapsed = now - started;
    context.clearRect(0, 0, width, height);
    for (const particle of particles) {
      const age = elapsed - particle.delay;
      if (age < 0 || age > particle.lifetime) continue;
      const progress = age / particle.lifetime;
      const alpha = Math.min(1, age / 120) * Math.pow(1 - progress, 1.5);
      const x = particle.x + particle.vx * age;
      const y = particle.y + particle.vy * age;
      context.globalAlpha = alpha * .88;
      context.translate(x, y);
      context.rotate(particle.rotation + particle.spin * age);
      context.drawImage(sprite, -particle.size / 2, -particle.size / 2, particle.size, particle.size);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    context.globalAlpha = 1;
    if (elapsed < 2700) requestAnimationFrame(frame);
    else { context.clearRect(0, 0, width, height); canvas.hidden = true; }
  }
  requestAnimationFrame(frame);
}
function openBook() {
  if (isOpen) return;
  isOpen = true;
  burstHearts();
  $('frontCover').setAttribute('aria-expanded', 'true');
  $('frontCover').setAttribute('aria-hidden', 'true');
  const notebook = $('notebook');
  notebook.classList.remove('closed');
  notebook.classList.add('opening');
  $('controls').hidden = false;
  window.setTimeout(() => notebook.classList.add('open'), 40);
  window.setTimeout(buildBook, 80);
  window.setTimeout(() => notebook.classList.remove('opening'), 1120);
}
function playPaperSound() {
  if (!soundEnabled) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  try {
    audioContext ||= new AudioContextClass();
    if (audioContext.state === 'suspended') audioContext.resume();
    const context = audioContext;
    const duration = .78;
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * duration), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const volume = context.createGain();
    const now = context.currentTime;
    source.buffer = buffer;
    filter.type = 'bandpass';
    filter.Q.value = .62;
    filter.frequency.setValueAtTime(1750, now);
    filter.frequency.exponentialRampToValueAtTime(950, now + .34);
    filter.frequency.exponentialRampToValueAtTime(2100, now + duration);
    volume.gain.setValueAtTime(.001, now);
    volume.gain.exponentialRampToValueAtTime(.055, now + .08);
    volume.gain.exponentialRampToValueAtTime(.022, now + .28);
    volume.gain.exponentialRampToValueAtTime(.048, now + .4);
    volume.gain.exponentialRampToValueAtTime(.001, now + duration);
    source.connect(filter); filter.connect(volume); volume.connect(context.destination);
    source.start(now); source.stop(now + duration);
  } catch { /* Sound is optional when browser audio is unavailable. */ }
}
function playPopSound() {
  if (!soundEnabled) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  try {
    audioContext ||= new AudioContextClass();
    if (audioContext.state === 'suspended') audioContext.resume();
    const oscillator = audioContext.createOscillator();
    const volume = audioContext.createGain();
    const now = audioContext.currentTime;
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(760, now);
    oscillator.frequency.exponentialRampToValueAtTime(260, now + .11);
    volume.gain.setValueAtTime(.11, now);
    volume.gain.exponentialRampToValueAtTime(.001, now + .12);
    oscillator.connect(volume);
    volume.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + .13);
  } catch { /* Pop sound is optional when browser audio is unavailable. */ }
}
function startAmbientEffects() {
  const layer = $('ambientEffects');
  const loveEmojis = ['💖', '💘', '💕', '💓', '💝'];
  const spawnHeart = side => {
    const heart = document.createElement('button');
    heart.type = 'button';
    heart.className = `floating-heart from-${side}`;
    heart.textContent = loveEmojis[Math.floor(Math.random() * loveEmojis.length)];
    heart.setAttribute('aria-label', 'Pop floating heart');
    heart.style.setProperty('--edge-offset', `${3 + Math.random() * 8}vw`);
    heart.style.setProperty('--heart-drift', `${(Math.random() - .5) * 11}vw`);
    heart.style.setProperty('--heart-duration', `${4.2 + Math.random() * 1.5}s`);
    heart.addEventListener('click', () => {
      if (heart.classList.contains('is-popping')) return;
      heart.classList.add('is-popping');
      playPopSound();
    });
    heart.addEventListener('animationend', event => {
      if (event.animationName === 'heart-pop' || event.animationName === 'heart-rise') heart.remove();
    });
    layer.append(heart);
  };
  const spawnPair = () => {
    spawnHeart('left'); spawnHeart('right');
    spawnHeart('left'); spawnHeart('right');
  };
  spawnPair();
  window.setInterval(spawnPair, 1000);

  const chicks = ['🐣', '🐤', '🐥'];
  const spawnChick = () => {
    const chick = document.createElement('span');
    const reverse = Math.random() < .5;
    chick.className = `passing-chick${reverse ? ' reverse' : ''}`;
    chick.textContent = chicks[Math.floor(Math.random() * chicks.length)];
    chick.setAttribute('aria-hidden', 'true');
    chick.style.setProperty('--chick-duration', `${7 + Math.random() * 6}s`);
    chick.style.setProperty('--chick-bottom', `${3 + Math.random() * 7}px`);
    layer.append(chick);
    chick.addEventListener('animationend', () => chick.remove(), { once: true });
    window.setTimeout(spawnChick, 4500 + Math.random() * 7500);
  };
  window.setTimeout(spawnChick, 2600);
  layer.addEventListener('click', event => {
    if (event.target.closest('.floating-heart')) event.stopPropagation();
  });
}
function showToast(message) {
  const node = $('toast');
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => node.classList.remove('show'), 2300);
}
function replacePages(targetPage = 0) {
  pendingPageIndex = targetPage;
  if (!pageFlip) return;
  pageFlip.updateFromHtml(makePageElements());
  pageFlip.turnToPage(targetPage + 1);
  updateCounter(targetPage + 1);
}

$('frontCover').addEventListener('click', event => {
  if (event.target.closest('.emoji-sticker-wrap')) return;
  if (placingEmoji) {
    placeEmojiOnCover($('frontCover'), event.clientX, event.clientY);
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  openBook();
});
$('frontCover').addEventListener('keydown', event => {
  if (event.target !== event.currentTarget || !['Enter', ' '].includes(event.key)) return;
  event.preventDefault();
  if (placingEmoji) {
    const rect = event.currentTarget.getBoundingClientRect();
    placeEmojiOnCover(event.currentTarget, rect.left + rect.width / 2, rect.top + rect.height / 2);
  } else openBook();
});
$('settingsButton').addEventListener('click', () => {
  const open = $('settingsMenu').hidden;
  $('settingsMenu').hidden = !open;
  $('settingsButton').setAttribute('aria-expanded', String(open));
});
document.addEventListener('click', event => {
  if (!event.target.closest('#settingsMenu') && !event.target.closest('#settingsButton')) {
    $('settingsMenu').hidden = true;
    $('settingsButton').setAttribute('aria-expanded', 'false');
  }
});
$('soundButton').addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  try { localStorage.setItem('ours-notebook-sound', soundEnabled ? 'on' : 'off'); } catch {}
  $('soundButton').textContent = soundEnabled ? 'Sound on' : 'Sound off';
  $('soundButton').setAttribute('aria-pressed', String(soundEnabled));
});
$('soundButton').textContent = soundEnabled ? 'Sound on' : 'Sound off';
$('soundButton').setAttribute('aria-pressed', String(soundEnabled));
$('previousButton').addEventListener('click', () => pageFlip ? pageFlip.flipPrev('top') : openBook());
$('nextButton').addEventListener('click', () => pageFlip ? pageFlip.flipNext('top') : openBook());
document.addEventListener('keydown', event => {
  if (!$('dialogBackdrop').hidden) { if (event.key === 'Escape') closeDialog(); return; }
  if (!$('emojiPicker').hidden) { if (event.key === 'Escape') hideEmojiPicker(); return; }
  if (event.key === 'Escape' && placingEmoji) { placingEmoji = ''; $('emojiPlacementGhost').hidden = true; return; }
  if (event.key === 'Escape' && placingPhoto) { placingPhoto = ''; pendingPhotoFiles = []; $('photoPlacementGhost').hidden = true; return; }
  if (event.key === 'Escape') { $('settingsMenu').hidden = true; $('settingsButton').setAttribute('aria-expanded', 'false'); }
  if (event.target.closest('input, textarea, select')) return;
  if (['d', 'ArrowRight'].includes(event.key)) { event.preventDefault(); pageFlip ? pageFlip.flipNext('top') : openBook(); }
  if (['a', 'ArrowLeft'].includes(event.key)) { event.preventDefault(); pageFlip ? pageFlip.flipPrev('top') : openBook(); }
});
$('spread').addEventListener('wheel', event => {
  const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.shiftKey ? event.deltaY : 0;
  if (Math.abs(delta) > 14) {
    event.preventDefault();
    if (!wheelReady) return;
    if (!pageFlip) openBook();
    else if (delta > 0) pageFlip.flipNext('top'); else pageFlip.flipPrev('top');
    wheelReady = false;
    window.setTimeout(() => { wheelReady = true; }, 950);
  }
}, { passive: false });

function imageAsJpeg(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read one of those photos.'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('Could not open one of those photos.'));
      image.onload = () => {
        const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve({ src: canvas.toDataURL('image/jpeg', .78), aspectRatio: Math.max(.35, Math.min(3.5, image.width / image.height)) });
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
async function prepareNextPhoto() {
  const file = pendingPhotoFiles.shift();
  if (!file) { placingPhoto = ''; $('photoPlacementGhost').hidden = true; return; }
  try {
    placingPhoto = await imageAsJpeg(file);
    placingEmoji = '';
    $('emojiPlacementGhost').hidden = true;
    const ghost = $('photoPlacementGhost');
    ghost.querySelector('img').src = placingPhoto.src;
    ghost.style.setProperty('--photo-aspect', String(placingPhoto.aspectRatio));
    ghost.style.left = `${window.innerWidth / 2}px`;
    ghost.style.top = `${window.innerHeight / 2}px`;
    ghost.hidden = false;
    if (!isOpen) openBook();
    showToast(`Tap a page to place photo${pendingPhotoFiles.length ? ` (${pendingPhotoFiles.length} more)` : ''}.`);
  } catch (error) {
    showToast(error.message || 'Could not load that photo.');
    if (pendingPhotoFiles.length) prepareNextPhoto();
  }
}
function openDialog(index = null) {
  editingIndex = Number.isInteger(index) && index >= 0 && index < memories.length ? index : null;
  const memory = editingIndex === null ? null : memories[editingIndex];
  $('memoryForm').reset();
  $('dialogTitle').textContent = memory ? 'Edit page' : 'New page';
  $('memoryTitle').value = memory?.title || '';
  $('memoryDate').value = memory?.date || '';
  $('memoryText').value = memory?.text || '';
  $('dialogBackdrop').hidden = false;
  $('memoryTitle').focus();
}
function closeDialog() { $('dialogBackdrop').hidden = true; editingIndex = null; }
$('addPhotoButton').addEventListener('click', () => $('photoFiles').click());
$('photoFiles').addEventListener('change', event => {
  const files = Array.from(event.target.files || []);
  const images = files.filter(file => file.type.startsWith('image/'));
  if (images.length !== files.length) showToast('Some files were skipped because they are not images.');
  const wasEmpty = pendingPhotoFiles.length === 0 && !placingPhoto;
  pendingPhotoFiles.push(...images);
  if (wasEmpty && images.length) prepareNextPhoto();
  event.target.value = '';
});
$('addButton').addEventListener('click', openDialog);
$('editLeftButton').addEventListener('click', () => openDialog(currentMemoryPageIndex()));
$('editRightButton').addEventListener('click', () => openDialog(currentMemoryPageIndex() + 1));
$('closeDialog').addEventListener('click', closeDialog);
$('cancelDialog').addEventListener('click', closeDialog);
$('dialogBackdrop').addEventListener('click', event => { if (event.target === $('dialogBackdrop')) closeDialog(); });
function showEmojiPicker(anchor, pageIndex) {
  pendingEmojiPage = pageIndex;
  const picker = $('emojiPicker');
  picker.hidden = false;
  const rect = anchor.getBoundingClientRect();
  const left = Math.max(8, Math.min(window.innerWidth - 296, rect.left));
  const top = Math.max(8, Math.min(window.innerHeight - 230, rect.bottom + 8));
  picker.style.left = `${left}px`;
  picker.style.top = `${top}px`;
}
function hideEmojiPicker() { $('emojiPicker').hidden = true; }
$('addEmojiButton').addEventListener('click', event => {
  placingPhoto = '';
  pendingPhotoFiles = [];
  $('photoPlacementGhost').hidden = true;
  const currentPage = currentMemoryPageIndex();
  showEmojiPicker(event.currentTarget, currentPage);
});
function ensureMemoryPage(index) {
  while (memories.length <= index) memories.push({ title: '', date: '', text: '', photoStickers: [], emojis: [] });
  memories[index].emojis ||= [];
  memories[index].photoStickers ||= [];
  return memories[index];
}
function refreshStickerLayer(index) {
  const sheets = $('spread').querySelectorAll(`.page-sheet[data-page-index="${index}"]`);
  if (!sheets.length) {
    replacePages(Math.floor(index / 2) * 2);
    return;
  }
  const fragment = document.createElement('template');
  fragment.innerHTML = stickerLayerMarkup(memories[index], index);
  sheets.forEach(sheet => {
    const current = sheet.querySelector('.sticker-layer');
    if (current) {
      const replacement = fragment.content.cloneNode(true);
      current.replaceWith(replacement);
      guardPhotoMenuEvents(sheet);
    }
  });
  if (pageFlip) updateCounter(pageFlip.getCurrentPageIndex());
}
function firstEmoji(value) {
  return typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value.trim()))[0]?.segment || ''
    : Array.from(value.trim())[0] || '';
}
function selectEmoji(value, clientX = window.innerWidth / 2, clientY = window.innerHeight / 2) {
  const emoji = firstEmoji(value);
  if (!emoji) return;
  placingPhoto = '';
  pendingPhotoFiles = [];
  $('photoPlacementGhost').hidden = true;
  placingEmoji = emoji;
  const ghost = $('emojiPlacementGhost');
  ghost.textContent = emoji;
  ghost.style.left = `${clientX}px`;
  ghost.style.top = `${clientY}px`;
  ghost.hidden = false;
  hideEmojiPicker();
  if (!isOpen) showToast('Tap the cover to place this emoji.');
  else showToast(pageFlip?.getCurrentPageIndex() === 0 ? 'Tap the cover to place this emoji.' : 'Tap any page to place the emoji exactly there.');
}
function placeEmojiOnCover(target, clientX, clientY) {
  const rect = target.getBoundingClientRect();
  const sticker = {
    emoji: placingEmoji,
    x: Math.max(6, Math.min(94, (clientX - rect.left) / rect.width * 100)),
    y: Math.max(8, Math.min(92, (clientY - rect.top) / rect.height * 100)),
    locked: false
  };
  coverEmojis.push(sticker);
  if (!persistCoverEmojis()) coverEmojis.pop();
  placingEmoji = '';
  $('emojiPlacementGhost').hidden = true;
  refreshCoverStickerLayers();
  showToast('Emoji placed on the cover. Tap it to pin or delete.');
}
function placeEmojiOnPage(sheet, clientX, clientY) {
  const emoji = placingEmoji;
  if (!emoji || !sheet) return;
  const pageIndex = Number(sheet.dataset.pageIndex);
  const rect = sheet.getBoundingClientRect();
  const x = Math.max(6, Math.min(94, (clientX - rect.left) / rect.width * 100));
  const y = Math.max(8, Math.min(92, (clientY - rect.top) / rect.height * 100));
  const memory = ensureMemoryPage(pageIndex);
  memory.emojis.push({ emoji, x, y, locked: false });
  persist();
  placingEmoji = '';
  $('emojiPlacementGhost').hidden = true;
  pendingEmojiPage = pageIndex;
  refreshStickerLayer(pageIndex);
  showToast('Emoji placed. Tap it to pin or delete.');
}
function placePhotoOnPage(sheet, clientX, clientY) {
  if (!placingPhoto || !sheet) return;
  const pageIndex = Number(sheet.dataset.pageIndex);
  const rect = sheet.getBoundingClientRect();
  const memory = ensureMemoryPage(pageIndex);
  memory.photoStickers ||= [];
  memory.photoStickers.push({
    src: placingPhoto.src,
    aspectRatio: placingPhoto.aspectRatio,
    x: Math.max(8, Math.min(92, (clientX - rect.left) / rect.width * 100)),
    y: Math.max(10, Math.min(90, (clientY - rect.top) / rect.height * 100)),
    width: 32, crop: 1, cropX: 50, cropY: 50, border: '#fffdf5', locked: false
  });
  if (!persist()) {
    memory.photoStickers.pop();
    placingPhoto = '';
    $('photoPlacementGhost').hidden = true;
    refreshStickerLayer(pageIndex);
    showToast('This browser is out of storage. Export a backup or remove photos before adding more.');
    if (pendingPhotoFiles.length) window.setTimeout(prepareNextPhoto, 30);
    return;
  }
  placingPhoto = '';
  $('photoPlacementGhost').hidden = true;
  refreshStickerLayer(pageIndex);
  if (pendingPhotoFiles.length) window.setTimeout(prepareNextPhoto, 30);
  else showToast('Photo placed. Tap it to crop, pin, change its border, or delete it.');
}
$('closeEmojiPicker').addEventListener('click', hideEmojiPicker);
$('emojiPicker').querySelectorAll('[data-emoji]').forEach(option => {
  option.addEventListener('click', event => selectEmoji(option.dataset.emoji, event.clientX, event.clientY));
});
$('addCustomEmojiButton').addEventListener('click', event => {
  selectEmoji($('customEmoji').value, event.clientX, event.clientY);
  $('customEmoji').value = '';
});
$('customEmojiForm').addEventListener('submit', event => {
  event.preventDefault();
  selectEmoji($('customEmoji').value);
  $('customEmoji').value = '';
});
$('notebook').addEventListener('click', event => {
  if (placingPhoto) {
    const sheet = event.target.closest('.page-sheet');
    if (sheet) {
      placePhotoOnPage(sheet, event.clientX, event.clientY);
      event.preventDefault();
      event.stopPropagation();
    }
    return;
  }
  if (placingEmoji && !event.target.closest('.emoji-sticker-wrap')) {
    const sheet = event.target.closest('.page-sheet');
    const cover = event.target.closest('.cover-front-surface');
    if (sheet || cover) {
      if (cover) placeEmojiOnCover(cover, event.clientX, event.clientY);
      else placeEmojiOnPage(sheet, event.clientX, event.clientY);
      event.preventDefault();
      event.stopPropagation();
    }
    return;
  }
  const photoAction = event.target.closest('[data-photo-action]');
  if (photoAction) {
    const action = photoAction.dataset.photoAction;
    if (action.startsWith('crop') || action === 'border') return;
    const wrap = photoAction.closest('.page-photo-sticker');
    const pageIndex = Number(wrap.dataset.pageIndex);
    const photoIndex = Number(wrap.dataset.photoIndex);
    const photos = memories[pageIndex]?.photoStickers || [];
    if (action === 'delete') photos.splice(photoIndex, 1);
    else if (photos[photoIndex]) photos[photoIndex].locked = !photos[photoIndex].locked;
    persist();
    refreshStickerLayer(pageIndex);
    showToast(action === 'delete' ? 'Photo deleted.' : 'Photo pin updated.');
    return;
  }
  if (event.target.closest('.photo-sticker-menu')) return;
  const actionButton = event.target.closest('[data-sticker-action]');
  if (actionButton) {
    const wrap = actionButton.closest('.emoji-sticker-wrap');
    const isCover = wrap.dataset.pageIndex === 'cover';
    const pageIndex = Number(wrap.dataset.pageIndex);
    const stickerIndex = Number(wrap.dataset.stickerIndex);
    const stickers = isCover ? coverEmojis : memories[pageIndex]?.emojis || [];
    if (actionButton.dataset.stickerAction === 'delete') stickers.splice(stickerIndex, 1);
    else if (stickers[stickerIndex]) stickers[stickerIndex].locked = !stickers[stickerIndex].locked;
    if (isCover) { persistCoverEmojis(); refreshCoverStickerLayers(); }
    else { persist(); refreshStickerLayer(pageIndex); }
    showToast(actionButton.dataset.stickerAction === 'delete' ? 'Emoji deleted.' : 'Emoji pin updated.');
    return;
  }
  const stickerButton = event.target.closest('.emoji-sticker');
  if (stickerButton) {
    if (suppressStickerClick) { suppressStickerClick = false; return; }
    const menu = stickerButton.nextElementSibling;
    const willOpen = menu.hidden;
    document.querySelectorAll('.sticker-menu').forEach(item => { item.hidden = true; item.parentElement.classList.remove('menu-open'); });
    menu.hidden = !willOpen;
    if (willOpen) stickerButton.parentElement.classList.add('menu-open');
    stickerButton.setAttribute('aria-expanded', String(willOpen));
    event.stopPropagation();
    return;
  }
  const photoButton = event.target.closest('.page-photo-image');
  if (photoButton) {
    if (suppressStickerClick) { suppressStickerClick = false; return; }
    const menu = photoButton.parentElement.querySelector('.photo-sticker-menu');
    const willOpen = menu.hidden;
    document.querySelectorAll('.sticker-menu,.photo-sticker-menu').forEach(item => { item.hidden = true; item.parentElement.classList.remove('menu-open'); });
    menu.hidden = !willOpen;
    if (willOpen) photoButton.parentElement.classList.add('menu-open');
    photoButton.setAttribute('aria-expanded', String(willOpen));
    event.stopPropagation();
    return;
  }
  document.querySelectorAll('.sticker-menu,.photo-sticker-menu').forEach(item => { item.hidden = true; item.parentElement.classList.remove('menu-open'); });
});
function updatePhotoSetting(control, save) {
  const wrap = control.closest('.page-photo-sticker');
  const pageIndex = Number(wrap.dataset.pageIndex);
  const photoIndex = Number(wrap.dataset.photoIndex);
  const photo = memories[pageIndex]?.photoStickers?.[photoIndex];
  if (!photo) return;
  const image = wrap.querySelector('.page-photo-image img');
  if (control.dataset.photoAction === 'crop') {
    photo.crop = Number(control.value) / 100;
    wrap.style.setProperty('--photo-crop', String(photo.crop));
    image.style.transform = `scale(${photo.crop})`;
  } else if (control.dataset.photoAction === 'crop-x') {
    if (Number(photo.crop) <= 1.001) {
      photo.crop = 1.5;
      wrap.style.setProperty('--photo-crop', String(photo.crop));
      wrap.querySelector('[data-photo-action="crop"]').value = '150';
    }
    photo.cropX = Number(control.value);
    wrap.style.setProperty('--photo-crop-x', `${photo.cropX}%`);
    image.style.objectPosition = `${photo.cropX}% ${photo.cropY ?? 50}%`;
    image.style.transformOrigin = `${photo.cropX}% ${photo.cropY ?? 50}%`;
  } else if (control.dataset.photoAction === 'crop-y') {
    if (Number(photo.crop) <= 1.001) {
      photo.crop = 1.5;
      wrap.style.setProperty('--photo-crop', String(photo.crop));
      wrap.querySelector('[data-photo-action="crop"]').value = '150';
    }
    photo.cropY = Number(control.value);
    wrap.style.setProperty('--photo-crop-y', `${photo.cropY}%`);
    image.style.objectPosition = `${photo.cropX ?? 50}% ${photo.cropY}%`;
    image.style.transformOrigin = `${photo.cropX ?? 50}% ${photo.cropY}%`;
  } else {
    photo.border = control.value;
    wrap.style.setProperty('--photo-border', photo.border);
  }
  if (save) persist();
}
$('spread').addEventListener('load', event => {
  const image = event.target;
  if (!image.matches('.page-photo-image img')) return;
  const wrap = image.closest('.page-photo-sticker');
  const pageIndex = Number(wrap.dataset.pageIndex);
  const photoIndex = Number(wrap.dataset.photoIndex);
  const photo = memories[pageIndex]?.photoStickers?.[photoIndex];
  if (!photo || Number(photo.aspectRatio) > 0 || !image.naturalWidth || !image.naturalHeight) return;
  photo.aspectRatio = image.naturalWidth / image.naturalHeight;
  wrap.style.setProperty('--photo-aspect', String(photo.aspectRatio));
  persist();
}, true);
document.addEventListener('click', event => {
  if (!event.target.closest('#emojiPicker') && !event.target.closest('#addEmojiButton')) hideEmojiPicker();
});
$('notebook').addEventListener('pointerdown', event => {
  if (placingPhoto && event.target.closest('.page-sheet')) {
    event.stopPropagation();
    return;
  }
  if (placingEmoji && (event.target.closest('.page-sheet') || event.target.closest('.cover-front-surface'))) {
    event.stopPropagation();
    return;
  }
  if (event.target.closest('.photo-sticker-menu')) return;
  if (event.target.closest('.sticker-menu')) {
    event.stopPropagation();
    return;
  }
  const resizeHandle = event.target.closest('.photo-resize-handle');
  if (resizeHandle) {
    event.stopPropagation();
    try { resizeHandle.setPointerCapture(event.pointerId); } catch {}
    const wrap = resizeHandle.closest('.page-photo-sticker');
    const pageIndex = Number(wrap.dataset.pageIndex);
    const photoIndex = Number(wrap.dataset.photoIndex);
    const pageWidth = wrap.closest('.page-sheet').getBoundingClientRect().width;
    stickerDrag = {
      kind: 'photo-resize', wrap, pageIndex, stickerIndex: photoIndex,
      startX: event.clientX, startY: event.clientY,
      startWidth: Number(memories[pageIndex]?.photoStickers?.[photoIndex]?.width) || 32,
      pageWidth, width: 0, moved: false
    };
    return;
  }
  const photoButton = event.target.closest('.page-photo-image');
  if (photoButton) {
    event.stopPropagation();
    try { photoButton.setPointerCapture(event.pointerId); } catch {}
    const wrap = photoButton.closest('.page-photo-sticker');
    const pageIndex = Number(wrap.dataset.pageIndex);
    const photoIndex = Number(wrap.dataset.photoIndex);
    if (memories[pageIndex]?.photoStickers?.[photoIndex]?.locked) return;
    stickerDrag = { kind: 'photo', wrap, pageIndex, stickerIndex: photoIndex, startX: event.clientX, startY: event.clientY, x: 0, y: 0, moved: false };
    return;
  }
  const stickerButton = event.target.closest('.emoji-sticker');
  if (!stickerButton) return;
  event.stopPropagation();
  const wrap = stickerButton.closest('.emoji-sticker-wrap');
  const coverSticker = wrap.dataset.pageIndex === 'cover';
  const pageIndex = coverSticker ? 'cover' : Number(wrap.dataset.pageIndex);
  const stickerIndex = Number(wrap.dataset.stickerIndex);
  const stickers = coverSticker ? coverEmojis : memories[pageIndex]?.emojis;
  if (stickers?.[stickerIndex]?.locked) return;
  stickerDrag = { kind: coverSticker ? 'cover-emoji' : 'emoji', wrap, pageIndex, stickerIndex, startX: event.clientX, startY: event.clientY, x: 0, y: 0, moved: false };
}, true);
$('notebook').addEventListener('pointermove', event => {
  if (placingPhoto) {
    const ghost = $('photoPlacementGhost');
    ghost.style.left = `${event.clientX}px`;
    ghost.style.top = `${event.clientY}px`;
  }
  if (placingEmoji) {
    const ghost = $('emojiPlacementGhost');
    ghost.style.left = `${event.clientX}px`;
    ghost.style.top = `${event.clientY}px`;
  }
  if (!stickerDrag) return;
  event.stopPropagation();
  if (Math.hypot(event.clientX - stickerDrag.startX, event.clientY - stickerDrag.startY) > 4) stickerDrag.moved = true;
  if (!stickerDrag.moved) return;
  if (stickerDrag.kind === 'photo-resize') {
    stickerDrag.width = Math.max(14, Math.min(68, stickerDrag.startWidth + (event.clientX - stickerDrag.startX) / stickerDrag.pageWidth * 100));
    stickerDrag.wrap.style.width = `${stickerDrag.width}%`;
    return;
  }
  const positionArea = stickerDrag.wrap.closest('.page-sheet,.cover-front-surface,#frontCover');
  const rect = positionArea.getBoundingClientRect();
  stickerDrag.x = Math.max(6, Math.min(94, (event.clientX - rect.left) / rect.width * 100));
  stickerDrag.y = Math.max(8, Math.min(92, (event.clientY - rect.top) / rect.height * 100));
  stickerDrag.wrap.style.left = `${stickerDrag.x}%`;
  stickerDrag.wrap.style.top = `${stickerDrag.y}%`;
  stickerDrag.wrap.classList.toggle('menu-above', stickerDrag.y > 58);
  if (stickerDrag.kind === 'photo') {
    stickerDrag.wrap.classList.toggle('menu-right', stickerDrag.x < 28);
    stickerDrag.wrap.classList.toggle('menu-left', stickerDrag.x > 72);
  }
});
function finishStickerDrag() {
  if (!stickerDrag) return;
  if (stickerDrag.moved) {
    const items = stickerDrag.kind.startsWith('photo')
      ? memories[stickerDrag.pageIndex]?.photoStickers
      : stickerDrag.kind === 'cover-emoji' ? coverEmojis : memories[stickerDrag.pageIndex]?.emojis;
    const sticker = items?.[stickerDrag.stickerIndex];
    if (sticker) {
      if (stickerDrag.kind === 'photo-resize') sticker.width = stickerDrag.width;
      else { sticker.x = stickerDrag.x; sticker.y = stickerDrag.y; }
      if (stickerDrag.kind === 'cover-emoji') persistCoverEmojis();
      else persist();
    }
    suppressStickerClick = true;
    window.setTimeout(() => { suppressStickerClick = false; }, 500);
  }
  stickerDrag = null;
}
window.addEventListener('pointerup', finishStickerDrag);
window.addEventListener('pointercancel', finishStickerDrag);
$('memoryForm').addEventListener('submit', event => {
  event.preventDefault();
  const memory = {
    title: $('memoryTitle').value.trim(), date: $('memoryDate').value, text: $('memoryText').value.trim(),
    photoStickers: editingIndex === null ? [] : photoStickersFor(memories[editingIndex]),
    emojis: editingIndex === null ? [] : (memories[editingIndex].emojis || [])
  };
  const wasEditing = editingIndex !== null;
  const targetIndex = editingIndex === null ? memories.length : editingIndex;
  if (editingIndex === null) memories.push(memory);
  else memories[editingIndex] = memory;
  persist();
  const targetSpread = Math.floor(targetIndex / 2) * 2;
  if (!isOpen) { pendingPageIndex = targetSpread; openBook(); }
  else replacePages(targetSpread);
  closeDialog();
  event.target.reset();
  showToast(wasEditing ? 'Page updated in this browser.' : 'New page saved in this browser.');
});
$('resetButton').addEventListener('click', () => {
  if (!window.confirm('Clear this browser’s memories and photos, leaving blank pages?')) return;
  memories = structuredClone(starterMemories);
  coverEmojis = [];
  persist();
  persistCoverEmojis();
  refreshCoverStickerLayers();
  if (!isOpen) { pendingPageIndex = 0; openBook(); }
  else replacePages(0);
  showToast('The notebook is back to its first pages.');
});
$('exportButton').addEventListener('click', () => {
  const file = new Blob([JSON.stringify({ memories, coverEmojis }, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'our-memory-book.json';
  link.click();
  URL.revokeObjectURL(link.href);
  showToast('Memory backup downloaded. Import this file on another device.');
});
$('importButton').addEventListener('click', () => $('importFile').click());
$('importFile').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const backup = JSON.parse(await file.text());
    const imported = Array.isArray(backup) ? backup : backup?.memories;
    if (!Array.isArray(imported) || imported.some(item => !item || typeof item.title !== 'string' || typeof item.text !== 'string')) {
      throw new Error('This file is not an Our Memory backup.');
    }
    memories = imported.map(item => ({ title: item.title.slice(0, 70), date: String(item.date || ''), text: item.text.slice(0, 500), photoStickers: photoStickersFor(item), emojis: Array.isArray(item.emojis) ? item.emojis : [] }));
    if (!Array.isArray(backup)) coverEmojis = Array.isArray(backup.coverEmojis) ? backup.coverEmojis : [];
    persistCoverEmojis();
    refreshCoverStickerLayers();
    if (!persist()) throw new Error('This backup is too large for this browser. Try one without some photos.');
    if (!isOpen) { pendingPageIndex = 0; openBook(); }
    else replacePages(0);
    showToast('Backup imported into this browser.');
  } catch (error) {
    showToast(error.message || 'Could not read that backup file.');
  }
  event.target.value = '';
});
window.addEventListener('resize', drawSpiral);
refreshCoverStickerLayers();
startAmbientEffects();
