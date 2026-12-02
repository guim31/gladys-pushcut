# Pushcut

Envíe sus notificaciones [Pushcut](https://www.pushcut.io/) y ejecute sus atajos de iOS desde Gladys: desde una escena, desde un botón del panel o desde el pulsador de una notificación.

> Developed without the hardware: feedback welcome. Desarrollada sin el hardware: sus comentarios son bienvenidos. Esta integración se escribió a partir de la API web oficial de Pushcut, sin cuenta Pushcut; solo se comprobó con el servicio real el rechazo de una clave incorrecta. Cuéntenos cómo le funciona en [GitHub](https://github.com/guim31/gladys-pushcut/issues).

## Qué obtiene

- **Un dispositivo por notificación Pushcut** definida en la aplicación, en la pestaña Descubrir, con un pulsador que la envía.
- La acción de escena **Enviar una notificación Pushcut**: una notificación de la aplicación, cuyo título, texto, entrada, enlace, imagen, sonido y dispositivos iOS de destino se pueden sustituir para este envío.
- La acción de escena **Ejecutar un atajo de Pushcut**: un atajo o una escena HomeKit en el servidor de automatización de Pushcut, con una entrada de texto opcional.
- El widget del panel **Pushcut**: estado de la cuenta, hasta tres botones de notificación y un botón **Ejecutar un atajo** que abre un formulario corto.

## Requisitos

- Gladys 5.2.0 o posterior, con acceso a Internet: todo pasa por la nube de Pushcut (`api.pushcut.io`).
- La aplicación Pushcut en un iPhone o un iPad, y una clave de API (pantalla Cuenta de la aplicación).
- Para ejecutar atajos: el **servidor de automatización** (Automation Server) de Pushcut en marcha en un dispositivo iOS, que requiere un plan de pago de Pushcut. Las notificaciones funcionan sin él.
- El uso de la API web sigue los planes y límites de su cuenta Pushcut.

## Configuración

1. En la aplicación Pushcut, abra **Cuenta** (Account) y cree o copie una **clave de API**.
2. En Gladys, péguela en **Clave de API** y guarde. El estado de conexión pasa a verde cuando Pushcut acepta la clave.
3. **Idioma de los textos de la integración** elige el idioma del nombre de los botones de envío, fijado al añadir las notificaciones (francés por defecto). Los mensajes de las acciones se muestran en el idioma de cada usuario de Gladys.
4. El botón **Comprobar la clave** muestra los dispositivos iOS y las notificaciones de la cuenta.

Defina primero sus notificaciones en la aplicación Pushcut (título, texto, sonido, acciones…): la integración las envía, no las crea.

## Las notificaciones en Gladys

Abra la pestaña **Descubrir**: cada notificación de la aplicación es un dispositivo llamado «Pushcut <nombre>». Añada las que quiera usar. Cada una tiene un pulsador que envía la notificación tal como la define la aplicación.

La API de Pushcut identifica una notificación por su nombre: renombrarla en la aplicación crea un nuevo dispositivo en Gladys, y el antiguo falla con «Pushcut no conoce este nombre».

## Escenas

**Enviar una notificación Pushcut**: elija la notificación entre los dispositivos añadidos. Todo campo vacío conserva lo que define la aplicación:

- **Título**, **Texto**: sustituyen los textos de la notificación; aceptan las variables de la escena.
- **Entrada de las acciones**: se pasa al atajo o a la acción lanzada desde la notificación.
- **Enlace abierto al tocar**: una dirección `http://` o `https://`.
- **Imagen**: la dirección de una imagen o el nombre de una imagen importada en Pushcut.
- **Sonido**: uno de los sonidos de Pushcut.
- **Solo estos dispositivos iOS**: nombres tal como los muestra Pushcut, separados por comas.

**Ejecutar un atajo de Pushcut**: un atajo o una escena HomeKit, por su nombre exacto, con un texto de entrada opcional. Con **Esperar el resultado**, Gladys espera hasta 20 segundos al servidor de automatización: la acción falla si el servidor está apagado o no responde a tiempo. Sin esta opción, Pushcut solo pone la solicitud en cola.

Cuando una acción falla, la escena muestra el motivo (clave rechazada, nombre desconocido, servidor apagado…) y continúa con sus siguientes acciones.

## Panel

Añada el widget **Pushcut**. Sus ajustes eligen hasta tres notificaciones mostradas como botones, y si se muestran el estado de la cuenta y el botón **Ejecutar un atajo**. Los botones llevan los nombres dados en Gladys. El formulario de **Ejecutar un atajo** pide qué ejecutar, su nombre y una entrada opcional.

## Límites

- Pushcut es un servicio en la nube: sin acceso a Internet, no se envía nada.
- La API de Pushcut no da la lista de los atajos: sus nombres se escriben a mano.
- Las acciones en línea (Pushcut que llama de vuelta a Gladys) no están disponibles.
- La integración comprueba la clave al arrancar, al guardar la configuración, al mostrar el widget (como máximo cada 10 minutos), en cada envío y cada 10 minutos mientras no se pueda contactar con Pushcut.

## Solución de problemas

- **Pushcut rechaza la clave de API**: cópiela de nuevo desde la pantalla Cuenta de la aplicación; una clave eliminada deja de funcionar de inmediato.
- **Pushcut no conoce este nombre**: la notificación se renombró o eliminó en la aplicación. Vuelva a buscar en la pestaña Descubrir y use el nuevo dispositivo.
- **El servidor de automatización de Pushcut no está en marcha**: abra Pushcut en el dispositivo iOS que hace de servidor y arranque el Automation Server.
- Registros: Integraciones → Pushcut → Registros. La clave nunca se escribe en ellos; `LOG_LEVEL=debug` muestra cada solicitud.

## Créditos

Sin relación con Pushcut. Pushcut es una marca de su propietario. Informe de problemas en [GitHub](https://github.com/guim31/gladys-pushcut/issues).
