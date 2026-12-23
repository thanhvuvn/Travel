import React from 'react';

export default function MapSurface({ html, onMessage }: { html: string; onMessage?: (message: string) => void }) {
  const frame = React.useRef<HTMLIFrameElement>(null);
  React.useEffect(() => {
    if (!onMessage) return;
    const receive = (event: MessageEvent) => {
      if (event.source === frame.current?.contentWindow && typeof event.data === 'string') onMessage(event.data);
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onMessage]);
  return <iframe ref={frame} title="Vivu travel map" srcDoc={html} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" referrerPolicy="strict-origin-when-cross-origin" style={{ flex: 1, width: '100%', height: '100%', border: 0 }} />;
}
