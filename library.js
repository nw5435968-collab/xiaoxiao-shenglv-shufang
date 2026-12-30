const items = window.readingLibrary;
const stage = document.querySelector('#media-stage');
const video = document.querySelector('#video');
const videoMode = document.querySelector('#video-mode');
const audioMode = document.querySelector('#audio-mode');
const listenPanel = document.querySelector('#listen-panel');
const playAudio = document.querySelector('#play-audio');
const seek = document.querySelector('#seek');
const length = document.querySelector('#length');
const elapsed = document.querySelector('#elapsed');
const playingTitle = document.querySelector('#playing-title');
const playingDetail = document.querySelector('#playing-detail');
const listenTitle = document.querySelector('#listen-title');
const playError = document.querySelector('#play-error');
const catalog = document.querySelector('#catalog');
const results = document.querySelector('#results');
const query = document.querySelector('#query');
const tabs = document.querySelector('#tabs');
const share = document.querySelector('#share');
const status = document.querySelector('#status');
const groups = [['全部', '全部'], ['上卷', '声律启蒙 · 上卷'], ['下卷', '声律启蒙 · 下卷'], ['古诗', '经典古诗'], ['收藏', '收藏']];
const matchKey = (text) => text.replace(/[\s，、。·《》]/g, '').toLowerCase();
const indexed = items.map((item) => ({
  ...item,
  searchKey: matchKey([item.title, item.group, item.author, ...item.paragraphs].join(' ')),
}));
const tabButtons = new Map();
let mode = 'video';
let selection;
let activeGroup = '全部';
let favorites = new Set();
let statusTimer;

try {
  const stored = JSON.parse(localStorage.getItem('shenglv-media-favorites') || '[]');
  if (Array.isArray(stored)) favorites = new Set(stored);
} catch {
  // The favorites controls remain usable for the current visit.
}

function create(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content) element.textContent = content;
  return element;
}

