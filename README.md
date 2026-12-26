# PERIPREMIOS

Una ceremonia de premios comunitarios con ilustraciones cuadradas, rotulación propia, bordes dorados y una paleta de rosa vibrante, dorado, blanco y naranja claro con tonos cobrizos. HTML, CSS y JavaScript sin dependencias de ejecución. Publicación automática en GitHub Pages.

**Web:** https://matrixh3o.github.io/PERIPREMIOS/

## Qué hace y dónde se guardan los datos

GitHub Pages sirve la web. Supabase guarda el catálogo, el fondo, las imágenes y los votos. Al guardar en el panel se actualiza la base de datos para toda la comunidad. No necesitas hacer un commit ni exportar archivos para abrir encuestas o publicar los resultados.

Las pestañas visibles consultan los cambios cada 15 segundos. Al regresar a la pestaña se actualizan los datos. Cuando se publica un resultado, la página abierta avisa y marca **Resultados**. Solo las encuestas publicadas muestran recuentos. No se envían mensajes fuera de la web.

El público vota sin cuenta. Cada navegador guarda un identificador aleatorio en `localStorage`. La base de datos acepta una sola papeleta por encuesta e identificador. Cambiar de navegador, borrar el almacenamiento o usar una sesión privada permite volver a votar. El recuento es común, pero no garantiza un voto por persona.

## Ejecutar en local

Requiere Node.js 22.9 o superior. Se recomienda Node.js 24 LTS.

```powershell
git clone https://github.com/matrixh3o/PERIPREMIOS.git
cd PERIPREMIOS
npm ci
npm run dev
```

Abre **http://127.0.0.1:4173/PERIPREMIOS/**. La configuración predeterminada conecta con el mismo proyecto de Supabase que la web publicada. **Las acciones manuales afectan a los datos reales**. Para trabajar sin conexión a Supabase, vacía ambas constantes de `src/connection.js` solo en tu copia de desarrollo y usa `npm run dev` con `data/encuestas.json`. Las pruebas automatizadas utilizan datos aislados.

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

Las rutas de recursos son relativas y la navegación utiliza hashes, así que se puede recargar `#/admin`, `#/encuestas` y `#/resultados` sin errores 404 en Pages. El build no publica scripts de desarrollo, pruebas, archivos `.env`, claves privadas ni imágenes de referencia.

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

## Configurar Supabase y el acceso al panel

El sitio ya apunta al proyecto PERIPREMIOS. Para montar una copia independiente sigue estos pasos.

