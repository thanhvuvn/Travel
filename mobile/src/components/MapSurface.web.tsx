import React from 'react';

export default function MapSurface({ html }: { html: string }) {
  return <iframe title="Vivu travel map" srcDoc={html} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" referrerPolicy="strict-origin-when-cross-origin" style={{ flex: 1, width: '100%', height: '100%', border: 0 }} />;
}
