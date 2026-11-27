'use strict';

const STORAGE_KEY = 'typemaster-history-v1';
const THEME_KEY = 'typemaster-theme';
const SETTINGS_KEY = 'typemaster-settings';

const textBank = {
  easy: [
    'Saya belajar mengetik agar dapat menulis dengan lebih cepat dan rapi.',
    'Latihan yang rutin membantu kita menjadi lebih baik setiap hari.',
    'Komputer dapat membantu manusia belajar, bekerja, dan berkarya.',
    'Mulailah dengan perlahan, lalu tingkatkan kecepatan secara bertahap.'
  ],
  medium: [
    'Teknologi memberikan banyak kesempatan untuk belajar, berkreasi, dan berbagi informasi.',
    'Kemampuan mengetik yang baik membutuhkan latihan, fokus, serta ketelitian.',
    'Setiap kesalahan adalah kesempatan untuk memahami sesuatu dengan lebih baik.',
    'Gunakan waktu dengan bijak agar setiap kegiatan menjadi lebih produktif.'
  ],
  hard: [
    'Pengembangan teknologi membutuhkan kreativitas, ketekunan, dan kemampuan memecahkan masalah.',
    'Ketelitian saat mengetik membantu mengurangi kesalahan dalam menyampaikan informasi.',
    'Belajar pemrograman melatih cara berpikir logis, sistematis, dan terstruktur.',
    'Di era digital, kemampuan mengolah informasi menjadi keterampilan yang sangat berguna.'
  ]
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

let historyData = loadHistory();
let settings = loadSettings();
let currentPage = 'home';
let targetText = '';
let timerInterval = null;
let timeLeft = 30;
let totalDuration = 30;
let startedAt = null;
let testRunning = false;
let lastResult = null;
let toastTimeout = null;

function loadHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch (error) {
    return [];
  }
}

function loadSettings() {
  try {
    return Object.assign({ duration: '30', sound: false }, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'));
  } catch (error) {
    return { duration: '30', sound: false };
  }
}

function saveHistory() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(historyData));
  } catch (error) {
    showToast('Browser tidak dapat menyimpan riwayat.');
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (error) {
    showToast('Pengaturan tidak dapat disimpan.');
  }
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('show'), 2400);
}