1. Crea un proyecto de Supabase dedicado a la web. En [supabase/peripremios.sql](supabase/peripremios.sql) ajusta el correo de administración si procede. Ejecuta el archivo completo **una sola vez** en SQL Editor. Inicializa un catálogo vacío, protege las tablas y expone las funciones de lectura, voto y guardado.
2. En **Authentication → Users → Add user → Create new user** crea el usuario con el correo autorizado y una contraseña nueva. Para tu propio correo puedes usar **Auto Confirm User**. La cuenta del panel es independiente del acceso al dashboard de Supabase.
3. En [src/connection.js](src/connection.js) usa la URL del proyecto y su clave **publishable**. Nunca pongas una clave secreta, `service_role` ni la contraseña del usuario en GitHub. Consulta la [guía de claves de Supabase](https://supabase.com/docs/guides/api/api-keys).
4. Ejecuta [supabase/administradores.sql](supabase/administradores.sql) después del esquema principal. En **Edge Functions → Deploy a new function → Via Editor** publica [index.ts](supabase/functions/peri-create-admin/index.ts) con el nombre `peri-create-admin`. Usa las [variables del entorno de Supabase](https://supabase.com/docs/guides/functions/secrets). No copies claves de servidor en la web.
5. Publica la web. El servidor comprueba el correo confirmado antes de autorizar la edición. El atajo del panel solo abre el formulario. Para cerrar la sesión usa **Cerrar sesión**. Si caduca, vuelve a identificarte.

Para cambiar la contraseña inicia sesión, baja hasta **Encuestas compartidas** y pulsa **Cambiar contraseña**. Escribe dos veces la nueva contraseña de al menos 12 caracteres y pulsa **Guardar**. Consulta también la [documentación de Supabase Auth](https://supabase.com/docs/guides/auth/passwords).

## Añadir o retirar administradores

Entra con la cuenta propietaria y abre **Administradores → Añadir administrador** debajo de la sección del fondo. Solo la cuenta propietaria puede ver esta lista y gestionar permisos.

- **Cuenta nueva** pide el correo y una contraseña inicial de 12 a 72 caracteres. Verifica la dirección antes de pulsar **Dar acceso**. La función de Supabase [crea la cuenta confirmada](https://supabase.com/docs/reference/javascript/auth-admin-createuser) sin enviar correo. Entrega la contraseña de forma privada y pide a la persona que la cambie al entrar. El panel no permite consultarla después.
- **Cuenta existente** concede acceso a una cuenta confirmada del proyecto usando su correo. No cambia la contraseña.
- **Retirar acceso** quita el permiso del panel y conserva la cuenta de Supabase y las encuestas. La base de datos comprueba los permisos en cada operación, incluso si la sesión sigue abierta.

Los administradores pueden crear, editar y eliminar encuestas, publicar resultados, importar borradores, exportar el catálogo y cambiar el fondo. Las cuentas del panel no tienen acceso al dashboard de Supabase por ser administradoras de PERIPREMIOS.

## Crear y gestionar encuestas

1. Pulsa **Ctrl + I** en la web. En móvil puedes abrir directamente [el panel](https://matrixh3o.github.io/PERIPREMIOS/#/admin).
2. Introduce el correo autorizado y tu contraseña de Supabase Auth.
3. Pulsa **Nueva encuesta**.
4. Escribe el título y, si quieres, la descripción. Elige **Comunidad** o **Contenido**, el color y la fecha límite opcional. Las fechas del formulario se introducen en tu hora local y se guardan en ISO UTC.
5. Añade entre **2 y 12 opciones**, cada una con texto, imagen o ambos.
6. Pulsa **Guardar borrador**. Los borradores solo aparecen en el panel.
7. Pulsa **Abrir** para permitir votar.
8. Pulsa **Cerrar** para terminar manualmente, o espera a la fecha límite. La interfaz reevalúa las fechas cada 15 segundos y cada acción comprueba de nuevo el estado.
9. Solo en una encuesta cerrada aparecerá **Publicar resultados**. Tras confirmar, se muestra el gráfico en `#/resultados`.

Puedes reabrir una encuesta cerrada mientras no hayas publicado sus resultados y su fecha límite permita votar. Una encuesta publicada conserva ese estado. Puedes editar los textos y las imágenes. Si ya hay votos, no se añaden ni eliminan opciones para evitar invalidar el recuento. Eliminar una encuesta exige confirmación.

El catálogo compartido empieza vacío. Puedes recuperar tus categorías anteriores desde el panel. Los ejemplos y los votos ficticios de `data/encuestas.json` quedan fuera del recuento real.

## Cambiar el fondo de la página

1. Pulsa **Ctrl + I**, inicia sesión y baja a **Fondo de la página**.
2. Pulsa **Subir imagen** o **Cambiar imagen** y selecciona un JPG, PNG o WebP de hasta 12 MB.
3. Revisa el encuadre y pulsa **Aplicar fondo**. La imagen se centra y cubre la pantalla, así que los bordes pueden variar según el dispositivo. Conserva la proporción original, sin el recorte cuadrado que se aplica a los nominados.
4. Para volver al diseño anterior, pulsa **Restaurar puntos**.

El fondo se guarda en Supabase y aparece en las dos secciones para todos los visitantes.

## Subir y recortar imágenes 1:1

1. En una opción del formulario pulsa **Imagen** o **Cambiar**.
2. Selecciona un PNG, JPG o WebP de hasta 12 MB y menos de 60 megapíxeles.
3. Se abre el recortador dentro de la página. Arrastra la imagen dentro del cuadrado; también puedes moverla con las flechas del teclado.
4. Ajusta el **Zoom** con el deslizador, la rueda del ratón o las teclas `+` y `-`.
5. Ajusta **Tamaño del encuadre**: el marco crece o disminuye sin perder nunca la relación 1:1.
6. Comprueba la vista previa cuadrada y elige salida de **512 × 512** o **256 × 256** para ahorrar espacio.
7. Pulsa **Aplicar recorte** y después **Guardar cambios** o **Guardar borrador**. **Cancelar** conserva la imagen anterior.

El recortador centra inicialmente la imagen y limita el movimiento para evitar bordes vacíos. La salida es WebP en base64 dentro del catálogo compartido. Se mantienen los cuadrados con `aspect-ratio: 1 / 1` y `object-fit: cover`. El catálogo admite hasta 100 encuestas y unos 8 millones de caracteres incluyendo las imágenes. Usa 256 × 256 para reducir el tamaño.

## Exportar e importar el catálogo

- **Recuperar encuestas locales** aparece si el navegador conserva una copia de la versión anterior. Úsalo desde el mismo navegador y dirección web en que editaste las encuestas. Recupera el fondo si aún no hay uno compartido.
- **Importar JSON** permite hacer lo mismo desde un archivo. Solo añade las encuestas con identificadores nuevos. Se guardan como borradores sin votos. Revísalas y pulsa **Abrir** cuando quieras iniciar la votación.
- **Exportar JSON** descarga las encuestas, imágenes y recuentos publicados. No es una copia de seguridad de las papeletas ni de las cuentas.
- Los votos de la versión anterior quedaron repartidos entre los dispositivos. No se pueden sumar automáticamente.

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
| `#/encuestas` | Dos secciones, imágenes ampliables, búsqueda, filtros y voto sin cuenta | [Escritorio](docs/encuestas-desktop.png) · [Móvil](docs/encuestas-mobile.png) |
| `#/resultados` | Solo encuestas publicadas, con porcentajes y barras | [Resultados](docs/resultados-desktop.png) |
| `#/admin` | Correo y contraseña, estados, CRUD, apertura/cierre, publicación y JSON | [Panel](docs/admin-desktop.png) |
| Recortador | Arrastre, zoom, encuadre cuadrado, vista previa y resolución | [Recorte 1:1](docs/recortador.png) |

## Estructura

```text
.github/workflows/deploy.yml   Publicación automática
assets/img1.png               Referencia de colores; no se publica
assets/img2.png               Referencia de estilo; no se publica
data/encuestas.json            Ejemplos para pruebas e importación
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
src/config.js                 Acceso de desarrollo sin conexión
src/connection.js             URL y clave publicable
src/shared.js                 Sesión, sincronización y votos
supabase/peripremios.sql      Tablas privadas, permisos y funciones
supabase/administradores.sql  Permisos del equipo
supabase/functions/           Alta de cuentas desde el panel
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

La prueba de base de datos ejecuta el SQL real en PostgreSQL temporal con PGlite. Comprueba los permisos, el bloqueo de votos duplicados y la publicación de recuentos. La prueba compartida simula las sesiones y conecta tres navegadores aislados a esa misma base temporal.

Las pruebas en navegador comprueban el acceso con Ctrl + I, la ampliación de imágenes, el cambio de fondo y su exportación, la subruta de Pages, el voto único tras recargar, la contraseña, el ciclo borrador/apertura/cierre/publicación, el recorte real con salida cuadrada, el fallo de cuota, la importación inválida, el escape de textos y la ausencia de desbordamientos en móvil. Además generan las capturas de `docs/`.

Para usar un Chromium ya instalado, define `PLAYWRIGHT_EXECUTABLE_PATH` con la ruta de su ejecutable antes de ejecutar `npm run test:e2e`.
