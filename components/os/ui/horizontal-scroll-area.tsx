"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type HorizontalScrollAreaProps = {
  children: ReactNode;
  className?: string;
  scrollClassName?: string;
};

type ScrollbarGeometry = {
  left: number;
  width: number;
  contentWidth: number;
  visible: boolean;
};

export function HorizontalScrollArea({ children, className = "", scrollClassName = "" }: HorizontalScrollAreaProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stickyScrollbarRef = useRef<HTMLDivElement>(null);
  const [geometry, setGeometry] = useState<ScrollbarGeometry>({ left: 0, width: 0, contentWidth: 0, visible: false });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let animationFrame = 0;
    const measure = () => {
      const rect = container.getBoundingClientRect();
      const overflowing = container.scrollWidth > container.clientWidth + 1;
      setGeometry({
        left: rect.left,
        width: rect.width,
        contentWidth: container.scrollWidth,
        visible: overflowing && rect.bottom > 0 && rect.top < window.innerHeight && rect.width > 0,
      });
    };
    const scheduleMeasure = () => {
      cancelAnimationFrame(animationFrame);
      animationFrame = requestAnimationFrame(measure);
    };
    window.addEventListener("scroll", scheduleMeasure);
    window.addEventListener("resize", scheduleMeasure);

    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(container);
    if (container.firstElementChild instanceof Element) observer.observe(container.firstElementChild);
    measure();

    return () => {
      cancelAnimationFrame(animationFrame);
      observer.disconnect();
      window.removeEventListener("scroll", scheduleMeasure);
      window.removeEventListener("resize", scheduleMeasure);
    };
  }, []);

  return (
    <div className={className}>
      <div
        ref={containerRef}
        className={`overflow-x-auto ${scrollClassName}`}
        onScroll={(event) => {
          const sticky = stickyScrollbarRef.current;
          if (sticky && sticky.scrollLeft !== event.currentTarget.scrollLeft) sticky.scrollLeft = event.currentTarget.scrollLeft;
        }}
      >
        {children}
      </div>
      {geometry.visible ? (
        <div
          ref={(node) => {
            stickyScrollbarRef.current = node;
            const container = containerRef.current;
            if (node && container && node.scrollLeft !== container.scrollLeft) node.scrollLeft = container.scrollLeft;
          }}
          aria-label="Scroll table horizontally"
          role="region"
          tabIndex={0}
          className="os-sticky-horizontal-scrollbar"
          style={{ left: geometry.left, width: geometry.width }}
          onScroll={(event) => {
            const container = containerRef.current;
            if (container && container.scrollLeft !== event.currentTarget.scrollLeft) {
              container.scrollLeft = event.currentTarget.scrollLeft;
            }
          }}
        >
          <div aria-hidden="true" style={{ width: geometry.contentWidth, height: 1 }} />
        </div>
      ) : null}
    </div>
  );
}