function formatDate(dateValue) {
  return new Date(dateValue).toLocaleString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

function navigate(page) {
  const validPages = ['home', 'typing', 'result', 'history', 'settings'];
  if (!validPages.includes(page)) return;
  if (page !== 'typing' && testRunning) stopTest(false);
  currentPage = page;
  $$('.page').forEach((section) => section.classList.toggle('active', section.id === `page-${page}`));
  $$('.nav-link').forEach((button) => button.classList.toggle('active', button.dataset.page === page));
  const titles = { home: 'Dashboard', typing: 'Typing Test', result: 'Hasil latihan', history: 'Riwayat', settings: 'Pengaturan' };
  $('#breadcrumbTitle').textContent = titles[page];
  $('#sidebar').classList.remove('open');
  if (page === 'home') renderDashboard();
  if (page === 'history') renderHistory();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function randomText(difficulty) {
  const list = textBank[difficulty] || textBank.medium;
  let choice = list[Math.floor(Math.random() * list.length)];
  if (choice === targetText && list.length > 1) {
    choice = list[(list.indexOf(choice) + 1) % list.length];
  }
  return choice;
}

function setQuote(text) {
  targetText = text;
  const quote = $('#quoteDisplay');
  quote.replaceChildren();
  Array.from(text).forEach((character, index) => {
    const span = document.createElement('span');
    span.textContent = character;
    if (index === 0) span.classList.add('current');
    quote.appendChild(span);
  });
}

function prepareTest() {
  clearInterval(timerInterval);
  testRunning = false;
  const duration = $('#testDuration').value;
  totalDuration = Number(duration) || 30;
  timeLeft = totalDuration;
  $('#timerDisplay').innerHTML = `${timeLeft}<span>s</span>`;
  $('#liveWpm').textContent = '0';
  $('#liveAccuracy').innerHTML = '100<span>%</span>';
  $('#charCount').textContent = '0';
  $('#typingInput').value = '';
  $('#typingInput').disabled = true;
  $('#startTest').disabled = false;
  $('#startTest').textContent = 'Mulai tes →';
  $('#typingStatus').textContent = 'Tekan tombol Mulai untuk memulai timer.';
  setQuote(randomText($('#testDifficulty').value));
}

function startTest() {
  if (testRunning) return;
  if (timeLeft <= 0) prepareTest();
  testRunning = true;
  startedAt = Date.now();
  $('#typingInput').disabled = false;
  $('#typingInput').focus();
  $('#startTest').disabled = true;
  $('#startTest').textContent = 'Tes berjalan...';
  $('#typingStatus').textContent = 'Tes sedang berjalan. Tetap fokus!';
  timerInterval = setInterval(() => {
    timeLeft -= 1;
    $('#timerDisplay').innerHTML = `${Math.max(timeLeft, 0)}<span>s</span>`;
    updateLiveStats();
    if (timeLeft <= 0) finishTest();
  }, 1000);
}

function updateQuoteProgress(value) {
  const spans = $('#quoteDisplay').querySelectorAll('span');
  spans.forEach((span, index) => {
    span.classList.remove('correct', 'incorrect', 'current');
    if (index < value.length) {
      span.classList.add(value[index] === targetText[index] ? 'correct' : 'incorrect');
    }
  });
  if (value.length < spans.length) spans[value.length].classList.add('current');
}

function calculateStats(value, elapsedSeconds) {
  let correct = 0;
  const comparedLength = Math.min(value.length, targetText.length);
  for (let i = 0; i < comparedLength; i += 1) {
    if (value[i] === targetText[i]) correct += 1;
  }
  const errors = value.length - correct;
  const accuracy = value.length ? Math.round((correct / value.length) * 100) : 100;
  const minutes = Math.max(elapsedSeconds / 60, 1 / 60);
  const wpm = Math.round((correct / 5) / minutes);
  return { correct, errors, accuracy, wpm, typed: value.length };
}

function updateLiveStats() {
  const value = $('#typingInput').value;
  const elapsed = Math.max((Date.now() - startedAt) / 1000, 1);
  const stats = calculateStats(value, elapsed);
  $('#liveWpm').textContent = String(stats.wpm);
  $('#liveAccuracy').innerHTML = `${stats.accuracy}<span>%</span>`;
  $('#charCount').textContent = String(value.length);
  updateQuoteProgress(value);
}

function finishTest() {
  if (!testRunning) return;
  clearInterval(timerInterval);
  testRunning = false;
  const elapsed = Math.max((Date.now() - startedAt) / 1000, 1);
  const stats = calculateStats($('#typingInput').value, elapsed);
  const result = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    date: new Date().toISOString(),
    wpm: stats.wpm,
    accuracy: stats.accuracy,
    correct: stats.correct,
    errors: stats.errors,
    duration: totalDuration
  };
  lastResult = result;
  historyData.unshift(result);
  historyData = historyData.slice(0, 100);
  saveHistory();
  $('#typingInput').disabled = true;
  $('#startTest').disabled = false;
  $('#startTest').textContent = 'Tes selesai';
  $('#typingStatus').textContent = 'Waktu selesai. Hasil latihanmu sudah disimpan.';
  showResult(result);
  if (settings.sound) playFinishSound();
  navigate('result');
}

function stopTest(resetStatus = true) {
  clearInterval(timerInterval);
  testRunning = false;
  if (resetStatus && $('#typingInput')) {
    $('#typingInput').disabled = true;
    $('#startTest').disabled = false;
  }
}

function showResult(result) {
  $('#resultWpm').innerHTML = `${result.wpm} <small>WPM</small>`;
  $('#resultAccuracy').textContent = `${result.accuracy}%`;
  $('#resultCorrect').textContent = String(result.correct);
  $('#resultErrors').textContent = String(result.errors);
  $('#resultDuration').textContent = `${result.duration}s`;
}

function playFinishSound() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = 660;
    gain.gain.setValueAtTime(0.08, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.25);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.25);
    oscillator.onended = () => context.close();
  } catch (error) {
    // Audio is optional; the test still completes normally.
  }
}

function renderDashboard() {
  const best = historyData.reduce((maximum, item) => Math.max(maximum, Number(item.wpm) || 0), 0);
  const latest = historyData[0];
  $('#bestWpm').innerHTML = `${best} <small>WPM</small>`;
  $('#lastAccuracy').innerHTML = `${latest ? latest.accuracy : '—'} <small>${latest ? '%' : ''}</small>`;
  $('#totalTests').innerHTML = `${historyData.length} <small>kali</small>`;
  const recent = $('#homeRecent');
  recent.replaceChildren();
  if (!historyData.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state compact';
    empty.textContent = 'Belum ada latihan. Mulai latihan pertamamu!';
    recent.appendChild(empty);
    return;
  }
  historyData.slice(0, 3).forEach((item) => recent.appendChild(createSessionRow(item, false)));
}

