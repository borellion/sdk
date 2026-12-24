import { Box3, Frustum, Matrix4, Vector3 } from 'three';
import { sendOnClickMetric } from './networking.js';

/**
 * For each of the following browser checking functions, we have a match with a
 * confidence of "Full" if both the feature detection check and user agent check
 * come back true. If only one of them comes back true, we have a match with a confidence
 * of "Partial". If neither are true, match is false and our confidence is "None".
 */

/**
 * Performs feature detection and a UA check to determine if user is using Oculus Browser.
 * @returns an object indicating whether there is a match and the associated confidence level.
 */
const checkOculusBrowser = () => {
  // As of 5/26/22, only Oculus Browser has implemented the WebXR Hand Input Module and WebXR Layers API.
  const featureDetect = (window.XRHand != null && window.XRMediaBinding != null);
  const uaCheck = navigator.userAgent.includes('OculusBrowser');
  const confidence = featureDetect && uaCheck ? 'Full' :
                     featureDetect || uaCheck ? 'Partial' :
                     'None';
  return { match: confidence !== 'None', confidence: confidence }
}

/**
 * Performs feature detection and a UA check to determine if user is using Wolvic.
 * @returns an object indicating whether there is a match and the associated confidence level.
 */
const checkWolvicBrowser = () => {
  // While Wolvic is still shipping with a GeckoView backend, this feature detect should hold true.
  // Once versions with different backends start showing up in the wild, this will need revisiting.
  const featureDetect = (window.mozInnerScreenX != null && window.speechSynthesis == null);
  const uaCheck = navigator.userAgent.includes('Mobile VR') && !navigator.userAgent.includes('OculusBrowser');
  const confidence = featureDetect && uaCheck ? 'Full' :
                     featureDetect || uaCheck ? 'Partial' :
                     'None';
  return { match: confidence !== 'None', confidence: confidence }
}

/**
 * Performs feature detection and a UA check to determine if user is using Pico's browser.
 * @returns an object indicating whether there is a match and the associated confidence level.
 */
 const checkPicoBrowser = async () => {
  // Pico's internal browser is a Chromium fork and seems to expose some WebXR AR modules,
  // so perform an isSessionSupported() check for immersive-vr and immersive-ar.
  const featureDetect = navigator.xr && 
    (await navigator.xr.isSessionSupported('immersive-vr') && await navigator.xr.isSessionSupported('immersive-ar'));
  const uaCheck = navigator.userAgent.includes('Pico Neo 3 Link');
  const confidence = featureDetect && uaCheck ? 'Full' :
                     featureDetect || uaCheck ? 'Partial' :
                     'None';
  return { match: confidence !== 'None', confidence: confidence }
}

/**
 * Performs feature detection and a UA check to determine if user is using a browser on their desktop.
 * @returns an object indicating whether there is a match and the associated confidence level.
 */
 const checkDesktopBrowser = () => {
  // We are doing a coarse check here for lack of touch-capability and no Android/Mobile string in the UA.
  const featureDetect = (navigator.maxTouchPoints === 0 || navigator.msMaxTouchPoints === 0);
  const uaCheck = !navigator.userAgent.includes('Android') && !navigator.userAgent.includes('Mobile');
  const confidence = featureDetect && uaCheck ? 'Full' :
                     featureDetect || uaCheck ? 'Partial' :
                     'None';
  return { match: confidence !== 'None', confidence: confidence }
}

const checkUserPlatform = async () => {
  let currentMatch = {
    platform: '',
    confidence: ''
  };

  if (checkOculusBrowser().match) {
    currentMatch = { platform: 'Oculus', confidence: checkOculusBrowser().confidence };
  } else if (checkWolvicBrowser().match) {
    currentMatch = { platform: 'Wolvic', confidence: checkWolvicBrowser().confidence };
  } else if (await checkPicoBrowser().match) {
    currentMatch = { platform: 'Pico', confidence: await checkPicoBrowser().confidence };
  } else if (checkDesktopBrowser().match) {
    currentMatch = { platform: 'Desktop', confidence: checkDesktopBrowser().confidence };
  } else {
    // Cannot determine platform, return a default object
    currentMatch = { platform: 'Unknown', confidence: 'None' };
  }

  return currentMatch;
}

