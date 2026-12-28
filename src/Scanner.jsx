import { useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

export default function Scanner({ onCode }) {
  const handler = useRef(onCode);
  handler.current = onCode;
  useEffect(() => {
    const reader = new Html5Qrcode('reader');
    let last = '', at = 0;
    const started = reader.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 260, height: 120 } }, code => {
      // ignore the same label while it stays in front of the camera
      const repeat = code === last && Date.now() - at < 2500;
      last = code; at = Date.now();
      if (!repeat) { navigator.vibrate?.(100); handler.current(code); }
    });
    started.catch(() => alert('Camera could not start. Allow camera access and use the https site.'));
    return () => { started.then(() => reader.stop()).catch(() => {}); };
  }, []);
  return <div id="reader" style={{ maxWidth: 360 }} />;
}
