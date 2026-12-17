# Control Ropa: instalación

## 1. Google Sheets (datos)
1. Crea una hoja de cálculo nueva en Google Sheets.
2. Abre **Extensiones > Apps Script**, borra lo que haya y pega `Code.gs`.
3. Elige la función `instalar`, presiona **Ejecutar** y autoriza.
4. En **Configuración del proyecto > Propiedades del script** agrega dos propiedades:
   `CLAVE_ana` y `CLAVE_luis` (usa sus nombres), cada una con una clave larga y distinta.
5. **Implementar > Nueva implementación > Aplicación web**. Ejecutar como: **Yo**. Acceso: **Cualquier persona**.
6. Copia la URL que termina en `/exec`.

## 2. GitHub (página)
1. Crea un repositorio y sube **solo** `index.html`.
2. En **Settings > Pages**, publica desde la rama `main`, carpeta raíz.
3. Abre el enlace, pega la URL `/exec` y entra con tu usuario y clave.

## Seguridad
- Nunca escribas las claves en el código ni las subas a GitHub.
- No compartas la hoja de cálculo con nadie más que ustedes dos.
- La URL es accesible desde internet; la protegen las claves. Es una seguridad básica, sin límite de intentos.
- Respaldo: **Archivo > Hacer una copia** cada semana.

## Si cambias Code.gs
**Implementar > Administrar implementaciones > Editar > Nueva versión** (conserva la misma URL).