const CONTINUE_PROMPT_ID = 'borellion-continue-prompt';

/**
 * Offers the ad as a link on the page, for when the browser blocked its tab.
 * A tap on a link is always allowed to open one.
 */
const showContinuePrompt = url => {
  document.getElementById(CONTINUE_PROMPT_ID)?.remove();

  const prompt = document.createElement('div');
  prompt.id = CONTINUE_PROMPT_ID;
  Object.assign(prompt.style, {
    position: 'fixed',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    zIndex: '2147483647',
    display: 'flex',
    gap: '16px',
    padding: '24px',
    borderRadius: '16px',
    backgroundColor: '#222222',
    font: '20px sans-serif'
  });

  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.textContent = 'Continue to ad';

  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Close';

  for (const el of [link, close]) {
    Object.assign(el.style, {
      padding: '16px 24px',
      border: '0',
      borderRadius: '8px',
      font: 'inherit',
      textDecoration: 'none',
      whiteSpace: 'nowrap',
      cursor: 'pointer',
      color: '#FFFFFF',
      backgroundColor: el === link ? '#B45309' : '#555555'
    });
    el.addEventListener('click', () => prompt.remove());
  }

  // Games often listen for input on the whole page
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click']) {
    prompt.addEventListener(type, e => e.stopPropagation());
  }

  prompt.append(link, close);
  document.body.append(prompt);
}

const openTab = url => {
  if (!window.open(url, '_blank')) showContinuePrompt(url);
}

const openURL = url => {
  if (!url) return;

  // Are we on a device that will deeplink?
  // This may need to be expanded in the future.
  if (checkOculusBrowser().match) {
    if (url.includes('https://www.meta.com/experiences/')) {
        setTimeout(() => {
          openTab(url);
        }, 1000);
        return;
    }
  } else if (checkWolvicBrowser().match) {
    // Wolvic's pop-up blocking is more aggressive than other
    // Chromium-based XR browsers, probably due to its Firefox
    // lineage. In order to prevent clicks being caught by it,
    // construct our own modal window and directly link the
    // yes button to the window.open call.
    const modal = document.createElement('div');
    const content = document.createElement('div');
    const message = document.createElement('p');
    const yes = document.createElement('button');
    const no = document.createElement('button');

    modal.style.backgroundColor = 'rgb(0, 0, 0, 0.75)'
    modal.style.color = 'white';
    modal.style.textAlign = 'center';
    modal.style.position = 'fixed';
    modal.style.top = '50%';
    modal.style.left = '50%';
    modal.style.padding = '5%';
    modal.style.borderRadius = '5%';
    modal.style.transform = 'translate(-50%, -50%)';

    message.innerHTML = `<b>This billboard leads to ${url}. Continue?</b>`;

    yes.innerText = 'Move cursor back into window.';
    yes.style.width = '100vw';
    yes.style.height = '100vh';
    yes.onmouseenter = () => {
      yes.style.width = 'auto';
      yes.style.height = 'auto';
      yes.innerText = 'Yes';
    }
    yes.onclick = () => {
      window.open(url, '_blank');
      modal.remove();
    }

    no.innerText = 'No';
    no.onclick = () => {
      modal.remove();
    }

    modal.append(content);
    content.append(message);
    content.append(yes);
    content.append(no);
    document.body.append(modal);
    return;
  }
  openTab(url);
}

// How long to wait for the trigger to be released before checking whether the
// browser would allow a tab anyway, and before giving up on the release. While a
// trigger is still held down, it never gives up.
const RELEASE_CHECK_MS = 400;
const RELEASE_LIMIT_MS = 1500;

let xrClickPending = false;

