// El vídeo de la historia entera para Stories (Luismi, 22-12): todas las láminas seguidas, con sus
// animaciones, en MP4 H.264 de 1080×1920. Fotograma a fotograma y sin esperar a tiempo real: cada lámina
// se pone a la vista, sus animaciones (Web Animations) se paran en el instante t y la copia de la lámina
// (captura-lamina.js) lleva el valor calculado de lo que se anima. Cuando ya no se mueve nada, se repite
// el último fotograma sin volver a pintarlo.
import { imagenDeLamina, SALIDA_STORIES } from './captura-lamina.js';
import { mp4 } from './mp4.js';

const FPS = 30;
/** Mientras hay movimiento se pinta 1 de cada PASO fotogramas (15 por segundo): la mitad de trabajo, y no se nota. */
const PASO = 2;
/** Nivel 4.0: cabe 1080×1920 (8160 macrobloques de 8192). High, luego Main y Baseline. */
const PERFILES = ['avc1.640028', 'avc1.4d0028', 'avc1.420028'];
/** Lo que dura una cifra en contar hacia arriba (historia.js). */
const CUENTA_MS = 900;

/** La configuración H.264 que acepta este navegador, o null si no sabe hacer vídeo. */
export async function configH264() {
  if (!globalThis.VideoEncoder) return null;
  const [width, height] = SALIDA_STORIES;
  for (const codec of PERFILES) {
    const config = { codec, width, height, framerate: FPS, bitrate: 8_000_000, avc: { format: /** @type {'avc'} */ ('avc') } };
    try { if ((await VideoEncoder.isConfigSupported(config)).supported) return config; } catch { /* el siguiente */ }
  }
  return null;
}

const kebab = (/** @type {string} */ p) => p.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const formato = (/** @type {number} */ valor, /** @type {number} */ decimales) =>
  valor.toLocaleString('es-ES', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });

/**
 * Las animaciones de una lámina ya a la vista, paradas, con lo que hace falta para copiar su instante t.
 * @param {HTMLElement} lamina
 */
function prepararLamina(lamina) {
  const todos = [...lamina.querySelectorAll('*')];
  const animaciones = lamina.getAnimations({ subtree: true })
    .filter((a) => a.effect instanceof KeyframeEffect && a.effect.target && !a.effect.pseudoElement);
  /** @type {{ indice: number, el: Element, props: string[] }[]} */
  const objetivos = [];
  for (const a of animaciones) {
    a.pause();
    const efecto = /** @type {KeyframeEffect} */ (a.effect);
    const el = /** @type {Element} */ (efecto.target);
    const props = new Set(efecto.getKeyframes().flatMap((k) => Object.keys(k)).filter((p) => !['offset', 'computedOffset', 'easing', 'composite'].includes(p)).map(kebab));
    // El origen del giro o de la escala vive en reglas con «.es-actual», que la copia no tiene.
    if (props.has('transform')) for (const p of ['transform-origin', 'transform-box']) props.add(p);
    const indice = todos.indexOf(el);
    if (indice >= 0) objetivos.push({ indice, el, props: [...props] });
  }
  let fin = Math.max(0, ...animaciones.map((a) => Number(a.effect?.getComputedTiming().endTime) || 0));
  const cifras = [...lamina.querySelectorAll('[data-cifra]')].map((el) => /** @type {HTMLElement} */ (el));
  for (const el of cifras) {
    const ritmo = Number(el.dataset.ritmo);
    fin = Math.max(fin, ritmo ? Number(el.dataset.cifra) * ritmo + 150 : CUENTA_MS);
  }

  /** @param {number} t  ms desde que entra la lámina */
  const instante = (t) => {
    for (const a of animaciones) a.currentTime = t;
    const valores = objetivos.map(({ el, props }) => {
      const calculado = getComputedStyle(el);
      return props.map((p) => [p, calculado.getPropertyValue(p)]);
    });
    /** @param {HTMLElement} _original @param {HTMLElement} copia */
    return (_original, copia) => {
      const enCopia = copia.querySelectorAll('*');
      objetivos.forEach(({ indice }, n) => {
        const el = /** @type {HTMLElement | SVGElement} */ (enCopia[indice]);
        for (const [p, v] of valores[n]) if (v) el.style.setProperty(p, v);
      });
      // Las cifras, contando como en la web (historia.js): con ritmo, de una en una; si no, frenando al final.
      copia.querySelectorAll('[data-cifra]').forEach((nodo, n) => {
        const el = /** @type {HTMLElement} */ (nodo);
        const final = Number(el.dataset.cifra);
        if (!Number.isFinite(final)) return;
        const decimales = (el.dataset.cifra?.split('.')[1] ?? '').length;
        const ritmo = Number(cifras[n]?.dataset.ritmo);
        if (ritmo) el.textContent = String(t < 150 ? 0 : Math.min(final, Math.floor((t - 150) / ritmo) + 1));
        else el.textContent = formato(final * (1 - (1 - Math.min(1, t / CUENTA_MS)) ** 3), decimales);
      });
    };
  };
  return { fin, instante };
}

