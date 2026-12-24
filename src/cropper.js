/** Recorte sin dependencias: todas las coordenadas se calculan en píxeles CSS. */
export function cropGeometry(width, height, frame, zoom = 1, x = 0, y = 0) {
  const scale = Math.max(frame / width, frame / height) * zoom;
  const maxX = Math.max(0, (width * scale - frame) / 2);
  const maxY = Math.max(0, (height * scale - frame) / 2);
  return { scale, x: Math.max(-maxX, Math.min(maxX, x)), y: Math.max(-maxY, Math.min(maxY, y)) };
}

export async function openCropper(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Elige una imagen PNG, JPG o WebP.');
  if (file.size > 12 * 1024 * 1024) throw new Error('La imagen debe pesar menos de 12 MB.');
  const url = URL.createObjectURL(file);
  const source = new Image();
  try { source.src = url; await source.decode(); }
  catch { URL.revokeObjectURL(url); throw new Error('No se pudo leer esta imagen. Prueba con otro archivo.'); }
  if (source.naturalWidth * source.naturalHeight > 60000000) { URL.revokeObjectURL(url); throw new Error('La imagen es demasiado grande. Redúcela a menos de 60 megapíxeles.'); }

  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'crop-dialog';
    dialog.setAttribute('aria-labelledby', 'crop-title');
    dialog.innerHTML = `<div class="dialog-heading"><div><span class="eyebrow">EL ENCUADRE PERFECTO</span><h2 id="crop-title">Prepara tu carta</h2></div><button type="button" class="icon-button" data-cancel aria-label="Cerrar recortador">×</button></div>
      <p class="muted">Arrastra para mover. Usa la rueda o el zoom para acercar la imagen.</p>
      <div class="crop-workspace"><div class="crop-frame"><canvas tabindex="0" aria-label="Recorte cuadrado. Usa las flechas para mover la imagen y más o menos para el zoom."></canvas><span class="crop-grid" aria-hidden="true"></span></div>
      <div class="crop-preview"><span class="field-label">VISTA PREVIA</span><canvas width="160" height="160" aria-label="Previsualización del recorte cuadrado"></canvas><small>Cuadrado · 1:1</small></div></div>
      <label class="slider-label">Zoom <input data-zoom type="range" min="1" max="4" step="0.01" value="1"><output data-zoom-value>100%</output></label>
      <label class="slider-label">Tamaño del encuadre <input data-size type="range" min="180" max="360" step="1" value="300"><output data-size-value>300 px</output></label>
      <label class="select-size">Resolución final <select data-resolution><option value="512">512 × 512 px</option><option value="256">256 × 256 px (menos espacio)</option></select></label>
      <p class="crop-hint">La proporción 1:1 siempre permanece bloqueada. También puedes mover con las flechas del teclado.</p>
      <div class="dialog-actions"><button type="button" class="button button-light" data-cancel>Cancelar</button><button type="button" class="button" data-apply>Aplicar recorte <span aria-hidden="true">↗</span></button></div>`;
    document.body.append(dialog);
    const canvas = dialog.querySelector('.crop-frame canvas');
    const frame = dialog.querySelector('.crop-frame');
    const ctx = canvas.getContext('2d');
    const preview = dialog.querySelector('.crop-preview canvas');
    const pctx = preview.getContext('2d');
    const zoomInput = dialog.querySelector('[data-zoom]');
    const sizeInput = dialog.querySelector('[data-size]');
    let zoom = 1, x = 0, y = 0, size = 300, drag = null, done = false;
    const oldFocus = document.activeElement;
    const fitSize = () => Math.max(140, Math.min(Number(sizeInput.value), window.innerWidth - 88));
    function draw() {
      const oldSize = size;
      size = fitSize();
      if (oldSize !== size) { x *= size / oldSize; y *= size / oldSize; }
      frame.style.width = `${size}px`;
      frame.style.height = `${size}px`;
      const geometry = cropGeometry(source.naturalWidth, source.naturalHeight, size, zoom, x, y);
      x = geometry.x; y = geometry.y;
      canvas.width = size * 2; canvas.height = size * 2;
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(source, (size - source.naturalWidth * geometry.scale) / 2 + x, (size - source.naturalHeight * geometry.scale) / 2 + y, source.naturalWidth * geometry.scale, source.naturalHeight * geometry.scale);
      pctx.clearRect(0, 0, 160, 160);
      pctx.drawImage(canvas, 0, 0, 160, 160);
      dialog.querySelector('[data-zoom-value]').textContent = `${Math.round(zoom * 100)}%`;
      dialog.querySelector('[data-size-value]').textContent = `${size} px`;
    }
    const changeZoom = value => { zoom = Math.max(1, Math.min(4, value)); zoomInput.value = zoom; draw(); };
    zoomInput.addEventListener('input', () => changeZoom(Number(zoomInput.value)));
    sizeInput.addEventListener('input', draw);
    canvas.addEventListener('pointerdown', event => { drag = { x: event.clientX, y: event.clientY }; canvas.setPointerCapture(event.pointerId); });
    canvas.addEventListener('pointermove', event => { if (!drag) return; x += event.clientX - drag.x; y += event.clientY - drag.y; drag = { x: event.clientX, y: event.clientY }; draw(); });
    canvas.addEventListener('pointerup', () => { drag = null; });
    canvas.addEventListener('pointercancel', () => { drag = null; });
    canvas.addEventListener('wheel', event => { event.preventDefault(); changeZoom(zoom + (event.deltaY < 0 ? 0.08 : -0.08)); }, { passive: false });
    canvas.addEventListener('keydown', event => {
      const move = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[event.key];
      if (move) { event.preventDefault(); x += move[0]; y += move[1]; draw(); }
      if (['+', '=', '-'].includes(event.key)) { event.preventDefault(); changeZoom(zoom + (event.key === '-' ? -0.1 : 0.1)); }
    });
    function finish(value) {
      if (done) return; done = true;
      window.removeEventListener('resize', draw);
      dialog.close(); dialog.remove(); URL.revokeObjectURL(url);
      oldFocus?.focus(); resolve(value);
    }
    dialog.querySelectorAll('[data-cancel]').forEach(button => button.addEventListener('click', () => finish(null)));
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish(null); });
    dialog.querySelector('[data-apply]').addEventListener('click', () => {
      const output = document.createElement('canvas');
      output.width = output.height = Number(dialog.querySelector('[data-resolution]').value);
      const context = output.getContext('2d');
      context.fillStyle = '#fff5e5'; context.fillRect(0, 0, output.width, output.height);
      // Toma el cuadrado del original para evitar una segunda interpolación.
      const { scale } = cropGeometry(source.naturalWidth, source.naturalHeight, size, zoom, x, y);
      const side = size / scale;
      const left = (source.naturalWidth - side) / 2 - x / scale;
      const top = (source.naturalHeight - side) / 2 - y / scale;
      context.imageSmoothingQuality = 'high';
      context.drawImage(source, left, top, side, side, 0, 0, output.width, output.height);
      finish(output.toDataURL('image/webp', 0.89));
    });
    window.addEventListener('resize', draw);
    dialog.showModal(); draw(); canvas.focus();
  });
}
