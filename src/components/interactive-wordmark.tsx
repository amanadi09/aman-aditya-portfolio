import { useEffect, useRef, type PointerEvent } from "react";

const LETTERS = ["A", "M", "A", "N"] as const;
const WIDTHS = [160, 190, 160, 172] as const;
const GAP = 16;
const STROKE = 12;
const BASE_HEIGHT = 132;
const MAX_HEIGHT = 180;
const VIEWBOX_HEIGHT = 205;
const BASELINE = 190;
const WORD_WIDTH = WIDTHS.reduce((sum, width) => sum + width, 0) + GAP * (WIDTHS.length - 1);
const LETTER_STARTS = WIDTHS.map(
  (_, index) => WIDTHS.slice(0, index).reduce((sum, width) => sum + width, 0) + GAP * index,
);

function letterPath(letter: (typeof LETTERS)[number], x: number, width: number, height: number) {
  const top = BASELINE - height;
  const left = x + STROKE;
  const right = x + width - STROKE;

  if (letter === "A") {
    return `M ${left} ${BASELINE} L ${x + width / 2} ${top} L ${right} ${BASELINE} M ${x + 37} ${top + height * 0.64} H ${x + width - 37}`;
  }

  if (letter === "M") {
    return `M ${left} ${BASELINE} V ${top} L ${x + width / 2} ${top + height * 0.52} L ${right} ${top} V ${BASELINE}`;
  }

  return `M ${left} ${BASELINE} V ${top} L ${right} ${BASELINE} V ${top}`;
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

export function InteractiveWordmark() {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const pathRefs = useRef<(SVGPathElement | null)[]>([]);
  const pointerX = useRef<number | null>(null);
  const scheduleRef = useRef<() => void>(() => {});

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const heights = LETTERS.map(() => BASE_HEIGHT);
    let animationFrame = 0;
    let previousTime = 0;

    const draw = () => {
      LETTERS.forEach((letter, index) => {
        const path = pathRefs.current[index];
        if (path) {
          path.setAttribute(
            "d",
            letterPath(
              letter,
              LETTER_STARTS[index] ?? 0,
              WIDTHS[index] ?? 0,
              heights[index] ?? BASE_HEIGHT,
            ),
          );
        }
      });
    };

    const animate = (now: number) => {
      animationFrame = 0;
      const bounds = svg.getBoundingClientRect();
      const scale = bounds.width / WORD_WIDTH;
      const pointer = pointerX.current;
      const dt = previousTime ? Math.min(64, now - previousTime) : 16;
      previousTime = now;
      let settling = false;

      LETTERS.forEach((letter, index) => {
        const path = pathRefs.current[index];
        if (!path) return;

        const center = ((LETTER_STARTS[index] ?? 0) + (WIDTHS[index] ?? 0) / 2) * scale;
        const near = bounds.width * 0.09;
        const far = bounds.width * 0.34;
        const influence =
          pointer === null
            ? 0
            : clamp01((far - Math.max(0, Math.abs(pointer - center) - near)) / (far - near));
        const target = BASE_HEIGHT + (MAX_HEIGHT - BASE_HEIGHT) * influence;
        const current = heights[index] ?? BASE_HEIGHT;
        const next = reducedMotion.matches
          ? BASE_HEIGHT
          : target + (current - target) * Math.exp(-dt / 115);
        heights[index] = next;
        path.setAttribute(
          "d",
          letterPath(letter, LETTER_STARTS[index] ?? 0, WIDTHS[index] ?? 0, next),
        );
        if (Math.abs(next - target) > 0.15) settling = true;
      });

      if (settling && !reducedMotion.matches) {
        animationFrame = window.requestAnimationFrame(animate);
      }
    };

    const schedule = () => {
      if (!animationFrame && !reducedMotion.matches) {
        animationFrame = window.requestAnimationFrame(animate);
      }
    };
    scheduleRef.current = schedule;

    const onMotionChange = () => {
      if (reducedMotion.matches) {
        if (animationFrame) {
          window.cancelAnimationFrame(animationFrame);
        }
        animationFrame = 0;
        pointerX.current = null;
        heights.fill(BASE_HEIGHT);
        draw();
      } else {
        schedule();
      }
    };

    draw();
    reducedMotion.addEventListener("change", onMotionChange);
    return () => {
      reducedMotion.removeEventListener("change", onMotionChange);
      scheduleRef.current = () => {};
      if (animationFrame) {
        window.cancelAnimationFrame(animationFrame);
      }
    };
  }, []);

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    pointerX.current = event.clientX - bounds.left;
    scheduleRef.current();
  };

  const handlePointerLeave = () => {
    pointerX.current = null;
    scheduleRef.current();
  };

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      className="interactive-wordmark block w-full overflow-visible text-foreground"
      viewBox={`0 0 ${WORD_WIDTH} ${VIEWBOX_HEIGHT}`}
      role="presentation"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      {LETTERS.map((letter, index) => (
        <path
          key={`${letter}-${index}`}
          ref={(element) => {
            pathRefs.current[index] = element;
          }}
          d={letterPath(letter, LETTER_STARTS[index] ?? 0, WIDTHS[index] ?? 0, BASE_HEIGHT)}
          fill="none"
          stroke="currentColor"
          strokeLinecap="square"
          strokeLinejoin="miter"
          strokeWidth={STROKE}
        />
      ))}
    </svg>
  );
}
