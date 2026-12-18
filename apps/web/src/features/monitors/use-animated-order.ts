import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';

const DURATION_MS = 350;
const EASING = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

const sortedIds = (key: string) => key.split(',').sort().join(',');
const itemsOf = (list: HTMLElement | null) => [
  ...(list?.querySelectorAll<HTMLElement>(':scope > [data-id]') ?? []),
];

/**
 * A live check can move a card to the top of the grid. Instead of jumping, the cards slide to
 * their new places (FLIP: measure, reorder, animate from the old position). Web Animations keep
 * running through later renders, which matters on a dashboard that re-renders every second.
 * Adding, removing or filtering monitors changes the list at once.
 */
export function useAnimatedOrder<T extends { id: string }>(
  items: T[],
  listRef: RefObject<HTMLElement | null>,
): T[] {
  const key = items.map((item) => item.id).join(',');
  const [shownKey, setShownKey] = useState(key);
  const before = useRef<Map<string, DOMRect> | null>(null);
  const reordered = shownKey !== key && sortedIds(shownKey) === sortedIds(key);

  if (shownKey !== key && !reordered) setShownKey(key);

  // First: the cards are still in the old order, remember where they are
  useEffect(() => {
    if (!reordered) return;
    before.current = new Map(
      itemsOf(listRef.current).map((el) => [el.dataset.id ?? '', el.getBoundingClientRect()]),
    );
    setShownKey(key);
  }, [reordered, key, listRef]);

  // Last, invert, play: start each card where it was and let it slide into place.
  // Runs after every commit, but only does something right after the reorder above.
  useLayoutEffect(() => {
    const previous = before.current;
    before.current = null;
    if (!previous || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const moves = itemsOf(listRef.current).flatMap((el) => {
      const from = previous.get(el.dataset.id ?? '');
      if (!from) return [];
      const to = el.getBoundingClientRect();
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      return dx || dy ? [{ el, dx, dy, distance: Math.hypot(dx, dy) }] : [];
    });
    const farthest = Math.max(...moves.map((move) => move.distance));

    for (const { el, dx, dy, distance } of moves) {
      for (const animation of el.getAnimations()) animation.cancel();
      // the card that travels the most passes over the others, not under them
      const zIndex = distance === farthest ? 1 : 0;
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)`, zIndex },
          { transform: 'none', zIndex },
        ],
        { duration: DURATION_MS, easing: EASING },
      );
    }
  });

  if (!reordered) return items;
  const byId = new Map(items.map((item) => [item.id, item]));
  return shownKey.split(',').map((id) => byId.get(id) as T);
}
