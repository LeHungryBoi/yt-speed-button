(function () {
  'use strict';

  const MIN_RATE = 1.00;
  const MAX_RATE = 3.00;
  const STEP = 0.05;
  const CONTAINER_ID = 'custom-speed-container';
  const LABEL_ID = 'custom-speed-label';
  const SETTINGS_SELECTOR = '.ytp-settings-button';
  const VIDEO_SELECTOR = 'video.html5-main-video, video';

  let desiredRate = null;
  let boundVideo = null;
  let updateQueued = false;

  const clamp = (rate) => Math.min(MAX_RATE, Math.max(MIN_RATE, rate));
  const format = (rate) => `${rate.toFixed(2)}x`;
  const getVideo = () => document.querySelector(VIDEO_SELECTOR);
  const getSettingsButton = () => document.querySelector(SETTINGS_SELECTOR);
  const isAdShowing = () => !!document.querySelector('.html5-video-player.ad-showing, .ytp-ad-player-overlay');

  function syncUI(rate) {
    const container = document.getElementById(CONTAINER_ID);
    if (!container) return;
    const slider = container.querySelector('input[type="range"]');
    const label = document.getElementById(LABEL_ID);
    if (slider) slider.value = String(rate);
    if (label) label.textContent = format(rate);
  }

  function setVideoRate(video, rate) {
    if (video && Math.abs(video.playbackRate - rate) > 0.001) {
      video.playbackRate = rate;
    }
  }

  function applyRate(rate) {
    desiredRate = clamp(rate);
    syncUI(desiredRate);
    setVideoRate(getVideo(), desiredRate);
  }

  // Re-attach to the active video when YouTube swaps it (SPA navigation, ads, etc.)
  function bindActiveVideo() {
    const video = getVideo();
    if (!video || video === boundVideo) return;
    boundVideo = video;

    if (desiredRate === null) {
      desiredRate = clamp(video.playbackRate || 1);
      syncUI(desiredRate);
    }

    setVideoRate(video, desiredRate);
  }

  // ratechange does not bubble, so listen in the capture phase.
  function onRateChange(event) {
    // A ratechange from a video we have not bound yet means YouTube replaced it.
    if (event.target !== boundVideo) {
      bindActiveVideo();
      return;
    }
    const video = boundVideo;

    if (desiredRate === null) {
      desiredRate = clamp(video.playbackRate || 1);
      syncUI(desiredRate);
      setVideoRate(video, desiredRate);
      return;
    }

    if (Math.abs(video.playbackRate - desiredRate) < 0.001) return;

    // YouTube temporarily forces 1x during ads; keep the user's chosen speed.
    if (isAdShowing() && Math.abs(video.playbackRate - 1) < 0.001 && desiredRate !== 1) {
      video.playbackRate = desiredRate;
      return;
    }

    // Speed changed outside the slider (YouTube's settings menu, keyboard shortcuts, etc.)
    desiredRate = clamp(video.playbackRate);
    syncUI(desiredRate);
    setVideoRate(video, desiredRate);
  }

  function injectSpeedSlider() {
    bindActiveVideo();

    const settingsBtn = getSettingsButton();
    if (!settingsBtn) return;

    // Remove stale containers left behind when YouTube re-renders its control bar.
    document.querySelectorAll(`#${CONTAINER_ID}`).forEach((el) => {
      if (el.parentElement !== settingsBtn.parentElement || el.nextElementSibling !== settingsBtn) {
        el.remove();
      }
    });

    const existing = settingsBtn.previousElementSibling;
    if (existing && existing.id === CONTAINER_ID) {
      syncUI(desiredRate === null ? 1 : desiredRate);
      return;
    }

    const initialRate = desiredRate === null ? 1 : desiredRate;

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
    document.addEventListener('ratechange', onRateChange, true);
    new MutationObserver(scheduleUpdate).observe(document.body, { childList: true, subtree: true });
    scheduleUpdate();
  }

  start();
})();
