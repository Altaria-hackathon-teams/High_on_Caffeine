import React, { useState, useRef, useEffect, useCallback } from 'react';

interface VirtualizedListProps<T> {
  items: T[];
  renderItem: (item: T, index: number) => React.ReactNode;
  itemHeight: number;
  containerHeight: number;
  overscan?: number; // Extra items to render above/below viewport
  style?: React.CSSProperties;
}

/**
 * Manual virtualization component for transaction feed.
 * Only renders visible items + overscan buffer. Prevents DOM bloat.
 */
export const VirtualizedList = React.forwardRef<HTMLDivElement, VirtualizedListProps<any>>(
  (
    {
      items,
      renderItem,
      itemHeight,
      containerHeight,
      overscan = 3,
      style,
    },
    ref
  ) => {
    const [scrollTop, setScrollTop] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
      if (ref && typeof ref === 'object') {
        ref.current = containerRef.current;
      }
    }, [ref]);

    const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
      setScrollTop(e.currentTarget.scrollTop);
    }, []);

    const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
    const endIndex = Math.min(
      items.length,
      Math.ceil((scrollTop + containerHeight) / itemHeight) + overscan
    );

    const visibleItems = items.slice(startIndex, endIndex);
    const offsetY = startIndex * itemHeight;
    const totalHeight = items.length * itemHeight;

    return (
      <div
        ref={containerRef}
        onScroll={handleScroll}
        style={{
          overflowY: 'auto',
          height: containerHeight,
          ...style,
        }}
      >
        <div style={{ height: totalHeight, position: 'relative' }}>
          <div
            style={{
              transform: `translateY(${offsetY}px)`,
              willChange: 'transform',
            }}
          >
            {visibleItems.map((item, i) => (
              <div
                key={startIndex + i}
                style={{
                  height: itemHeight,
                }}
              >
                {renderItem(item, startIndex + i)}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }
);

VirtualizedList.displayName = 'VirtualizedList';
