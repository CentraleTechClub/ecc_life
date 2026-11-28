import { useEffect, useRef } from 'react';

/**
 * Integrates modals, fullscreen previews, and mobile drawers with browser/mobile Back gestures.
 * Opening pushes a lightweight history state `{ __eccOverlay: overlayId }`.
 * Swiping back or clicking Browser Back closes the overlay without leaving the current page.
 * Closing via X/Escape/backdrop/submit pops that temporary state cleanly.
 */
export function useBackableOverlay(
  overlayId: string,
  isOpen: boolean,
  onClose: () => void
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const pushedRef = useRef(false);
  const closedByPopRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      if (pushedRef.current && !closedByPopRef.current) {
        pushedRef.current = false;
        if (window.history.state?.__eccOverlay === overlayId) {
          window.history.back();
        }
      }
      closedByPopRef.current = false;
      return;
    }

    closedByPopRef.current = false;
    if (window.history.state?.__eccOverlay !== overlayId) {
      window.history.pushState(
        { ...(window.history.state || {}), __eccOverlay: overlayId },
        ''
      );
      pushedRef.current = true;
    }

    const handlePopState = () => {
      if (pushedRef.current && window.history.state?.__eccOverlay !== overlayId) {
        pushedRef.current = false;
        closedByPopRef.current = true;
        onCloseRef.current();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, overlayId]);
}
