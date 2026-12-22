// Copia del empaquetador de la pizarra (pizarra/src/core/mp4.mjs, 22-12): el mismo MP4 que ya abre WhatsApp.
// Si se arregla algo aquí, también allí.
// @ts-check
// Empaquetador MP4 mínimo (ISO BMFF) para una pista de vídeo H.264: lo que sale de WebCodecs (VideoEncoder con
// avc: {format: 'avc'}) → fichero .mp4 que abre WhatsApp. Sin dependencias. El moov va delante del mdat («faststart»):
// el vídeo empieza a verse sin descargarlo entero.
//
// mp4({ancho, alto, fps, avcC, muestras: [{datos: Uint8Array, clave: bool}]}) → Uint8Array

const texto = (s) => [...s].map((c) => c.charCodeAt(0));
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n) => [(n >>> 8) & 255, n & 255];
const ceros = (n) => new Array(n).fill(0);
const MATRIZ = [...u32(0x00010000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x00010000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x40000000)];

/** Caja: tamaño + tipo + contenido (arrays de bytes o Uint8Array). */
function caja(tipo, ...partes) {
  const cuerpo = partes.flatMap((p) => (p instanceof Uint8Array ? [...p] : p));
  return [...u32(8 + cuerpo.length), ...texto(tipo), ...cuerpo];
}
const llena = (tipo, version, flags, ...partes) => caja(tipo, [version, ...u32(flags).slice(1)], ...partes);

export function mp4({ ancho, alto, fps, avcC, muestras }) {
  if (!muestras.length) throw new Error('vídeo sin fotogramas');
  const n = muestras.length;
  const duracionMs = Math.round((n * 1000) / fps);
  const tamanos = muestras.map((m) => m.datos.length);
  const claves = muestras.map((m, i) => (m.clave ? i + 1 : 0)).filter(Boolean);

  const moovCon = (desplazamiento) => caja('moov',
    llena('mvhd', 0, 0, u32(0), u32(0), u32(1000), u32(duracionMs), u32(0x00010000), u16(0x0100), ceros(10), MATRIZ, ceros(24), u32(2)),
    caja('trak',
      llena('tkhd', 0, 3, u32(0), u32(0), u32(1), u32(0), u32(duracionMs), ceros(8), u16(0), u16(0), u16(0), u16(0), MATRIZ,
        u32(ancho * 65536), u32(alto * 65536)),
      caja('mdia',
        llena('mdhd', 0, 0, u32(0), u32(0), u32(fps), u32(n), u16(0x55C4), u16(0)),
        llena('hdlr', 0, 0, u32(0), texto('vide'), ceros(12), texto('Wrapped'), [0]),
        caja('minf',
          llena('vmhd', 0, 1, ceros(8)),
          caja('dinf', llena('dref', 0, 0, u32(1), llena('url ', 0, 1))),
          caja('stbl',
            llena('stsd', 0, 0, u32(1), caja('avc1', ceros(6), u16(1), ceros(16), u16(ancho), u16(alto), u32(0x00480000), u32(0x00480000),
              u32(0), u16(1), ceros(32), u16(0x18), u16(0xFFFF), caja('avcC', avcC))),
            llena('stts', 0, 0, u32(1), u32(n), u32(1)),
            llena('stss', 0, 0, u32(claves.length), claves.flatMap(u32)),
            llena('stsc', 0, 0, u32(1), u32(1), u32(n), u32(1)),
            llena('stsz', 0, 0, u32(0), u32(n), tamanos.flatMap(u32)),
            llena('stco', 0, 0, u32(1), u32(desplazamiento)),
          ),
        ),
      ),
    ),
  );

  const ftyp = caja('ftyp', texto('isom'), u32(0x200), texto('isom'), texto('iso2'), texto('avc1'), texto('mp41'));
  const largoMoov = moovCon(0).length; // el desplazamiento no cambia el tamaño
  const moov = moovCon(ftyp.length + largoMoov + 8);
  const datos = tamanos.reduce((a, b) => a + b, 0);
  const salida = new Uint8Array(ftyp.length + moov.length + 8 + datos);
  salida.set(ftyp, 0);
  salida.set(moov, ftyp.length);
  let k = ftyp.length + moov.length;
  salida.set([...u32(8 + datos), ...texto('mdat')], k);
  k += 8;
  for (const m of muestras) { salida.set(m.datos, k); k += m.datos.length; }
  return salida;
}