function timeLabel(time) {
  if (!Number.isFinite(time) || time < 0) return '0:00';
  const seconds = Math.floor(time);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function notify(message) {
  clearTimeout(statusTimer);
  status.textContent = message;
  status.hidden = false;
  statusTimer = setTimeout(() => { status.hidden = true; }, 2800);
}

function updatePlayback() {
  const duration = Number.isFinite(video.duration) ? video.duration : selection?.seconds || 0;
  const position = video.currentTime || 0;
  seek.value = duration ? String(Math.round((position / duration) * 1000)) : '0';
  seek.disabled = !Number.isFinite(video.duration);
  elapsed.textContent = timeLabel(position);
  length.textContent = timeLabel(duration);
  seek.setAttribute('aria-valuetext', elapsed.textContent + ' / ' + length.textContent);
  playAudio.textContent = video.paused || video.ended ? '播放声音' : '暂停';
}

function showPlaybackError(text) {
  playError.textContent = text;
  playError.hidden = false;
}

function startPlayback() {
  playError.hidden = true;
  video.play().catch((error) => {
    if (error.name !== 'AbortError' && !video.error) {
      showPlaybackError('请再点一次播放。');
    }
  });
}

function setMode(next) {
  mode = next;
  const listening = mode === 'audio';
  stage.classList.toggle('listening', listening);
  video.controls = !listening;
  video.tabIndex = listening ? -1 : 0;
  listenPanel.hidden = !listening;
  videoMode.setAttribute('aria-pressed', String(!listening));
  audioMode.setAttribute('aria-pressed', String(listening));
  updatePlayback();
}

function select(item, play) {
  if (item.id !== selection?.id) {
    selection = item;
    playError.hidden = true;
    video.src = item.source;
    video.setAttribute('aria-label', item.title + '朗读视频');
    playingTitle.textContent = item.title;
    playingDetail.textContent = item.group === '古诗' ? item.author : '《声律启蒙》' + item.group;
    listenTitle.textContent = item.title;
    updatePlayback();
  }
  if (play) {
    startPlayback();
    document.querySelector('#watch').scrollIntoView({ block: 'start' });
  }
  for (const button of catalog.querySelectorAll('.track')) {
    button.setAttribute('aria-current', String(button.dataset.clip === item.id));
  }
}

function updateStar(button, item) {
  const starred = favorites.has(item.id);
  button.textContent = starred ? '★' : '☆';
  button.setAttribute('aria-pressed', String(starred));
  button.setAttribute('aria-label', (starred ? '取消收藏' : '收藏') + item.title);
}

function clipCard(item) {
  const card = create('article', 'clip-card');
  const track = create('button', 'track');
  track.type = 'button';
  track.dataset.clip = item.id;
  track.setAttribute('aria-current', String(item.id === selection?.id));
  const icon = create('span', 'track-icon', '▶');
  icon.setAttribute('aria-hidden', 'true');
  const detail = create('span', 'track-detail');
  detail.append(create('strong', '', item.title), create('span', '', (item.group === '古诗' ? item.author : item.group) + ' · ' + timeLabel(item.seconds)));
  track.append(icon, detail);
  track.addEventListener('click', () => select(item, true));
  const star = create('button', 'favorite');
  star.type = 'button';
  updateStar(star, item);
  star.addEventListener('click', () => {
    const starred = favorites.has(item.id);
    if (starred) favorites.delete(item.id);
    else favorites.add(item.id);
    let saved = true;
    try {
      localStorage.setItem('shenglv-media-favorites', JSON.stringify([...favorites]));
    } catch {
      saved = false;
    }
    notify(starred ? '已取消收藏' : saved ? '已收藏到本机' : '已收藏，本次打开有效');
    if (activeGroup === '收藏') {
      render();
      tabButtons.get('收藏').focus({ preventScroll: true });
    } else {
      updateStar(star, item);
    }
  });
  card.append(track, star);
  return card;
}

function render() {
  const words = query.value.trim().split(/\s+/).map(matchKey).filter(Boolean);
  const matches = indexed.filter((item) => (
    (activeGroup === '全部' || item.group === activeGroup ||
      (activeGroup === '收藏' && favorites.has(item.id))) &&
    words.every((word) => item.searchKey.includes(word))
  ));
  catalog.replaceChildren();
  for (const group of ['上卷', '下卷', '古诗']) {
    const list = matches.filter((item) => item.group === group);
    if (!list.length) continue;
    const section = create('section', 'playlist');
    const heading = create('h3', 'playlist-heading', group === '古诗' ? '经典古诗' : '《声律启蒙》' + group);
    heading.append(create('span', 'playlist-count', list.length + ' 集'));
    const grid = create('div', 'clip-grid');
    grid.append(...list.map(clipCard));
    section.append(heading, grid);
    catalog.append(section);
  }
  results.textContent = matches.length ? '共 ' + matches.length + ' 集' :
    (activeGroup === '收藏' && !favorites.size ? '点选集右侧的星标即可收藏。' : '没有找到匹配内容。');
  for (const [key, button] of tabButtons) {
    button.setAttribute('aria-pressed', String(key === activeGroup));
    if (key === '收藏') button.textContent = favorites.size ? '收藏 ' + favorites.size : '收藏';
  }
}

for (const [key, label] of groups) {
  const button = create('button', 'tab', label);
  button.type = 'button';
  button.addEventListener('click', () => {
    activeGroup = key;
    render();
  });
  tabButtons.set(key, button);
  tabs.append(button);
}

videoMode.addEventListener('click', () => setMode('video'));
audioMode.addEventListener('click', () => setMode('audio'));
for (const event of ['loadedmetadata', 'durationchange', 'timeupdate', 'play', 'pause', 'ended']) {
  video.addEventListener(event, updatePlayback);
}
video.addEventListener('error', () => {
  showPlaybackError('这一集暂时无法播放。请刷新页面，或稍后再试。');
});
playAudio.addEventListener('click', () => {
  if (video.paused || video.ended) startPlayback();
  else video.pause();
});
seek.addEventListener('input', () => {
  if (Number.isFinite(video.duration)) video.currentTime = Number(seek.value) * video.duration / 1000;
});
query.addEventListener('input', render);

if (location.protocol === 'https:' || location.protocol === 'http:') {
  share.hidden = false;
  share.addEventListener('click', async () => {
    const url = new URL(location.pathname, location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      notify('链接已复制，可以粘贴到微信。');
    } catch {
      clearTimeout(statusTimer);
      status.textContent = '长按链接即可复制';
      const field = create('input');
      field.type = 'url';
      field.value = url;
      field.readOnly = true;
      field.setAttribute('aria-label', '书房分享链接');
      status.append(field);
      status.hidden = false;
      field.select();
      status.addEventListener('focusout', () => { status.hidden = true; }, { once: true });
    }
  });
}

document.querySelector('#catalog-info').textContent = items.length + ' 集 · 可看视频或只听声音';
document.querySelector('#controls').hidden = false;
select(items[0], false);
setMode('video');
render();
