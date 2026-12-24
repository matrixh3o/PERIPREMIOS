# PERIPREMIOS

Una ceremonia de premios comunitarios con ilustraciones cuadradas, rotulación propia, bordes dorados y una paleta de marfil, rosa, violeta, verde y negro. HTML, CSS y JavaScript sin dependencias de ejecución. Publicación automática en GitHub Pages.

**Web:** https://matrixh3o.github.io/PERIPREMIOS/

## Qué hace y dónde se guardan los datos

Esta versión utiliza **persistencia local por navegador**. Se puede crear, editar y eliminar encuestas; abrirlas y cerrarlas; votar una vez por categoría en ese navegador; y publicar los resultados después del cierre.

GitHub Pages sirve archivos estáticos. **Los votos de distintos visitantes no se suman entre sí y los cambios del administrador no se comparten automáticamente.** Cambiar de navegador, borrar sus datos o usar modo incógnito permite votar de nuevo. Esta versión es adecuada para preparar y mostrar categorías o realizar una votación local; no constituye un sistema de votación comunitario con recuento centralizado.

El catálogo inicial se carga de `data/encuestas.json`. A partir del primer cambio, el navegador mantiene su propia copia en `localStorage` (`peripremios:v1`). El panel permite exportarla e importarla. Para compartir categorías y resultados estáticos, exporta el JSON, reemplaza el archivo del repositorio y sube un commit. En los navegadores que ya tienen una copia local, utiliza **Cargar JSON del repositorio** para reemplazarla; conviene exportarla antes. Los nuevos visitantes reciben directamente el catálogo del último despliegue.

El acceso de administrador es un **bloqueo de interfaz**, no autenticación segura. El JavaScript y el JSON son públicos, incluida la configuración de contraseña y los recuentos aún no publicados en pantalla. No introduzcas secretos ni datos que necesiten permanecer ocultos. No se incluyen tokens de GitHub en la web.

## Ejecutar en local

Requiere Node.js 22.9 o superior; se recomienda Node.js 24 LTS. No necesita servidor externo ni base de datos.

```powershell
git clone https://github.com/matrixh3o/PERIPREMIOS.git
cd PERIPREMIOS
npm ci
npm run dev
```

Abre **http://127.0.0.1:4173/PERIPREMIOS/**. No abras `index.html` mediante `file://`, porque el navegador necesita solicitar el JSON por HTTP.

Para generar y comprobar la versión que se publica:

```powershell
npm run build
npm run preview
```

Si el puerto está ocupado, detén el servidor anterior con `Ctrl+C` o usa `npm run dev -- --port 4174`.

## Publicar con GitHub Pages

1. Sube el proyecto a `matrixh3o/PERIPREMIOS`, rama `main`.
2. Abre **Settings → Pages → Build and deployment**.
3. En **Source**, selecciona **GitHub Actions**.
4. Comprueba **Actions → Publicar PERIPREMIOS en GitHub Pages**. Cada `push` a `main` ejecuta las pruebas de lógica, genera `dist/` y publica el sitio.
5. Cuando termine, visita https://matrixh3o.github.io/PERIPREMIOS/.

El workflow está en [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). También se puede iniciar desde **Actions → Run workflow**. Si falla la preparación de Pages, verifica que el paso 3 esté hecho y vuelve a ejecutar el workflow.

Las rutas de recursos son relativas y la navegación utiliza hashes, así que se puede recargar `#/admin`, `#/encuestas` y `#/resultados` sin errores 404 en Pages. El build no publica scripts de desarrollo, pruebas, archivos `.env`, claves ni imágenes de referencia.

