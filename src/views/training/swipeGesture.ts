export interface CardSwipeOptions {
  isLocked: () => boolean;
  onSwipeAnswer: (remembered: boolean) => void;
  onSuppressNextClick: () => void;
}

export function attachCardSwipeGesture(surface: HTMLElement, options: CardSwipeOptions): void {
  let startX = 0;
  let startY = 0;
  let currentDx = 0;
  let swipeLocked: 'none' | 'horizontal' | 'vertical' = 'none';

  const resetSwipeVisual = (snapBack: boolean) => {
    surface.classList.remove('is-swiping', 'is-swiping-good', 'is-swiping-bad');
    if (snapBack) {
      surface.classList.add('is-snapback');
    }
    surface.style.transform = '';
  };

  surface.addEventListener(
    'touchstart',
    (event) => {
      if (options.isLocked() || event.touches.length !== 1) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('button')) return;
      const touch = event.touches[0];
      if (!touch) return;
      startX = touch.clientX;
      startY = touch.clientY;
      currentDx = 0;
      swipeLocked = 'none';
      surface.classList.remove('is-snapback');
    },
    { passive: true },
  );

  surface.addEventListener(
    'touchmove',
    (event) => {
      if (options.isLocked() || swipeLocked === 'vertical' || event.touches.length !== 1) return;
      const touch = event.touches[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (swipeLocked === 'none') {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          swipeLocked = 'vertical';
          return;
        }
        swipeLocked = 'horizontal';
        surface.classList.add('is-swiping');
      }

      currentDx = dx;
      const damped = Math.max(-240, Math.min(240, dx));
      const rotation = (damped * 0.032).toFixed(2);
      surface.style.transform = `translateX(${damped}px) rotate(${rotation}deg)`;
      surface.classList.toggle('is-swiping-good', damped > 24);
      surface.classList.toggle('is-swiping-bad', damped < -24);
    },
    { passive: true },
  );

  surface.addEventListener(
    'touchend',
    () => {
      if (swipeLocked !== 'horizontal' || options.isLocked()) {
        swipeLocked = 'none';
        return;
      }
      const dx = currentDx;
      swipeLocked = 'none';
      currentDx = 0;
      options.onSuppressNextClick();

      if (Math.abs(dx) >= 76) {
        options.onSwipeAnswer(dx > 0);
      } else {
        resetSwipeVisual(true);
      }
    },
    { passive: true },
  );

  surface.addEventListener(
    'touchcancel',
    () => {
      swipeLocked = 'none';
      currentDx = 0;
      resetSwipeVisual(true);
    },
    { passive: true },
  );
}
