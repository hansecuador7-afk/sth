# StH · Stickers animados con sonido

**StH** es una app web (PWA) pensada para el iPhone: convierte un momento de tu carrete en un
sticker animado que **también suena**. Recortas el video, cambias el audio por separado,
compruebas la sincronía y exportas MP4, WebP animado o MP3 — todo se procesa **en tu
dispositivo**, sin subir archivos a ningún servidor.

> URL pública: `https://hansecuador7-afk.github.io/sth/`
> Repositorio: `https://github.com/hansecuador7-afk/sth`

---

## Qué puede hacer

- **Importar video** (MP4/MOV/M4V/WebM, hasta 150 MB) desde Fotos o Archivos, con clip de
  prueba incluido.
- **Recorte con línea de tiempo táctil** (2–10 s) conservando el fondo y el movimiento
  originales. Sin herramientas de recorte de fondo ni marcas de agua.
- **Audio independiente del video**: conservar el original, tomar el audio de otro video,
  importar MP3/M4A/WAV… o dejar el sticker en silencio. Con volumen, recorte propio,
  repetición y ajuste de sincronía en milisegundos.
- **Vista previa con sonido sincronizado** (Web Audio) antes de exportar.
- **Exportar**:
  - **MP4** 512 × 512 H.264 + AAC — el formato que usa el editor oficial de stickers con
    sonido de WhatsApp (también vale como video normal).
  - **WebP animado** 512 × 512 ≤ 500 KB — el sticker silencioso estándar de WhatsApp.
  - **MP3** 44.1 kHz mono — la pista de audio para el editor de stickers.
  - Kit **MP4 + MP3** para el flujo oficial de WhatsApp.
- **Mis proyectos** en IndexedDB, con miniaturas, medidor de almacenamiento y borrado.
- **Instalable en el iPhone** (PWA con manifest, iconos, service worker y modo oscuro/claro).
- **Guía honesta de WhatsApp**: el botón “Agregar a WhatsApp” explica qué puede y qué no
  puede hacer una web, y enlaza a la ayuda oficial.

Todo el procesamiento pesado (FFmpeg en WebAssembly, extracción de fotogramas, picos de
audio) ocurre en el navegador.

## Cómo instalarlo en el iPhone

1. Abre `https://hansecuador7-afk.github.io/sth/` en **Safari**.
2. Toca el botón **Compartir** (el cuadrado con la flecha) de la barra de Safari.
3. Elige **“Agregar a pantalla de inicio”**.
4. Confirma con **“Agregar”**. StH se abrirá a pantalla completa como una app.

> Consejo: si la app no se abre en modo standalone, ábrela desde el icono del escritorio,
> no desde la pestaña de Safari.

## Limitaciones honestas

- **WhatsApp decide cómo se instalan los stickers con sonido.** Una página web no puede
  añadir packs de stickers ni saltarse el editor de la app. StH prepara los archivos
  (MP4 + MP3) y acompaña el flujo oficial de creación; no simula una integración.
- Los stickers con audio solo se crean con el editor oficial de WhatsApp y su
  disponibilidad varía según versión y país.
- El **WebP animado no lleva sonido**: es el sticker silencioso estándar.
- iOS puede liberar el almacenamiento de sitios web poco usados; descarga los stickers que
  quieras conservar.
- Los videos HEVC (cámara en “Alta eficiencia”) pueden fallar al importar: en
  *Ajustes › Cámara › Formatos* elige “Más compatible”.
- La codificación con FFmpeg/WASM es más lenta que una app nativa y consume batería; StH
  limita tamaño y duración por eso.

## Privacidad

Sin cuentas, sin cookies de seguimiento y sin subidas: el video, el audio y los stickers se
procesan con WebAssembly dentro de Safari. Solo salen del navegador cuando tú descargas o
compartes un archivo.

## Desarrollo

```bash
npm install
npm run dev        # servidor local (copia el núcleo de FFmpeg a public/ffmpeg)
npm run build      # typecheck + build de producción en dist/
npm test           # pruebas unitarias (Vitest)
npm run test:e2e   # pruebas de extremo a extremo (Playwright, Chromium + WebKit)
```

Scripts auxiliares:

```bash
npm run icons      # regenera los iconos PWA desde public/brand/frog-icon.svg
npm run demo       # regenera el clip de prueba public/demo/sth-demo.mp4
npm run og         # regenera la imagen Open Graph public/brand/og.png
```

El despliegue a GitHub Pages es automático: `main` dispara
`.github/workflows/deploy.yml` (build + Pages).

## Tecnología

React 19 + TypeScript + Vite · React Router (HashRouter, seguro para GitHub Pages) ·
`@ffmpeg/ffmpeg` 0.12 (núcleo ESM en WebAssembly) · IndexedDB (`idb`) · Web Audio ·
`vite-plugin-pwa` (service worker con precaché y caché de FFmpeg) · CSS propio con temas
claro/oscuro.

## Licencia

MIT — ver [LICENSE](./LICENSE).