/**
 * Leaves XR and opens a URL, once the browser will allow it to open a tab.
 *
 * Browsers only open a tab within a few seconds of an action by the user, and
 * in XR that action is the `select` event: a trigger being released, not
 * pressed. Ending the session on the press means the release never counts, and
 * the tab is blocked. So this waits for the release first.
 *
 * Called from a `select` handler, it continues on the `selectend` that follows
 * straight after.
 * @param {string} url
 * @param {XRSession | null | undefined} session The current session, if any
 * @param {() => Promise<unknown> | void} exitXR Ends the session
 * @returns {boolean} false if there is no URL or a click is already under way,
 *   in which case it shouldn't be counted
 */
const openURLFromXR = (url, session, exitXR = () => session.end()) => {
  if (!url || xrClickPending) return false;
  if (!session) {
    openURL(url);
    return true;
  }

  xrClickPending = true;
  const events = ['select', 'selectend', 'end'];
  let check, limit;

  const leave = async () => {
    events.forEach(type => session.removeEventListener(type, leave));
    clearTimeout(check);
    clearTimeout(limit);
    try {
      await exitXR();
    } catch (e) {
      // The session had already ended
    }
    xrClickPending = false;
    openURL(url);
  };

  events.forEach(type => session.addEventListener(type, leave));
  // For clicks that aren't a trigger press, or whose release came first
  check = setTimeout(() => {
    if (navigator.userActivation?.isActive !== false) leave();
  }, RELEASE_CHECK_MS);
  const giveUp = () => {
    const held = Array.from(session.inputSources ?? []).some(source => source.gamepad?.buttons[0]?.pressed);
    if (held) limit = setTimeout(giveUp, 100);
    else leave();
  };
  limit = setTimeout(giveUp, RELEASE_LIMIT_MS);
  return true;
}

const urlContainsUTMParams = (url) => {
  return url.indexOf('utm_source=') !== -1 || url.indexOf('utm_campaign=') !== -1 || url.indexOf('utm_channel=') !== -1;
}

const appendUTMParams = (url, adUnitId) => {
  let new_url = new URL(url)
  new_url.searchParams.set('utm_source', 'Borellion');
  new_url.searchParams.set('utm_campaign', 'Borellion');
  new_url.searchParams.set('utm_channel', `AdUnitId_${adUnitId}`);
  return new_url.href;
}

/**
 * Calculates whether an object is visible by checking for intersections between
 * the object's bounding box and the camera's frustum.
 * @param {min: number[]} bbMin
 * @param {max: number[]} bbMax
 * @param {number[]} cameraProjMatrix
 * @param {number[]} cameraWorldMatrix
 * @returns
 */
const visibilityCheck = (bbMin, bbMax, cameraProjMatrix, cameraWorldMatrix) => {
  const boundingBox = new Box3(new Vector3().fromArray(bbMin), new Vector3().fromArray(bbMax));
  const frustum = new Frustum().setFromProjectionMatrix(new Matrix4().fromArray(cameraProjMatrix));
  frustum.planes.forEach(plane => plane.applyMatrix4(new Matrix4().fromArray(cameraWorldMatrix)));
  return frustum.intersectsBox(boundingBox);
}

/**
 * Marks an ad's texture as sRGB, like the image it was loaded from. Without it,
 * three.js r152 and later show the ad too light. Earlier versions ignore it.
 * @param {import('three').Texture} texture
 * @returns the same texture
 */
const markAsSRGB = texture => {
  texture.colorSpace = 'srgb';
  return texture;
}

