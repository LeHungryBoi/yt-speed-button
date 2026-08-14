function injectSpeedSlider() {
  // 1. Find YouTube settings gear button
  const settingsBtn = document.querySelector('.ytp-settings-button');
  if (!settingsBtn) return;

  // 2. Prevent duplicate injection
  if (document.getElementById('custom-speed-container')) return;

  // 3. Create a wrapper container for slider + text label
  const container = document.createElement('div');
  container.id = 'custom-speed-container';
  container.style.cssText = `
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 100%;
    vertical-align: top;
    margin-right: 8px;
  `;

  // 4. Create the range slider (0.25x to 3.00x range, step 0.05)
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '1.00';
  slider.max = '3.00';
  slider.step = '0.05';
  slider.value = '1.00';
  slider.style.cssText = `
    width: 75px;
    height: 4px;
    accent-color: #f00; /* Uses YouTube's red color theme */
    cursor: pointer;
    vertical-align: middle;
  `;

  // 5. Create label to show numeric speed
  const label = document.createElement('span');
  label.id = 'custom-speed-label';
  label.innerText = '1.00x';
  label.style.cssText = `
    color: #fff;
    font-size: 12px;
    font-weight: bold;
    min-width: 38px;
    text-align: right;
    font-family: "YouTube Sans", "Roboto", sans-serif;
  `;

  // 6. Handle real-time input events while dragging
  slider.oninput = (e) => {
    const speed = parseFloat(e.target.value);
    const video = document.querySelector('video');

    if (video) {
      video.playbackRate = speed;
    }
    label.innerText = `${speed.toFixed(2)}x`;
  };

  // 7. Sync slider position with current video playback rate if video exists
  const video = document.querySelector('video');
  if (video) {
    const initialRate = video.playbackRate || 1.0;
    slider.value = initialRate.toString();
    label.innerText = `${initialRate.toFixed(2)}x`;
  }

  // 8. Assemble container and insert before gear button
  container.appendChild(slider);
  container.appendChild(label);
  settingsBtn.before(container);
}

// 9. Observe DOM changes for SPA navigation
const observer = new MutationObserver(() => {
  injectSpeedSlider();
});

observer.observe(document.body, { childList: true, subtree: true });