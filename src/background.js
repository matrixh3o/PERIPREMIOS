// El fondo conserva su proporción original. El recorte cuadrado solo se usa en nominados.
export async function loadBackground(src) {
  const image = new Image();
  image.src = src;
  try { await image.decode(); }
  catch { throw new Error('No se pudo leer la imagen de fondo.'); }
  return image;
}

async function prepareBackground(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error('Elige un fondo JPG, PNG o WebP de hasta 12 MB.');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await loadBackground(url);
    const { naturalWidth: width, naturalHeight: height } = image;
    if (width * height > 60000000) throw new Error('Elige una imagen de hasta 60 megapíxeles.');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    // Limitar el tamaño evita que una fotografía ocupe toda la cuota del navegador.
    for (const edge of [1920, 1440, 1080, 800]) {
      const scale = Math.min(1, edge / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/webp', 0.86);
      if (data.startsWith('data:image/') && data.length <= 950000) return data;
    }
    throw new Error('La imagen ocupa demasiado espacio. Prueba con una de menor resolución.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function chooseBackground(file) {
  const data = await prepareBackground(file);
  const modal = document.createElement('dialog');
  modal.className = 'background-dialog';
  modal.setAttribute('aria-labelledby','background-title');
  modal.innerHTML = `<form method="dialog">
    <h2 id="background-title">Vista previa del fondo</h2>
    <div class="background-preview"></div>
    <p>La imagen se centra y cubre la pantalla. Los bordes visibles dependen del tamaño de la ventana.</p>
    <div class="dialog-actions">
      <button class="button button-light" value="cancel">Cancelar</button>
      <button class="button" value="apply">Aplicar fondo</button>
    </div></form>`;
  modal.querySelector('.background-preview').style.backgroundImage = `url("${data}")`;
  document.body.append(modal);
  return new Promise(resolve => {
    modal.addEventListener('close', () => {
      modal.remove();
      resolve(modal.returnValue === 'apply' ? data : null);
    }, { once: true });
    modal.showModal();
  });
}