const constructAdModal = (adUnitId, campaignId, format, image, url, useBackground, delay = 0) => {
  const popover = document.createElement('div');
  popover.setAttribute('popover', 'manual');
  popover.id = 'ad-popover-' + Date.now();

  let background;
  if (useBackground) {
    background = document.createElement('div');
    background.style.position = 'fixed';
    background.style.top = '0';
    background.style.left = '0';
    background.style.width = '100%';
    background.style.height = '100%';
    background.style.backgroundColor = 'rgba(0, 0, 0, 0.75)';
    background.style.zIndex = '2147483646';
  }

  // basic styles (keeps it on top and clickable)
  Object.assign(popover.style, {
    borderRadius: '16px',
    backgroundColor: '#444343',
    border: '2px solid #F4801E',
    display: 'flex',
    flexDirection: 'column',
    padding: '1em',
    margin: 'auto',
    position: 'relative',
    boxSizing: 'border-box',
    zIndex: '2147483647', // ensure it's above other layers
    pointerEvents: 'auto'
  });

  const title = document.createElement('h1');
  title.innerText = 'Ad';
  title.style.textAlign = 'center';
  title.style.font = 'normal 32px sans-serif';
  title.style.color = '#F4801E';
  title.style.marginTop = '0';

  // Image setup
  const img = document.createElement('img');
  img.src = image;
  let width, height;
  switch (format) {
    case 'medium-rectangle':
      width = 300; height = 250; break;
    case 'billboard':
      width = 970; height = 250; break;
    case 'mobile-phone-interstitial':
      width = 320; height = 480; break;
    default:
      width = 300; height = 250; break;
  }
  img.width = width;
  img.height = height;
  img.style.display = 'block';

  // CTA link
  const cta = document.createElement('a');
  cta.href = url;
  cta.target = '_blank';
  cta.style.cursor = 'pointer';
  cta.addEventListener('click', () => {
    try { sendOnClickMetric(adUnitId, campaignId); } catch (e) { /* ignore metric errors */ }
  });
  cta.appendChild(img);

  // Close button container
  const closeContainer = document.createElement('div');
  Object.assign(closeContainer.style, {
    display: 'flex',
    justifyContent: 'flex-end',
    marginBottom: '0.5em',
    pointerEvents: 'auto',
    zIndex: '2'
  });

  // Close button
  const close = document.createElement('button');
  close.textContent = '✕';
  close.type = 'button';
  close.setAttribute('aria-label', 'Close');
  close.style.display = 'none';
  setTimeout(() => {
    close.style.display = 'block';
    title.style.marginTop = '-1.4em';
  }, delay);
  Object.assign(close.style, {
    fontFamily: 'system-ui, -apple-system, "Segoe UI", Arial, sans-serif',
    cursor: 'pointer',
    backgroundColor: '#575656',
    borderRadius: '16px',
    fontSize: '1.2em',
    color: '#F4801E',
    padding: '0.5em',
    border: '2px solid #575656',
    outline: 'none'
  });

  // Helper that attempts to use the Popover API and falls back to removing the element
  const removePopover = () => {
    try {
      if (typeof popover.hidePopover === 'function') {
        popover.hidePopover();
      }
    } catch (err) {
      // ignore errors from hidePopover
    }

    // Ensure element is removed from DOM so it definitely disappears
    if (popover.parentElement) popover.parentElement.removeChild(popover);

    // Clean up background if present
    if (background) {
      document.body.removeChild(background);
    }
  };

  // Close click handler: stop propagation and remove
  close.addEventListener('click', (e) => {
    e.stopPropagation();
    removePopover();
  });

  // Assemble the popover BEFORE showing
  if (background) {
    document.body.appendChild(background);
  }
  closeContainer.appendChild(close);
  popover.appendChild(closeContainer);
  popover.appendChild(title);
  popover.appendChild(cta);
  document.body.appendChild(popover);

  // Show using Popover API when available, otherwise position it like a modal
  if (typeof popover.showPopover === 'function') {
    setTimeout(() => {
      try { popover.showPopover(); } catch (err) {
        // if showPopover fails, fall back to fixed positioning below
        popover.style.position = 'fixed';
        popover.style.left = '50%';
        popover.style.top = '50%';
        popover.style.transform = 'translate(-50%,-50%)';
      }
    }, 0);
  } else {
    // fallback: position as a centered fixed modal
    setTimeout(() => {
      popover.style.position = 'fixed';
      popover.style.left = '50%';
      popover.style.top = '50%';
      popover.style.transform = 'translate(-50%,-50%)';
    }, 0);
  }

  return popover;
};

export {
  checkOculusBrowser,
  checkWolvicBrowser,
  checkPicoBrowser,
  checkDesktopBrowser,
  checkUserPlatform,
  openURL,
  openURLFromXR,
  urlContainsUTMParams,
  appendUTMParams,
  visibilityCheck,
  markAsSRGB,
  constructAdModal,
};