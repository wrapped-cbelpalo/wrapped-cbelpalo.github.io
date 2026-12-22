// Una lámina como imagen para Stories (1080×1920), TAL COMO SE VE (Luismi, 21-12: «cualquier diapositiva»,
// con «CB EL PALO WRAPPED 26/27» arriba y sin ninguna URL). En vez de redibujar cada lámina, se copia:
// la lámina actual dentro de un marco 9:16 marcado «.es-captura» (sin barra de progreso, contador ni
// botones), con las hojas de estilo de la página, sus fuentes, fotos e iconos incrustados, en un SVG
// (foreignObject) que se pinta en un canvas. Sin red ni dependencias: todo sale de la propia página.

/** El lienzo de la copia, en píxeles CSS (9:16, ancho de móvil): así valen los mismos cortes que en el móvil. */
const ANCHO = 414;
const ALTO = 736;
const SALIDA = [1080, 1920];

/** @type {Map<string, Promise<string>>} */
const cache = new Map();

/** Un recurso de la página como data: URL (fotos, escudo, fuentes). @param {string} url */
function comoDato(url) {
  if (url.startsWith('data:')) return Promise.resolve(url);
  if (!cache.has(url)) {
    cache.set(url, fetch(url).then((r) => r.blob()).then((b) => new Promise((resolver, fallar) => {
      const lector = new FileReader();
      lector.onload = () => resolver(String(lector.result));
      lector.onerror = () => fallar(lector.error);
      lector.readAsDataURL(b);
    })).catch(() => ''));
  }
  return /** @type {Promise<string>} */ (cache.get(url));
}