Referencia: [workflows de GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

## Cuenta de Git exclusiva de este proyecto

En el ordenador donde se preparó el proyecto se establecieron únicamente valores **locales**:

```powershell
git config --local user.name "matrixh3o"
git config --local user.email "pericristodbz@gmail.com"
```

La configuración global permanece intacta. `origin` utiliza `git@github.com:matrixh3o/PERIPREMIOS.git` y `core.sshCommand` selecciona una clave exclusiva guardada en `.local/ssh/matrixh3o_ed25519`. `.local/` está excluido de Git y del despliegue. La clave de host se obtuvo de la API HTTPS oficial de GitHub; la conexión exige verificarla. No se usa ni modifica el archivo global de configuración SSH ni las credenciales de los demás proyectos.

Para subir cambios desde este ordenador:

```powershell
git add .
git commit -m "Actualizar categorías"
git push origin main
```

Comprueba la identidad y la configuración con `git config --local --list`. La clave privada no se debe compartir. **La clave no viaja al clonar el repositorio**: en otro ordenador, crea una nueva con `node scripts/setup-ssh.mjs`, añade solo su archivo `.pub` en [las claves SSH de matrixh3o](https://github.com/settings/keys) y configura ese repositorio para usarla. Si mueves esta carpeta, actualiza las rutas de `core.sshCommand`.

## Cambiar el acceso de administrador

Contraseña inicial de demostración: **`peripremios-admin`**.

Para desarrollo local:

1. Copia `.env.example` a `.env`.
2. Cambia `PUBLIC_ADMIN_PASSWORD` por un valor exclusivo para esta demostración.
3. Reinicia `npm run dev` o ejecuta de nuevo `npm run build` y `npm run preview`.

Para GitHub Pages:

1. Abre **Settings → Secrets and variables → Actions → Variables**.
2. Crea una variable de repositorio llamada `PUBLIC_ADMIN_PASSWORD`.
3. Vuelve a ejecutar el workflow de despliegue.

Si la variable no existe se usa la contraseña inicial. El build incluye el valor en un archivo JavaScript público: usar una variable de entorno o un secret de Actions **no lo oculta a los visitantes**. No reutilices una contraseña personal. La sesión de la interfaz se conserva en `sessionStorage` durante la pestaña y se elimina con **Cerrar sesión**.

## Crear y gestionar encuestas

1. Pulsa **Ctrl + I** en la web. En móvil puedes abrir directamente [el panel](https://matrixh3o.github.io/PERIPREMIOS/#/admin). El atajo solo cambia de vista. La contraseña sigue siendo un bloqueo local.
2. Introduce la contraseña de demostración.
3. Pulsa **Nueva encuesta**.
4. Escribe el título y, si quieres, la descripción. Elige **Comunidad** o **Contenido**, el color y la fecha límite opcional. Las fechas del formulario se introducen en tu hora local y se guardan en ISO UTC.
5. Añade entre **2 y 12 opciones**, cada una con texto, imagen o ambos.
6. Pulsa **Guardar borrador**. Los borradores solo aparecen en el panel.
7. Pulsa **Abrir** para permitir votar.
8. Pulsa **Cerrar** para terminar manualmente, o espera a la fecha límite. La interfaz reevalúa las fechas cada 15 segundos y cada acción comprueba de nuevo el estado.
9. Solo en una encuesta cerrada aparecerá **Publicar resultados**. Tras confirmar, se muestra el gráfico en `#/resultados`.

Puedes reabrir una encuesta cerrada mientras no hayas publicado sus resultados y su fecha límite permita votar. Una encuesta publicada conserva ese estado. Los textos e imágenes pueden editarse; si ya hay votos, no se añaden ni eliminan opciones para evitar invalidar el recuento. Eliminar una encuesta exige confirmación.

La distribución inicial tiene siete categorías de ejemplo: cuatro abiertas, una cerrada, una con resultados publicados de demostración y un borrador. Los **46 votos** de la categoría de ejemplo son ficticios y se identifican como tales. Personaliza o elimina estos ejemplos antes de utilizar la web.

## Cambiar el fondo de la página

1. Pulsa **Ctrl + I**, inicia sesión y baja a **Fondo de la página**.
2. Pulsa **Subir imagen** o **Cambiar imagen** y selecciona un JPG, PNG o WebP de hasta 12 MB.
3. Revisa el encuadre y pulsa **Aplicar fondo**. La imagen se centra y cubre la pantalla, así que los bordes pueden variar según el dispositivo. Conserva la proporción original, sin el recorte cuadrado que se aplica a los nominados.
4. Para volver al diseño anterior, pulsa **Restaurar puntos**.

El fondo se guarda en el navegador junto con el catálogo. Para compartirlo, usa **Exportar JSON**, reemplaza `data/encuestas.json` con el archivo y publica el cambio en GitHub. Los visitantes que ya tengan una copia local pueden conservar su fondo anterior. La web usa los puntos si el catálogo no especifica ningún fondo.

## Subir y recortar imágenes 1:1

1. En una opción del formulario pulsa **Imagen** o **Cambiar**.
2. Selecciona un PNG, JPG o WebP de hasta 12 MB y menos de 60 megapíxeles.
3. Se abre el recortador dentro de la página. Arrastra la imagen dentro del cuadrado; también puedes moverla con las flechas del teclado.
4. Ajusta el **Zoom** con el deslizador, la rueda del ratón o las teclas `+` y `-`.
5. Ajusta **Tamaño del encuadre**: el marco crece o disminuye sin perder nunca la relación 1:1.
6. Comprueba la vista previa cuadrada y elige salida de **512 × 512** o **256 × 256** para ahorrar espacio.
7. Pulsa **Aplicar recorte** y después **Guardar cambios** o **Guardar borrador**. **Cancelar** conserva la imagen anterior.

El recortador centra inicialmente la imagen y limita el movimiento para evitar bordes vacíos. La salida es WebP, codificada como base64 dentro del catálogo local. El navegador no puede escribir archivos en el repositorio ni en `/public/uploads`; la exportación JSON incluye las imágenes. Se mantienen `aspect-ratio: 1 / 1` y `object-fit: cover` en encuestas, previsualizaciones y resultados.

El espacio disponible en `localStorage` depende del navegador. Si se agota, la web muestra un error y **no confirma el cambio ni el voto**. Exporta una copia, reduce imágenes a 256 × 256 o elimina categorías innecesarias.

## Exportar e importar el catálogo

- **Exportar JSON** descarga `encuestas.json` con las categorías, estados, imágenes y recuentos de este navegador. No exporta la contraseña ni el registro de qué opción votó este navegador.
- **Importar JSON** valida la estructura, los estados, los recuentos y las imágenes cuadradas antes de solicitar confirmación. Reemplaza el catálogo local y restablece los registros de voto del dispositivo.
- **Cargar JSON del repositorio** vuelve al catálogo servido en el último despliegue. También restablece el registro de voto local. Exporta una copia antes.

Para editar el JSON a mano, conserva los identificadores de encuestas y opciones; utiliza estados `draft`, `open`, `closed` o `published`. Las opciones requieren `text` o `image`, y un entero no negativo en `votes`. Las imágenes de ejemplo conservan rutas internas al exportar. Las imágenes personalizadas deben ser data URLs PNG/JPEG/WebP cuadradas de hasta 512 × 512 píxeles. `demo: false` elimina la etiqueta de ejemplo. El catálogo tiene un límite de 100 encuestas.

Ejemplo mínimo:

```json
{
  "version": 1,
  "revision": "mi-edicion-1",
  "polls": [
    {
      "id": "momento-epico",
      "title": "Momento épico",
      "description": "Elige tu favorito",
      "category": "Contenido",
      "theme": "rose",
      "status": "open",
      "deadline": null,
      "demo": false,
      "options": [
        { "id": "primero", "text": "Primer momento", "image": null, "votes": 0 },
        { "id": "segundo", "text": "Segundo momento", "image": null, "votes": 0 }
      ]
    }
  ]
}
```

## Diseño y vistas

Las referencias de `assets/` quedan fuera de la web. La primera aporta los colores y la segunda inspira la fuente original **Peri Duelo**, con mayúsculas curvas, remates en punta y acentos en español. El archivo OTF ya está compilado y se carga localmente. Para editar los glifos, modifica `scripts/lettering.py` y ejecútalo con Python y FontTools. El texto de lectura usa Figtree, incluida con su licencia en `src/fonts/`.

Los botones **Encuestas** y **Resultados** conservan la sección elegida. Las categorías anteriores Momentos y Gaming pasan a Contenido. Especial y las demás se agrupan en Comunidad. Puedes cambiar la sección editando la encuesta.

Las ilustraciones de ejemplo se generaron para la demostración y se sirven desde `src/art/`. Pulsa el icono de ampliar para ver la imagen grande sin votar. Cierra con el botón o con Escape. Para reemplazar una ilustración, edita la opción en el panel.

La interfaz adapta las columnas a escritorio, tableta y móvil. Incluye navegación por teclado, foco visible, alternativas de teclado para el recorte, diálogos accesibles y respeto a la preferencia de movimiento reducido.

| Vista | Comportamiento | Captura |
| --- | --- | --- |
| `#/encuestas` | Dos secciones, imágenes ampliables, búsqueda, filtros y voto local | [Escritorio](docs/encuestas-desktop.png) · [Móvil](docs/encuestas-mobile.png) |
| `#/resultados` | Solo encuestas publicadas, con porcentajes y barras | [Resultados](docs/resultados-desktop.png) |
| `#/admin` | Contraseña, estados, CRUD, apertura/cierre, publicación y JSON | [Panel](docs/admin-desktop.png) |
| Recortador | Arrastre, zoom, encuadre cuadrado, vista previa y resolución | [Recorte 1:1](docs/recortador.png) |

## Estructura

```text
.github/workflows/deploy.yml   Publicación automática
assets/img1.png               Referencia de colores; no se publica
assets/img2.png               Referencia de estilo; no se publica
data/encuestas.json            Catálogo inicial editable
docs/                         Capturas de las vistas
public/                       Favicon y .nojekyll
scripts/build.mjs             Build estático y configuración pública
scripts/server.mjs            Servidor local, sin backend de la aplicación
scripts/setup-ssh.mjs          Generación opcional de una clave local
src/background.js             Selección, optimización y vista previa del fondo
src/art/                      Ilustraciones de ejemplo en WebP
src/fonts/                    Peri Duelo y Figtree
src/app.js                    Vistas, eventos y panel
src/model.js                  Validación, estados, votos y persistencia
src/cropper.js                Recorte 1:1 con canvas
src/config.js                 Contraseña de demostración pública
src/styles.css                Paleta, botones y adaptación móvil
tests/                        Lógica y pruebas en navegador
index.html                    Entrada
```

## Comprobaciones

```powershell
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Las pruebas en navegador comprueban el acceso con Ctrl + I, la ampliación de imágenes, el cambio de fondo y su exportación, la subruta de Pages, el voto único tras recargar, la contraseña, el ciclo borrador/apertura/cierre/publicación, el recorte real con salida cuadrada, el fallo de cuota, la importación inválida, el escape de textos y la ausencia de desbordamientos en móvil. Además generan las capturas de `docs/`.

Para usar un Chromium ya instalado, define `PLAYWRIGHT_EXECUTABLE_PATH` con la ruta de su ejecutable antes de ejecutar `npm run test:e2e`.
