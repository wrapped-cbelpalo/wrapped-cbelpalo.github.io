// La historia: una lámina a la vista; se pasa tocando el lado derecho/izquierdo, con las flechas o
// deslizando. Las cifras cuentan hacia arriba al entrar (salvo con «reducir movimiento»).
const historia = document.querySelector('[data-historia]');
if (historia) {
  const laminas = [...historia.querySelectorAll('[data-lamina]')];
  const segmentos = [...historia.querySelectorAll('.historia__segmento')];
  const contador = historia.querySelector('[data-contador]');
  const sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const formato = (valor, decimales) => valor.toLocaleString('es-ES', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
  let actual = -1;

  const contar = (lamina) => {
    for (const el of lamina.querySelectorAll('[data-cifra]')) {
      const fin = Number(el.dataset.cifra);
      const decimales = (el.dataset.cifra.split('.')[1] ?? '').length;
      if (sinMovimiento || !Number.isFinite(fin)) {
        el.textContent = formato(fin, decimales);
        continue;
      }
      // Con ritmo (las insignias): suma una cada vez que entra una, al paso de su animación (CSS --insignia-paso).
      if (el.dataset.ritmo) {
        const paso = Number(el.dataset.ritmo);
        el.textContent = '0';
        for (let n = 1; n <= fin; n++) setTimeout(() => { el.textContent = String(n); }, (n - 1) * paso + 150);
        continue;
      }
      const inicio = performance.now();
      const duracion = 900;
      const paso = (ahora) => {
        const t = Math.min(1, (ahora - inicio) / duracion);
        el.textContent = formato(fin * (1 - (1 - t) ** 3), decimales);
        if (t < 1) requestAnimationFrame(paso);
      };
      requestAnimationFrame(paso);
    }
  };

  // Cada vez que entra una lámina, sus rayas se deslizan cada una a su aire (retardo, duración y
  // sentido al azar) y los tiros del mapa caen como gotas en otro orden (Luismi, 21-12).
  const azar = (desde, hasta) => desde + Math.random() * (hasta - desde);
  const barajar = (lamina, grabando = false) => {
    for (const raya of lamina.querySelectorAll('.raya')) {
      raya.style.setProperty('--raya-retardo', `${Math.round(azar(0, 450))}ms`);
      raya.style.setProperty('--raya-duracion', `${Math.round(azar(650, 1300))}ms`);
      raya.style.setProperty('--raya-desde', `${Math.random() < 0.5 ? '-' : ''}${Math.round(azar(70, 140))}%`);
    }
    // Cada tiro, disparado desde un punto al azar fuera de la pantalla (unidades del mapa: 150 de ancho).
    for (const gota of lamina.querySelectorAll('.tiro__gota')) {
      const angulo = azar(0, 2 * Math.PI);
      gota.style.setProperty('--gota-retardo', `${Math.round(azar(150, 1500))}ms`);
      gota.style.setProperty('--disparo-x', `${Math.round(Math.cos(angulo) * 260)}px`);
      gota.style.setProperty('--disparo-y', `${Math.round(Math.sin(angulo) * 260)}px`);
    }
    // Las barras de los gráficos, una detrás de otra.
    lamina.querySelectorAll('.cuartos__grupo, .vuelta__grupo').forEach((g, n) => {
      g.style.setProperty('--barra-retardo', `${250 + n * 160}ms`);
    });
    if (lamina.classList.contains('lamina--cierre') && !sinMovimiento) confeti(lamina, grabando);
  };

  // Confeti al llegar al cromo: cae por la lámina y se va por abajo; luego se quita.
  // Sobre el naranja de la última: blanco, crema, azul y oro (el naranja no se vería).
  const COLORES = ['--lamina-crema-fondo', '--brand-primary', '--cromo-oro', '--lamina-claro-texto'];
  const confeti = (lamina, grabando = false) => {
    lamina.querySelector('.confeti')?.remove();
    const capa = document.createElement('div');
    capa.className = 'confeti';
    capa.setAttribute('aria-hidden', 'true');
    const alto = lamina.clientHeight;
    for (let n = 0; n < 80; n++) {
      const trozo = document.createElement('span');
      trozo.className = 'confeti__trozo';
      trozo.style.setProperty('--confeti-x', `${azar(0, 100)}%`);
      trozo.style.setProperty('--confeti-retardo', `${Math.round(azar(0, 900))}ms`);
      trozo.style.setProperty('--confeti-tiempo', `${Math.round(azar(1800, 3200))}ms`);
      trozo.style.setProperty('--confeti-deriva', `${Math.round(azar(-60, 60))}px`);
      trozo.style.setProperty('--confeti-caida', `${alto + 40}px`);
      trozo.style.setProperty('--confeti-giro', `${Math.round(azar(-900, 900))}deg`);
      trozo.style.setProperty('--confeti-color', `var(${COLORES[n % COLORES.length]})`);
      capa.append(trozo);
    }
    lamina.append(capa);
    // Al grabar el vídeo, el confeti se queda: el vídeo va más despacio que el reloj.
    if (!grabando) setTimeout(() => capa.remove(), 4500);
  };

  // Cada lámina dura según lo que hay que leer (Luismi, 22-12: no todas lo mismo): lo que tardan en
  // entrar sus piezas más unos 5 palabras por segundo, entre 5 y 12 s. La última no pasa sola.
  const palabras = (lamina) => {
    const copia = lamina.cloneNode(true);
    for (const el of copia.querySelectorAll('.lamina__acciones, .solo-web, script')) el.remove();
    return copia.textContent.split(/\s+/).filter(Boolean).length;
  };
  const duraciones = laminas.map((l) => Math.round(Math.min(12000, Math.max(5000, 2500 + palabras(l) * 200))));

  // Mientras se graba el vídeo no se navega (Luismi, 22-12): ni la X, ni pasar de lámina, ni los botones.
  let enGrabacion = false;
  const bloquear = (si) => {
    enGrabacion = si;
    for (const el of historia.querySelectorAll('.historia__cabecera, .historia__laminas, .historia__zona, .historia__acciones')) el.inert = si;
  };

  const ir = (i, { grabando = false } = {}) => {
    if (enGrabacion && !grabando) return;
    const destino = Math.max(0, Math.min(laminas.length - 1, i));
    if (destino === actual) return;
    actual = destino;
    historia.style.setProperty('--historia-segmento-tiempo', `${duraciones[actual]}ms`);
    // La cabecera (escudo, contador, cerrar) pasa a azul sobre las láminas claras.
    historia.querySelector('.historia__marco')?.classList.toggle('historia__marco--claro', laminas[actual].classList.contains('lamina--crema'));
    laminas.forEach((l, n) => {
      if (n === actual) barajar(l, grabando);
      l.classList.toggle('es-actual', n === actual);
      l.inert = n !== actual;
    });
    segmentos.forEach((s, n) => {
      s.classList.toggle('es-visto', n < actual);
      s.classList.toggle('es-actual', n === actual);
    });
    if (contador) contador.textContent = `${actual + 1} / ${laminas.length}`;
    history.replaceState(null, '', `#${actual + 1}`);
    contar(laminas[actual]);
  };

  // Pasan solas, como en Instagram: al llenarse el segmento de la lámina a la vista, la siguiente.
  // Mantener pulsado la para (y al soltar no pasa de lámina); la barra espaciadora, también.
  historia.classList.add('es-avanza');
  segmentos.forEach((s, n) => {
    s.addEventListener('animationend', () => { if (n === actual && n < laminas.length - 1) ir(actual + 1); });
  });
  const pausar = (si) => historia.classList.toggle('es-pausa', si);
  let pulsado = 0;
  let sostenido = false;
  historia.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.historia__zona')) return;
    sostenido = false;
    pulsado = setTimeout(() => { sostenido = true; pausar(true); }, 250);
  });
  const soltar = () => {
    clearTimeout(pulsado);
    if (sostenido) setTimeout(() => pausar(false), 0);
  };
  historia.addEventListener('pointerup', soltar);
  historia.addEventListener('pointercancel', soltar);
  historia.addEventListener('contextmenu', (e) => { if (e.target.closest('.historia__zona')) e.preventDefault(); });
  document.addEventListener('visibilitychange', () => pausar(document.hidden));
  const paso = (n) => () => {
    if (sostenido) { sostenido = false; return; }
    ir(actual + n);
  };
  historia.querySelector('[data-adelante]')?.addEventListener('click', paso(1));
  historia.querySelector('[data-atras]')?.addEventListener('click', paso(-1));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown') ir(actual + 1);
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') ir(actual - 1);
    if (e.key === 'Home') ir(0);
    if (e.key === 'End') ir(laminas.length - 1);
    if (e.key === ' ' && !e.target.closest('button, a, input')) {
      e.preventDefault();
      pausar(!historia.classList.contains('es-pausa'));
    }
  });
  let toqueX = null;
  historia.addEventListener('touchstart', (e) => { toqueX = e.touches[0].clientX; }, { passive: true });
  historia.addEventListener('touchend', (e) => {
    if (toqueX == null) return;
    const dx = e.changedTouches[0].clientX - toqueX;
    toqueX = null;
    if (Math.abs(dx) > 40) ir(actual + (dx < 0 ? 1 : -1));
  });

  // La X vuelve a la pantalla anterior (Luismi, 22-12), con su equipo abierto si venía de la portada.
  // Si se llegó por un enlace de fuera, su href lleva a la portada con el equipo de esta historia.
  historia.querySelector('[data-cerrar]')?.addEventListener('click', (e) => {
    let deAqui = false;
    try { deAqui = new URL(document.referrer).origin === location.origin; } catch { /* sin referrer */ }
    if (deAqui && history.length > 1) {
      e.preventDefault();
      history.back();
    }
  });

  historia.querySelector('[data-reiniciar]')?.addEventListener('click', () => ir(0));
  const aviso = historia.querySelector('[data-aviso]');
  // Como cualquier aviso: se va solo a los 3 s (los de error, a los 6 s); «Preparando…» se queda hasta acabar.
  let quitarAviso = 0;
  const avisar = (texto, { duracion = 3000 } = {}) => {
    if (!aviso) return;
    clearTimeout(quitarAviso);
    aviso.textContent = texto;
    if (texto && duracion) quitarAviso = setTimeout(() => { aviso.textContent = ''; }, duracion);
  };
  const enlace = () => `${location.origin}${location.pathname}`;
  // El fichero se llama como lo que se ve (el título, sin la letra del equipo: Luismi, 22-12), no como la URL.
  const visto = document.title.split(' · ')[0].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const archivo = () => `wrapped-${visto || 'cb-el-palo'}-${actual + 1}.png`;

  // Compartir en Stories la lámina A LA VISTA (cualquiera; el botón de Instagram de la cabecera o el de
  // la última): su imagen de 1080×1920. En el móvil, con su menú de compartir (de ahí se elige
  // Instagram); en el ordenador, o si el navegador no comparte ficheros (sin https), se descarga.
  // Directo a Instagram (Luismi, 22-12): en el móvil se abre su menú de compartir con el fichero y
  // Instagram lo recibe para Stories; una web no puede publicar por su cuenta. En el ordenador, o si
  // el navegador no comparte ficheros (sin https), se descarga.
  /** Solo en pantallas táctiles: Chrome en Windows también «comparte ficheros», pero ahí lo útil es descargar. */
  const puedeCompartir = (fichero) => matchMedia('(pointer: coarse)').matches && Boolean(navigator.canShare?.({ files: [fichero] }));
  /** Lo guarda en el móvil o el ordenador (Luismi, 22-12: «la opción de descargar debería existir siempre»). */
  const descargar = (blob, nombre, queEs) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    avisar(`${queEs} descargado: súbelo a tu historia de Instagram.`, { duracion: 6000 });
  };
  const entregar = async (blob, nombre, tipo, queEs) => {
    const fichero = new File([blob], nombre, { type: tipo });
    if (puedeCompartir(fichero)) {
      try {
        await navigator.share({ files: [fichero] });
        avisar('');
        return;
      } catch (error) {
        // Sin permiso (el toque ya caducó) o sin menú: se descarga, mejor que un error (22-12, Mi 9T Pro).
        if (error?.name === 'AbortError') throw error;
      }
    }
    descargar(blob, fichero.name, queEs);
  };

  // El vídeo de la historia entera (el botón de la última lámina): las duraciones de la web, encogidas si
  // hace falta para caber en 60 s (lo que admite una historia de Instagram).
  const compartirVideo = async () => {
    const { videoDeHistoria, configH264 } = await import('./video-historia.js');
    if (!(await configH264())) return false;
    // Cada lámina, al menos 3 s (la última, 5 s, que lleva el confeti); se encoge hasta caber.
    let factor = 1;
    let enVideo = [];
    do {
      enVideo = duraciones.map((d, n) => Math.max(n === duraciones.length - 1 ? 5000 : 3000, Math.round(d * factor)));
      factor *= 0.95;
    } while (enVideo.reduce((x, y) => x + y, 0) > 59000 && factor > 0.2);
    const volverA = actual;
    historia.classList.remove('es-avanza');
    // Encima, la lámina de partida quieta y desenfocada, el progreso y «Cancelar» (Luismi, 22-12): lo que
    // se graba por debajo no se ve.
    const capa = historia.querySelector('[data-grabacion]');
    const barra = historia.querySelector('[data-grabacion-barra]');
    const cifra = historia.querySelector('[data-grabacion-cifra]');
    const cancelar = historia.querySelector('[data-grabacion-cancelar]');
    const control = new AbortController();
    const alCancelar = () => control.abort();
    const conEscape = (e) => { if (e.key === 'Escape') control.abort(); };
    try {
      const { imagenDeLamina } = await import('./captura-lamina.js');
      const fondo = historia.querySelector('[data-grabacion-fondo]');
      if (fondo) fondo.src = (await imagenDeLamina(laminas[actual])).src;
    } catch { /* sin fondo: el azul */ }
    capa.hidden = false;
    cancelar?.addEventListener('click', alCancelar);
    document.addEventListener('keydown', conEscape);
    cancelar?.focus();
    avisar('');
    bloquear(true);
    try {
      const blob = await videoDeHistoria({
        abortar: control.signal,
        laminas,
        duraciones: enVideo,
        mostrar: async (i) => {
          actual = -1;
          ir(i, { grabando: true });
          await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
        },
        alProgreso: (hecho) => {
          const n = Math.floor(hecho * 100);
          capa.style.setProperty('--grabacion-hecho', String(hecho));
          barra?.setAttribute('aria-valuenow', String(n));
          if (cifra) cifra.textContent = `${n} %`;
        },
      });
      const nombre = archivo().replace(/-\d+\.png$/, '.mp4');
      if (puedeCompartir(new File([blob], nombre, { type: 'video/mp4' }))) {
        // En el móvil, como las apps que editan para Instagram (Luismi, 22-12): al terminar se GUARDA solo y
        // «Compartir en Stories» abre el menú con un toque (sin ese toque reciente Android no deja abrirlo).
        descargar(blob, nombre, 'Vídeo');
        const titulo = historia.querySelector('#grabacion-titulo');
        const compartir = historia.querySelector('[data-grabacion-compartir]');
        if (titulo) titulo.textContent = 'Vídeo guardado en tu móvil';
        if (barra) barra.hidden = true;
        if (cifra) cifra.hidden = true;
        if (cancelar) cancelar.textContent = 'Cerrar';
        compartir.hidden = false;
        compartir.focus();
        try {
          await new Promise((ok) => {
            // Se queda abierta hasta «Cerrar»: tras compartir aún se puede descargar, y al revés.
            // Ya está guardado: si el menú no se abre, no se vuelve a descargar; se dice dónde está.
            compartir.onclick = () => navigator.share({ files: [new File([blob], nombre, { type: 'video/mp4' })] })
              .then(() => avisar(''), (error) => { if (error?.name !== 'AbortError') avisar('Ya lo tienes en Descargas: súbelo desde Instagram.', { duracion: 8000 }); });
            control.signal.addEventListener('abort', () => ok(undefined), { once: true });
          });
        } finally {
          compartir.onclick = null;
          compartir.hidden = true;
          if (titulo) titulo.textContent = 'Preparando el vídeo';
          if (barra) barra.hidden = false;
          if (cifra) cifra.hidden = false;
          if (cancelar) cancelar.textContent = 'Cancelar';
        }
      } else {
        await entregar(blob, nombre, 'video/mp4', 'Vídeo');
      }
    } finally {
      capa.hidden = true;
      capa.style.setProperty('--grabacion-hecho', '0');
      if (cifra) cifra.textContent = '0 %';
      cancelar?.removeEventListener('click', alCancelar);
      document.removeEventListener('keydown', conEscape);
      bloquear(false);
      actual = -1;
      ir(volverA);
      historia.classList.add('es-avanza');
    }
    return true;
  };

  for (const boton of historia.querySelectorAll('[data-compartir]')) {
    boton.addEventListener('click', async () => {
      boton.disabled = true;
      pausar(true);
      const video = boton.dataset.compartir === 'video';
      avisar(video ? 'Preparando el vídeo…' : 'Preparando la imagen…', { duracion: 0 });
      try {
        // Sin vídeo en este navegador (sin WebCodecs H.264), la imagen de la lámina a la vista.
        if (video && (await compartirVideo())) return;
        const { capturarLamina } = await import('./captura-lamina.js');
        await entregar(await capturarLamina(laminas[actual]), archivo(), 'image/png', 'Imagen');
      } catch (error) {
        avisar(error?.name === 'AbortError' ? (video ? 'Vídeo cancelado.' : '') : `No se pudo preparar ${video ? 'el vídeo' : 'la imagen'}.`, { duracion: 6000 });
      } finally {
        boton.disabled = false;
        pausar(false);
      }
    });
  }

  historia.querySelector('[data-copiar]')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(enlace());
      avisar('Enlace copiado.');
    } catch {
      avisar(`El enlace: ${enlace()}`, { duracion: 8000 });
    }
  });

  // «…/#5» abre la 5.ª lámina, también si solo cambia el ancla (no se recarga la página).
  const desdeAncla = () => {
    const n = Number(location.hash.slice(1));
    ir(Number.isInteger(n) && n >= 1 ? n - 1 : 0);
  };
  window.addEventListener('hashchange', desdeAncla);
  desdeAncla();
}
