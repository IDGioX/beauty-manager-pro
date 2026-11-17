import { useEffect, useRef } from 'react';

// Le pagine si caricano al volo: un evento mandato prima che la pagina sia montata andava perso.
// L'azione resta in attesa finché la pagina non la raccoglie.
const pending = new Map<string, unknown>();

export function sendToPage(event: string, detail: unknown) {
  pending.set(event, detail);
  window.dispatchEvent(new CustomEvent(event, { detail }));
}

export function usePageAction<T>(event: string, handler: (detail: T) => void) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const run = (detail: unknown) => {
      pending.delete(event);
      handlerRef.current(detail as T);
    };
    if (pending.has(event)) run(pending.get(event));
    const listener = (e: Event) => run((e as CustomEvent).detail);
    window.addEventListener(event, listener);
    return () => window.removeEventListener(event, listener);
  }, [event]);
}