function createSessionRow(item, historyMode) {
  const row = document.createElement('div');
  row.className = historyMode ? 'history-item' : 'recent-item';
  const name = document.createElement('div');
  const title = document.createElement('div');
  title.className = 'session-name';
  title.textContent = `Typing test · ${item.duration}s`;
  const date = document.createElement('div');
  date.className = 'session-date';
  date.textContent = formatDate(item.date);
  name.append(title, date);
  row.appendChild(name);
  [
    ['WPM', item.wpm],
    ['Akurasi', `${item.accuracy}%`],
    ['Benar', item.correct],
    ...(historyMode ? [['Salah', item.errors]] : [])
  ].forEach(([label, value]) => {
    const stat = document.createElement('div');
    stat.className = 'session-stat';
    stat.textContent = String(value);
    const small = document.createElement('small');
    small.textContent = label;
    stat.appendChild(small);
    row.appendChild(stat);
  });
  return row;
}

function renderHistory() {
  const list = $('#historyList');
  list.replaceChildren();
  $('#historyCount').textContent = `${historyData.length} sesi`;
  if (!historyData.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'Belum ada riwayat latihan. Selesaikan satu tes untuk melihat hasilnya di sini.';
    list.appendChild(empty);
    return;
  }
  historyData.forEach((item) => list.appendChild(createSessionRow(item, true)));
}

function applyTheme(theme) {
  document.body.classList.toggle('dark', theme === 'dark');
  localStorage.setItem(THEME_KEY, theme);
  $('#themeToggle').textContent = theme === 'dark' ? '☀' : '☾';
  $('#settingsTheme').textContent = theme === 'dark' ? 'Aktif: Gelap ☀' : 'Aktif: Terang ☾';
}

function toggleTheme() {
  applyTheme(document.body.classList.contains('dark') ? 'light' : 'dark');
}

function syncDurationControls(value) {
  ['#homeDuration', '#testDuration', '#defaultDuration'].forEach((selector) => {
    const element = $(selector);
    if (element) element.value = String(value);
  });
}

function startFromHome() {
  syncDurationControls($('#homeDuration').value);
  $('#testDifficulty').value = $('#homeDifficulty').value;
  prepareTest();
  navigate('typing');
}

function initialize() {
  const now = new Date();
  $('#todayLabel').textContent = now.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
  const savedTheme = localStorage.getItem(THEME_KEY) || 'light';
  applyTheme(savedTheme);
  syncDurationControls(settings.duration || '30');
  $('#soundToggle').checked = Boolean(settings.sound);
  $('#homeDifficulty').value = 'medium';
  prepareTest();
  renderDashboard();

  $$('[data-page]').forEach((button) => {
    button.addEventListener('click', () => navigate(button.dataset.page));
  });
  $('#homeStart').addEventListener('click', startFromHome);
  $('#startTest').addEventListener('click', startTest);
  $('#refreshText').addEventListener('click', () => {
    if (testRunning) {
      showToast('Selesaikan tes yang sedang berjalan terlebih dahulu.');
      return;
    }
    prepareTest();
    showToast('Teks latihan berhasil diganti.');
  });
  $('#typingInput').addEventListener('input', () => {
    if (!testRunning) return;
    updateLiveStats();
    if ($('#typingInput').value.length >= targetText.length) finishTest();
  });
  $('#testDuration').addEventListener('change', () => {
    if (!testRunning) prepareTest();
  });
  $('#testDifficulty').addEventListener('change', () => {
    if (!testRunning) prepareTest();
  });
  $('#retryTest').addEventListener('click', () => {
    prepareTest();
    navigate('typing');
  });
  $('#themeToggle').addEventListener('click', toggleTheme);
  $('#settingsTheme').addEventListener('click', toggleTheme);
  $('#defaultDuration').addEventListener('change', (event) => {
    settings.duration = event.target.value;
    saveSettings();
    syncDurationControls(settings.duration);
    prepareTest();
    showToast('Durasi default diperbarui.');
  });
  $('#soundToggle').addEventListener('change', (event) => {
    settings.sound = event.target.checked;
    saveSettings();
    showToast(settings.sound ? 'Efek suara diaktifkan.' : 'Efek suara dinonaktifkan.');
  });
  $('#clearHistory').addEventListener('click', () => {
    if (!historyData.length) {
      showToast('Riwayat masih kosong.');
      return;
    }
    if (window.confirm('Yakin ingin menghapus semua riwayat latihan?')) {
      historyData = [];
      saveHistory();
      renderHistory();
      renderDashboard();
      showToast('Riwayat latihan berhasil dihapus.');
    }
  });
  $('#mobileMenu').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') $('#sidebar').classList.remove('open');
    if (currentPage === 'typing' && event.key === 'Enter' && event.altKey && !testRunning) startTest();
  });
}

document.addEventListener('DOMContentLoaded', initialize);
