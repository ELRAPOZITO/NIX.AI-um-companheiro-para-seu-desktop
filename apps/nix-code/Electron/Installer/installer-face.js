const setInstallerFaceTheme = (() => {
  const canvas = document.querySelector('.face');
  const context = canvas.getContext('2d');
  const brand = document.getElementById('portrait-name');
  const player = createAmberExpressionPlayer();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let width = 0;
  let height = 0;
  let initialMix = 0;
  let aiMix = 0;
  let targetMix = 0;
  let transitionStart = performance.now();
  let lastFrame = transitionStart;

  function requestFrame() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    frame = 0;
    const dt = (now - lastFrame) / 1000;
    lastFrame = now;
    if (width < 1 || height < 1) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const pixelsWide = Math.round(width * ratio);
    const pixelsHigh = Math.round(height * ratio);
    if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
    if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
    const fraction = reduced.matches ? 1 : Math.min(1, Math.max(0, (now - transitionStart) / 360));
    const eased = fraction * fraction * (3 - 2 * fraction);
    aiMix = initialMix + (targetMix - initialMix) * eased;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    drawFaceArt(context, { width, height }, player.advance(dt, reduced.matches), {
      eyeScale: .82,
      glowIntensity: .70,
      aiMix,
    });
    if (!reduced.matches) requestFrame();
  }

  new ResizeObserver(([entry]) => {
    ({ width, height } = entry.contentRect);
    requestFrame();
  }).observe(canvas);
  reduced.addEventListener('change', requestFrame);

  return theme => {
    initialMix = aiMix;
    targetMix = theme === 'ai' ? 1 : 0;
    transitionStart = performance.now();
    brand.textContent = theme === 'ai' ? 'AI' : 'Amber';
    canvas.setAttribute('aria-label', theme === 'ai'
      ? 'Rosto V2 do NIX AI em lavanda, sem delineado'
      : 'Rosto V2 do NIX Amber com delineado');
    requestFrame();
  };
})();