/** Las reglas de una hoja (y sus @import), con cada url() resuelta respecto a la hoja e incrustada. @param {CSSStyleSheet} hoja */
async function textoDeHoja(hoja) {
  const base = hoja.href ?? location.href;
  const partes = [];
  for (const regla of hoja.cssRules) {
    if (regla instanceof CSSImportRule && regla.styleSheet) {
      partes.push(await textoDeHoja(regla.styleSheet));
      continue;
    }
    let texto = regla.cssText;
    const urls = [...texto.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((m) => m[1]);
    for (const u of new Set(urls)) {
      if (u.startsWith('data:') || u.startsWith('#')) continue;
      const dato = await comoDato(new URL(u, base).href);
      texto = texto.split(u).join(dato);
    }
    partes.push(texto);
  }
  return partes.join('\n');
}

let estilos = /** @type {Promise<string> | null} */ (null);
/** Todas las hojas de la página, una sola vez. */
function estilosDeLaPagina() {
  estilos ??= Promise.all([...document.styleSheets].map((h) => textoDeHoja(h).catch(() => ''))).then((t) => t.join('\n'));
  return estilos;
}

/** @type {Map<string, Promise<Document | null>>} */
const sprites = new Map();
/** @param {string} url */
function sprite(url) {
  if (!sprites.has(url)) sprites.set(url, fetch(url).then((r) => r.text()).then((t) => new DOMParser().parseFromString(t, 'image/svg+xml')).catch(() => null));
  return /** @type {Promise<Document | null>} */ (sprites.get(url));
}

/**
 * Cambia cada <use href="fichero.svg#id"> por el dibujo que enlaza (un SVG como imagen no carga ficheros
 * de fuera). Un <symbol> pasa a <svg> con su viewBox y sus atributos de trazo.
 * @param {Element} raiz
 */
async function iconosDentro(raiz) {
  const SVG = 'http://www.w3.org/2000/svg';
  for (const use of [...raiz.querySelectorAll('use')]) {
    const href = use.getAttribute('href') ?? use.getAttribute('xlink:href') ?? '';
    const [fichero, id] = href.split('#');
    if (!fichero || !id) continue;
    const doc = await sprite(new URL(fichero, location.href).href);
    const destino = doc?.getElementById(id);
    if (!destino) continue;
    const nuevo = document.createElementNS(SVG, destino.localName === 'symbol' ? 'svg' : 'g');
    for (const a of destino.attributes) if (a.name !== 'id') nuevo.setAttribute(a.name, a.value);
    for (const a of use.attributes) if (!['href', 'xlink:href'].includes(a.name)) nuevo.setAttribute(a.name, a.value);
    if (nuevo.localName === 'svg' && !use.hasAttribute('width')) {
      nuevo.setAttribute('width', '100%');
      nuevo.setAttribute('height', '100%');
    }
    for (const hijo of destino.childNodes) nuevo.append(document.importNode(hijo, true));
    use.replaceWith(nuevo);
  }
}

/** El principio y el final del SVG, con las hojas de la página ya codificadas para la URL (una sola vez: es lo caro). */
let envoltorio = /** @type {Promise<[string, string]> | null} */ (null);
function envolver() {
  envoltorio ??= estilosDeLaPagina().then((texto) => {
    const css = texto.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const antes = `<svg xmlns="http://www.w3.org/2000/svg" width="${ANCHO}" height="${ALTO}" viewBox="0 0 ${ANCHO} ${ALTO}">
<foreignObject x="0" y="0" width="${ANCHO}" height="${ALTO}"><div xmlns="http://www.w3.org/1999/xhtml" class="${document.body.className} es-captura"><style>${css}</style>`;
    return [encodeURIComponent(antes), encodeURIComponent('</div></foreignObject></svg>')];
  });
  return envoltorio;
}

/**
 * Una lámina como imagen (414×736 CSS), TAL COMO SE VE: la copia, sin animar.
 * Opciones del vídeo: `ajustar(original, copia)` toca la copia antes de pintarla (el instante de sus
 * animaciones) y `conConfeti` deja la capa de confeti, que en la imagen fija sobra.
 * @param {HTMLElement} lamina  la lámina a la vista
 * @param {{ ajustar?: (original: HTMLElement, copia: HTMLElement) => void, conConfeti?: boolean }} [opciones]
 * @returns {Promise<HTMLImageElement>}
 */
export async function imagenDeLamina(lamina, { ajustar, conConfeti = false } = {}) {
  const historia = /** @type {HTMLElement} */ (lamina.closest('.historia'));
  const marco = /** @type {HTMLElement} */ (lamina.closest('.historia__marco'));
  const cabecera = marco.querySelector('.historia__cabecera');

  // La copia: historia > marco (9:16, «.es-captura») > cabecera + la lámina, ya en su estado final.
  const copiaHistoria = /** @type {HTMLElement} */ (historia.cloneNode(false));
  const copiaMarco = /** @type {HTMLElement} */ (marco.cloneNode(false));
  copiaHistoria.classList.add('es-captura');
  copiaHistoria.classList.remove('es-avanza', 'es-pausa');
  copiaMarco.classList.add('es-captura');
  copiaMarco.classList.toggle('historia__marco--claro', lamina.classList.contains('lamina--crema'));
  const laminas = document.createElement('div');
  laminas.className = 'historia__laminas';
  const copia = /** @type {HTMLElement} */ (lamina.cloneNode(true));
  copia.classList.remove('es-actual');
  copia.classList.add('es-captura');
  copia.removeAttribute('inert');
  // Las cifras que cuentan hacia arriba, ya en su valor final.
  for (const el of copia.querySelectorAll('[data-cifra]')) {
    const fin = Number(/** @type {HTMLElement} */ (el).dataset.cifra);
    const decimales = ((/** @type {HTMLElement} */ (el).dataset.cifra ?? '').split('.')[1] ?? '').length;
    if (Number.isFinite(fin)) el.textContent = fin.toLocaleString('es-ES', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
  }
  ajustar?.(lamina, copia);
  // Lo que es de la web y no de la imagen: botones, avisos, datos y enlaces de seguir.
  for (const el of copia.querySelectorAll(`.lamina__acciones, .lamina__aviso, .solo-web, script${conConfeti ? '' : ', .confeti'}`)) el.remove();
  laminas.append(copia);
  if (cabecera) copiaMarco.append(cabecera.cloneNode(true));
  copiaMarco.append(laminas);
  copiaHistoria.append(copiaMarco);

  for (const img of copiaHistoria.querySelectorAll('img')) {
    const src = img.getAttribute('src');
    if (src) img.setAttribute('src', await comoDato(new URL(src, location.href).href));
    img.removeAttribute('srcset');
    img.removeAttribute('loading');
  }
  await iconosDentro(copiaHistoria);

  const [antes, despues] = await envolver();
  const imagen = new Image();
  imagen.src = `data:image/svg+xml;charset=utf-8,${antes}${encodeURIComponent(new XMLSerializer().serializeToString(copiaHistoria))}${despues}`;
  await imagen.decode();
  return imagen;
}

/** El tamaño de salida, para Stories (1080×1920). */
export const SALIDA_STORIES = SALIDA;

/**
 * La imagen de una lámina, en PNG de 1080×1920.
 * @param {HTMLElement} lamina  la lámina a la vista
 * @returns {Promise<Blob>}
 */
export async function capturarLamina(lamina) {
  const imagen = await imagenDeLamina(lamina);
  const lienzo = document.createElement('canvas');
  [lienzo.width, lienzo.height] = SALIDA;
  const g = lienzo.getContext('2d');
  if (!g) throw new Error('Sin canvas');
  g.drawImage(imagen, 0, 0, SALIDA[0], SALIDA[1]);
  return new Promise((resolver, fallar) => lienzo.toBlob((b) => (b ? resolver(b) : fallar(new Error('Sin imagen'))), 'image/png'));
}
