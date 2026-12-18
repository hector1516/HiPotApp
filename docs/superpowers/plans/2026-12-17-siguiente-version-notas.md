# Notas — siguiente versión (pendiente de implementar)

Origen: petición del usuario, 2026-12-17. No implementar hasta orden expresa.

## Requisitos

1. **Menú/dock centrado y auto-oculto**: se oculta igual que el banner superior.
2. **Modo automático más limpio**: quitar banners de estado de fase; solo pantalla principal como el demo (`docs/ui-demo.html`).
3. **Escáner con Enter**: el escáner debe enviar Enter y la app detectarlo para pasar al siguiente paso al escanear.
4. **Batch = código de barras del operador**: quitar "Lote"; el batch es un código numérico del operador; al escanear ese código ya empieza la prueba.
5. **Interfaz más limpia** en general.
6. **Banner superior con estados reales**: HiPot, PLC y SQL no siempre verdes; debe verificar el estado actual.
7. **Letras un poco más grandes**.
8. **Fondo un poco menos oscuro** (disminuir obscurecimiento).

9. **Configuración**: mejorar interfaz y legibilidad de las pantallas de configuración.
10. **Pantalla de configuración del escáner Zebra DS3678** (nueva):
    - Pantalla dentro de Configuración para configurar el escáner USB Zebra.
    - Pasos claros con los códigos de barras de configuración necesarios para el modelo DS3678.
    - Configurar el escáner para que, después de escanear un código de barras, envíe Enter (suffijo Enter/CR) para continuar automáticamente con el proceso.
    - Permitir reconfigurar desde esa pantalla si se cambia algo (códigos de barras de configuración visibles/imprimibles desde la app).

11. **Animaciones más suaves** en toda la app.
12. **Seguridad de medida**: antes de medir un dispositivo, apagar todos los dispositivos (salidas) para evitar que una salida dejada encendida de otro dispositivo cause mediciones incorrectas.
13. **Botones del modo Manual**: animación de presión tipo llenado de líquido al mantener presionado; al llenarse se activa el dispositivo y se vacía según el tiempo restante.
14. **Fondos blancos**: cambiar las partes de fondo blanco por colores coherentes con el tema actual, excepto la parte de la etiqueta Zebra.
15. **Campo de escaneo de número de serie**: hacerlo más grande para mejor visualización.
16. **Navegación en Configuración**: al hacer click en sub-menús de cada categoría (ej. PLC → calibración) debe ubicarse en esa sección de calibración (y así con todas las categorías/configuraciones); actualmente el click no hace nada.
17. **Recetas**: el botón Editar no funciona; se debe poder editar recetas.

## Estado
- Implementado en `main` (sin tag ni release): ver `docs/superpowers/plans/2026-12-18-v1.5.3-implementacion.md` (6 pasos, todos marcados) y `docs/superpowers/specs/2026-12-17-siguiente-version-design.md`.
- Verificación: `npm test` 12/12, `npm run build` OK, `cargo check` exit 0, `cargo test` 59/59; capturas visuales con mock Tauri (Home, Manual, Configuración, Zebra, banner).
- Pendiente de orden expresa del usuario: bump de versión, tag, release e instalador firmado.
- Release actual v1.5.2 ya publicado y verificado; estos cambios van en la siguiente versión.
