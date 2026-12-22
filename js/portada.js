// La portada en tres modos (Luismi, 21-12):
// - al entrar, los equipos de la categoría elegida;
// - al tocar un equipo, su Wrapped, su entrenador y sus jugadores (con «atrás» del navegador);
// - al escribir, solo los resultados, sin filtros (sin acentos ni mayúsculas).
// Desde el cierre (CONFIG.cierre, 8-1) solo el aviso, aunque el HTML se generase antes (Luismi, 22-12).
const aviso = document.querySelector('[data-cierre]');
if (aviso && Date.now() >= Date.parse(aviso.dataset.cierre)) {
  for (const caja of document.querySelectorAll('[data-hasta-cierre]')) caja.hidden = true;
  aviso.hidden = false;
}
const entrada = document.querySelector('[data-buscar]');
const filtrosCaja = document.querySelector('[data-filtros]');
const volverCaja = document.querySelector('[data-volver-caja]');
const listaEquipos = document.querySelector('[data-equipos]');
const listaPersonas = document.querySelector('[data-personas]');
const equipos = [...document.querySelectorAll('[data-equipos] > li')];
const personas = [...document.querySelectorAll('[data-personas] > li')];
const cuenta = document.querySelector('[data-cuenta]');
const vacio = document.querySelector('[data-vacio]');
let familia = '';
const normal = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const elegido = () => decodeURIComponent(location.hash.slice(1)).replace(/-/g, ' ');
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

const aplicar = () => {
  const palabras = normal(entrada?.value ?? '').split(' ').filter(Boolean);
  const buscando = palabras.length > 0;
  const equipo = buscando ? '' : elegido();
  const modo = buscando ? 'buscar' : equipo ? 'equipo' : 'equipos';
  if (filtrosCaja) filtrosCaja.hidden = modo !== 'equipos';
  if (volverCaja) volverCaja.hidden = modo !== 'equipo';
  if (listaEquipos) listaEquipos.hidden = modo !== 'equipos';
  if (listaPersonas) listaPersonas.hidden = modo === 'equipos';
  let vistas = 0;
  if (modo === 'equipos') {
    for (const li of equipos) {
      li.hidden = Boolean(familia) && li.dataset.familia !== familia;
      if (!li.hidden) vistas += 1;
    }
  } else {
    for (const li of personas) {
      li.hidden = modo === 'equipo' ? li.dataset.equipo !== equipo : !palabras.every((p) => li.dataset.busca.includes(p));
      if (!li.hidden) vistas += 1;
    }
  }
  // Dentro de un equipo, el equipo y su entrenador en la primera fila, los jugadores con ficha desde la
  // segunda y la cantera que sube en otra fila (Luismi, 22-12).
  const visibles = modo === 'equipo' ? personas.filter((li) => !li.hidden && li.dataset.tipo === 'jugador') : [];
  const saltos = [visibles.find((li) => !('sube' in li.dataset)), visibles.find((li) => 'sube' in li.dataset)];
  for (const li of personas) li.classList.toggle('es-salto', saltos.includes(li));
  // Cada tarjeta dice una cosa al buscar y otra dentro de su equipo (data-en), y el equipo va de título.
  for (const x of document.querySelectorAll('[data-personas] [data-en]')) x.hidden = x.dataset.en !== (modo === 'equipo' ? 'equipo' : 'buscar');
  const titulo = document.querySelector('[data-titulo-equipo]');
  if (titulo) titulo.textContent = modo === 'equipo' ? (document.querySelector(`[data-elegir="${CSS.escape(equipo)}"]`)?.dataset.nombre ?? '') : '';
  if (cuenta) {
    cuenta.hidden = modo === 'equipo';
    cuenta.textContent = modo === 'equipos' ? plural(vistas, 'equipo', 'equipos') : plural(vistas, 'resultado', 'resultados');
  }
  if (vacio) vacio.hidden = modo !== 'buscar' || vistas > 0;
};

entrada?.addEventListener('input', aplicar);
for (const boton of document.querySelectorAll('[data-filtro="familia"]')) {
  boton.addEventListener('click', () => {
    familia = boton.dataset.valor;
    for (const otro of document.querySelectorAll('[data-filtro="familia"]')) otro.setAttribute('aria-pressed', String(otro === boton));
    aplicar();
  });
}
for (const boton of document.querySelectorAll('[data-elegir]')) {
  boton.addEventListener('click', () => {
    history.pushState({ equipo: true }, '', `#${boton.dataset.elegir.replace(/ /g, '-')}`);
    aplicar();
    volverCaja?.scrollIntoView({ block: 'start' });
  });
}
document.querySelector('[data-volver]')?.addEventListener('click', () => {
  if (history.state?.equipo) history.back();
  else {
    history.replaceState(null, '', location.pathname);
    aplicar();
  }
});
addEventListener('popstate', aplicar);
aplicar();
