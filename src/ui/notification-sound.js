import soundUrl from '../assets/audio/darbuka-palmas.mp3?inline';

/** Audio incluido en la app: sin conexión, sin campanas y sin cortar avisos consecutivos. */
export function installNotificationSound(w = window) {
  let context, loading, playing, pending = false;
  // Some WebViews leave resume() pending until the next user gesture.
  // Never let this permanently lock all later order notifications.
  async function bounded(promise, ms = 1500) {
    let timer;
    try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Audio bloqueado o no disponible')), ms); })]); }
    finally { clearTimeout(timer); }
  }

  function prepare() {
    const AudioContext = w.AudioContext || w.webkitAudioContext;
    if (!AudioContext) return Promise.resolve(null);
    if (!context || context.state === 'closed') {
      context = new AudioContext();
      loading = null;
    }
    if (!loading) {
      const ctx = context;
      loading = w.fetch(soundUrl).then(response => {
        if (!response.ok) throw new Error('Audio no disponible');
        return response.arrayBuffer();
      }).then(bytes => ctx.decodeAudioData(bytes)).catch(() => {
        loading = null; // Una carga fallida se puede reintentar en el próximo aviso.
        return null;
      });
    }
    return loading;
  }

  // Abrir el contexto dentro del gesto permite avisos posteriores también en WebKit.
  function unlock() {
    try {
      prepare();
      if (context && context.state !== 'running') Promise.resolve(context.resume()).catch(() => {});
    } catch { /* El aviso visual sigue disponible si el equipo no permite audio. */ }
  }
  w.document.addEventListener('pointerdown', unlock, { passive: true });
  w.document.addEventListener('keydown', unlock);

  async function fallback() {
    if (!w.Audio) return false;
    const audio = new w.Audio(soundUrl);
    audio.onended = audio.onerror = () => { if (playing === audio) playing = null; };
    try {
      await bounded(audio.play());
      playing = audio;
      return true;
    } catch {
      audio.pause();
      return false;
    }
  }

  async function play() {
    if (playing || pending) return false; // Una ráfaga no superpone ni reinicia el ritmo.
    pending = true;
    try {
      const ready = prepare();
      if (!context) return await fallback();
      if (context.state !== 'running') await bounded(context.resume());
      const buffer = await bounded(ready);
      if (!buffer || context.state !== 'running') return await fallback();
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = false;
      source.connect(context.destination);
      source.onended = () => {
        source.disconnect();
        if (playing === source) playing = null;
      };
      source.start();
      playing = source;
      return true;
    } catch {
      try { return await fallback(); } catch { return false; } // El pedido nunca se bloquea por el audio.
    } finally {
      pending = false;
    }
  }

  async function test() {
    const status = w.document.getElementById?.('order-sound-test-status');
    if (status) status.textContent = 'Probando sonido…';
    if (playing) { if (status) status.textContent = 'Ya hay un sonido reproduciéndose.'; return true; }
    const ok = await play();
    if (status) status.textContent = ok ? 'Sonido reproducido. Si no lo escuchás, revisá el volumen y el dispositivo de salida.' : 'No se pudo reproducir. Revisá el volumen y volvé a tocar Probar sonido.';
    return ok;
  }
  return { play, test };
}