/**
 * El vídeo de la historia.
 * @param {{
 *   laminas: HTMLElement[],
 *   duraciones: number[],            ms de cada lámina en el vídeo
 *   mostrar: (i: number) => Promise<void>,  pone la lámina i a la vista (con sus animaciones recién empezadas)
 *   alProgreso?: (hecho: number) => void,   de 0 a 1
 *   abortar?: AbortSignal,           «Cancelar»: se para en el fotograma siguiente
 * }} opciones
 * @returns {Promise<Blob>}
 */
export async function videoDeHistoria({ laminas, duraciones, mostrar, alProgreso = () => {}, abortar }) {
  const config = await configH264();
  if (!config) throw new Error('sin-video');
  const [ancho, alto] = SALIDA_STORIES;
  const lienzo = Object.assign(document.createElement('canvas'), { width: ancho, height: alto });
  const g = lienzo.getContext('2d');
  if (!g) throw new Error('Sin canvas');

  /** @type {{ datos: Uint8Array, clave: boolean }[]} */
  const muestras = [];
  /** @type {Uint8Array | null} */
  let avcC = null;
  /** @type {unknown} */
  let fallo = null;
  const codificador = new VideoEncoder({
    output: (trozo, meta) => {
      const descripcion = meta?.decoderConfig?.description;
      if (descripcion && !avcC) {
        avcC = ArrayBuffer.isView(descripcion)
          ? new Uint8Array(descripcion.buffer, descripcion.byteOffset, descripcion.byteLength).slice()
          : new Uint8Array(descripcion);
      }
      const datos = new Uint8Array(trozo.byteLength);
      trozo.copyTo(datos);
      muestras.push({ datos, clave: trozo.type === 'key' });
    },
    error: (e) => { fallo = e; },
  });
  codificador.configure(config);

  const cuantos = duraciones.map((ms) => Math.max(1, Math.round((ms * FPS) / 1000)));
  const total = cuantos.reduce((a, b) => a + b, 0);
  let hechos = 0;
  try {
    for (const [i, lamina] of laminas.entries()) {
      await mostrar(i);
      const { fin, instante } = prepararLamina(lamina);
      for (let f = 0; f < cuantos[i]; f++) {
        if (fallo) throw fallo;
        if (abortar?.aborted) throw new DOMException('cancelado', 'AbortError');
        const t = (f * 1000) / FPS;
        // Se pinta al entrar, cada PASO fotogramas mientras algo se mueve y una vez más al acabar.
        if (f === 0 || (f % PASO === 0 && t <= fin + (PASO * 1000) / FPS)) {
          const imagen = await imagenDeLamina(lamina, { ajustar: instante(t), conConfeti: true });
          g.drawImage(imagen, 0, 0, ancho, alto);
        }
        const marco = new VideoFrame(lienzo, { timestamp: Math.round((hechos * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
        codificador.encode(marco, { keyFrame: f === 0 || f % (FPS * 2) === 0 });
        marco.close();
        hechos += 1;
        while (codificador.encodeQueueSize > 4) await new Promise((ok) => setTimeout(ok, 5));
        alProgreso(hechos / total);
      }
    }
    await codificador.flush();
  } finally {
    if (codificador.state !== 'closed') codificador.close();
  }
  if (fallo) throw fallo;
  if (!avcC) throw new Error('el codificador no dio la configuración H.264');
  return new Blob([mp4({ ancho, alto, fps: FPS, avcC, muestras })], { type: 'video/mp4' });
}
