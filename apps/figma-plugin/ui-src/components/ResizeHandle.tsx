import { useCallback, useRef } from 'react';

const MIN_WIDTH = 280;
const MIN_HEIGHT = 300;
const MAX_WIDTH = 800;
const MAX_HEIGHT = 1200;

export function ResizeHandle() {
  const draggingRef = useRef(false);
  const startRef = useRef({ x: 0, y: 0, w: 0, h: 0 });

  const postResize = useCallback((width: number, height: number) => {
    parent.postMessage(
      { pluginMessage: { type: 'resize', width, height } },
      '*',
    );
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      draggingRef.current = true;

      const root = document.getElementById('root');
      startRef.current = {
        x: e.clientX,
        y: e.clientY,
        w: root?.offsetWidth ?? window.innerWidth,
        h: root?.offsetHeight ?? window.innerHeight,
      };

      const onPointerMove = (ev: PointerEvent) => {
        if (!draggingRef.current) return;
        const dx = ev.clientX - startRef.current.x;
        const dy = ev.clientY - startRef.current.y;

        // Right-bottom handle: drag right = wider, drag down = taller
        const newW = Math.round(
          Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, startRef.current.w + dx)),
        );
        const newH = Math.round(
          Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, startRef.current.h + dy)),
        );

        postResize(newW, newH);
      };

      const onPointerUp = () => {
        draggingRef.current = false;
        document.removeEventListener('pointermove', onPointerMove);
        document.removeEventListener('pointerup', onPointerUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      };

      document.addEventListener('pointermove', onPointerMove);
      document.addEventListener('pointerup', onPointerUp);
      document.body.style.cursor = 'nwse-resize';
      document.body.style.userSelect = 'none';
    },
    [postResize],
  );

  return (
    <div
      onPointerDown={onPointerDown}
      className="group absolute bottom-0 right-0 z-50 flex h-4 w-4 cursor-nwse-resize items-center justify-center"
      title="Drag to resize"
    >
      <svg
        width="8"
        height="8"
        viewBox="0 0 8 8"
        className="text-zinc-600 transition-colors group-hover:text-zinc-400"
      >
        <path
          d="M7 1L1 7M7 4L4 7M7 7L7 7"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
