(() => {
  "use strict";

  const root = document.querySelector("[data-profile-card]");
  if (!root) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const size = { width: root.offsetWidth, height: root.offsetHeight };
  const x = { p: 0, v: 0, target: 0 };
  const y = { p: 0, v: 0, target: 0 };
  const light = { p: 0, target: 0 };
  let raf = 0;
  let last = 0;
  let slowUntil = 0;
  let touchId = null;

  const write = () => {
    const angle = reduced ? 0 : 12;
    const depth = reduced ? 0 : 8;
    const tilt = Math.min(1, Math.hypot(x.p, y.p));
    const style = root.style;
    style.setProperty("--pc-light-x", `${((x.p + 1) * 0.5 * size.width).toFixed(1)}px`);
    style.setProperty("--pc-light-y", `${((y.p + 1) * 0.5 * size.height).toFixed(1)}px`);
    style.setProperty("--pc-pointer-x", `${((x.p + 1) * 50).toFixed(2)}%`);
    style.setProperty("--pc-pointer-y", `${((y.p + 1) * 50).toFixed(2)}%`);
    style.setProperty("--pc-band-x", `${(50 + x.p * 15).toFixed(2)}%`);
    style.setProperty("--pc-band-y", `${(50 + y.p * 15).toFixed(2)}%`);
    style.setProperty("--pc-rotate-x", `${(y.p * angle).toFixed(3)}deg`);
    style.setProperty("--pc-rotate-y", `${(-x.p * angle).toFixed(3)}deg`);
    style.setProperty("--pc-shift-x", `${(x.p * depth).toFixed(2)}px`);
    style.setProperty("--pc-shift-y", `${(y.p * depth).toFixed(2)}px`);
    style.setProperty("--pc-reach", tilt.toFixed(4));
    style.setProperty("--pc-tilt", (tilt * light.p).toFixed(4));
    style.setProperty("--pc-active", light.p.toFixed(4));
  };

  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    const slow = now < slowUntil;
    const stiffness = slow ? 24 : 120;
    const damping = slow ? 9 : 16;
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      for (const axis of [x, y]) {
        axis.v += (stiffness * (axis.target - axis.p) - damping * axis.v) * h;
        axis.p += axis.v * h;
      }
    }
    const tau = light.target > light.p ? 0.18 : slow ? 0.9 : 0.45;
    light.p += (light.target - light.p) * (1 - Math.exp(-dt / tau));
    write();

    const moving = Math.abs(x.target - x.p) > 0.0005 || Math.abs(y.target - y.p) > 0.0005 ||
      Math.abs(x.v) > 0.0005 || Math.abs(y.v) > 0.0005 || Math.abs(light.target - light.p) > 0.002;
    if (moving) {
      raf = requestAnimationFrame(frame);
    } else {
      x.p = x.target;
      y.p = y.target;
      light.p = light.target;
      write();
      raf = 0;
    }
  };

  const wake = () => {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  const aim = (nx, ny, on = true) => {
    x.target = Math.min(1, Math.max(-1, nx));
    y.target = Math.min(1, Math.max(-1, ny));
    light.target = on ? 1 : 0;
    slowUntil = 0;
    wake();
  };

  const aimAt = (event) => {
    const rect = root.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    aim(((event.clientX - rect.left) / rect.width) * 2 - 1, ((event.clientY - rect.top) / rect.height) * 2 - 1);
  };

  const release = () => aim(0, 0, false);
  const onEnter = (event) => { if (event.pointerType === "mouse") aimAt(event); };
  const onMove = (event) => { if (event.pointerType === "mouse" || event.pointerId === touchId) aimAt(event); };
  const onLeave = (event) => { if (event.pointerType === "mouse") release(); };
  const onDown = (event) => {
    if (event.pointerType === "mouse") return;
    touchId = event.pointerId;
    aimAt(event);
  };
  const onUp = (event) => {
    if (event.pointerId !== touchId) return;
    touchId = null;
    release();
  };

  root.addEventListener("pointerenter", onEnter);
  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerleave", onLeave);
  root.addEventListener("pointerdown", onDown);
  root.addEventListener("pointerup", onUp);
  root.addEventListener("pointercancel", onUp);

  const observer = new ResizeObserver(() => {
    size.width = root.offsetWidth;
    size.height = root.offsetHeight;
    write();
  });
  observer.observe(root);

  if (!reduced) {
    x.p = 0.62;
    y.p = -0.55;
    light.p = 1;
    slowUntil = performance.now() + 1400;
    write();
    wake();
  } else {
    write();
  }
})();
