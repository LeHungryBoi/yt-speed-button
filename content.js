(function () {
  'use strict';

  const MIN_RATE = 1.00;
  const MAX_RATE = 3.00;
  const STEP = 0.05;
  const CONTAINER_ID = 'custom-speed-container';
  const LABEL_ID = 'custom-speed-label';
  const SETTINGS_SELECTOR = '.ytp-settings-button';
  const SYNC_INTERVAL_MS = 400;
  const MEDIA_EVENTS = [
    'ratechange',
    'loadstart',
    'loadedmetadata',
    'loadeddata',
    'canplay',
    'playing',
    'emptied',
    'seeked',
    'durationchange',
  ];
  const NAV_EVENTS = ['yt-navigate-start', 'yt-navigate-finish', 'yt-page-data-updated', 'popstate'];

  let updateQueued = false;

  const clamp = (rate) => Math.min(MAX_RATE, Math.max(MIN_RATE, rate));
  const format = (rate) => `${rate.toFixed(2)}x`;

  function getVideo() {
    return (
      document.querySelector('.html5-video-player video.html5-main-video') ||
      document.querySelector('video.html5-main-video') ||
      document.querySelector('video')
    );
  }

  function getVideoRate() {
    const video = getVideo();
    const rate = video && Number.isFinite(video.playbackRate) ? video.playbackRate : 1;
    return clamp(rate);
  }

  const getSettingsButton = () => document.querySelector(SETTINGS_SELECTOR);

  function syncUI(rate) {
    const container = document.getElementById(CONTAINER_ID);
    if (!container) return;
    const slider = container.querySelector('input[type="range"]');
    const label = document.getElementById(LABEL_ID);
    if (slider) slider.value = String(rate);
    if (label) label.textContent = format(rate);
  }

  // The slider mirrors the active video's actual rate. YouTube resets the video to 1x
  // when it loads another video, sometimes without a ratechange event, so we also sync
  // on media/navigation events and on a short timer.
  function syncFromVideo() {
    syncUI(getVideoRate());
  }

  function applyRate(rate) {
    const next = clamp(rate);
    syncUI(next);
    const video = getVideo();
    if (video && Math.abs(video.playbackRate - next) > 0.001) {
      video.playbackRate = next;
    }
  }

  function injectSpeedSlider() {
    syncFromVideo();

    const settingsBtn = getSettingsButton();
    if (!settingsBtn) return;

    // Remove stale containers left behind when YouTube re-renders its control bar.
    document.querySelectorAll(`#${CONTAINER_ID}`).forEach((el) => {
      if (el.parentElement !== settingsBtn.parentElement || el.nextElementSibling !== settingsBtn) {
        el.remove();
      }
    });

    const existing = settingsBtn.previousElementSibling;
    if (existing && existing.id === CONTAINER_ID) return;

    const initialRate = getVideoRate();

    const container = document.createElement('div');
    container.id = CONTAINER_ID;
    container.setAttribute('data-priority', '5');
    container.style.cssText = `
      display: inline-flex;
      align-items: center;
      gap: 8px;
      height: 100%;
      flex-shrink: 0;
      vertical-align: top;
      margin-right: 8px;
    `;

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = String(MIN_RATE);
    slider.max = String(MAX_RATE);
    slider.step = String(STEP);
    slider.value = String(initialRate);
    slider.setAttribute('aria-label', 'Playback speed');
    slider.style.cssText = `
      width: 75px;
      height: 4px;
      accent-color: #f00;
      cursor: pointer;
      vertical-align: middle;
    `;
    slider.addEventListener('input', (e) => applyRate(parseFloat(e.target.value)));
    slider.addEventListener('change', (e) => applyRate(parseFloat(e.target.value)));

    const label = document.createElement('span');
    label.id = LABEL_ID;
    label.textContent = format(initialRate);
    label.style.cssText = `
      color: #fff;
      font-size: 12px;
      font-weight: bold;
      min-width: 38px;
      text-align: right;
      font-family: "YouTube Sans", "Roboto", sans-serif;
    `;

    container.appendChild(slider);
    container.appendChild(label);
    settingsBtn.before(container);
  }

  function scheduleUpdate() {
    if (updateQueued) return;
    updateQueued = true;
    requestAnimationFrame(() => {
      updateQueued = false;
      injectSpeedSlider();
    });
  }

  function start() {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', start, { once: true });
      return;
    }

    // Media events do not bubble, so listen in the capture phase.
    MEDIA_EVENTS.forEach((type) => document.addEventListener(type, syncFromVideo, true));
    NAV_EVENTS.forEach((type) => window.addEventListener(type, scheduleUpdate, true));

    // Covers YouTube's player being modified without a media/navigation event.
    setInterval(syncFromVideo, SYNC_INTERVAL_MS);

    new MutationObserver(scheduleUpdate).observe(document.body, { childList: true, subtree: true });
    scheduleUpdate();
  }

  start();
})();
