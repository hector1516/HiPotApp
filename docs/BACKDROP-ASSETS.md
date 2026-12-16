# Assets de fondo (backdrops) — HiPotApp

> Especificación real de las imágenes usadas por `DeviceBackdrop` como capa
> visual detrás del contenido de `STATION`. Los valores, PASS/FAIL y el tiempo
> se dibujan encima como HTML; la imagen solo aporta escena, máquina,
> iluminación y textura.

## Regla principal

No poner números, texto, PASS/FAIL, marcas ni valores dentro de la imagen.
Todo eso se dibuja encima como HTML.

## Origen de los assets

Copiados de `D:\OpenCodeProyects\HiPotBackRespurces` a `tauri/public/backdrops/`:

- `sin-fondo\IMG_1590.png` — fondo estático idle (sin energía)
- `animados\IMG_1601.gif` … `IMG_1607.gif` — barrido azul neón (equipo energizado)
- `animados\IMG_1608.gif` — humo (estado FAIL)
- `animados\IMG_1609.gif` — destellos (estado PASS)
- `animados\IMG_1610.gif` — velo oscuro + parpadeo + desaturación (E-stop / sin energía)
- `sin-fondo\IMG_1610.png` — versión estática del E-stop (fallback para `prefers-reduced-motion`)

## Mapeo estado → asset

| Estado de la app | Asset | Origen | Notas |
|---|---|---|---|
| `IDLE` / `LOADED` | `IMG_1590.png` | `sin-fondo/` | Estático, opacidad ~0.24 |
| Equipo energizado (prueba eléctrica) | `IMG_1601–1607.gif` | `animados/` | GIF animado, rotan según la prueba en curso |
| `HIPOT` | `IMG_1607.gif` | `animados/` | Parte de la rotación 1601–1607 |
| `PASS` | `IMG_1609.gif` | `animados/` | Destellos, opacidad ~0.24 |
| `FAIL` | `IMG_1608.gif` | `animados/` | Humo, opacidad ~0.24 |
| `E-STOP` | `IMG_1610.gif` | `animados/` | Velo oscuro, full-screen, opacidad ~0.85 |
| `E-STOP` (reduced motion) | `IMG_1610.png` | `sin-fondo/` | Estático |

## Peso

- 10 GIF animados: ≈ 49 MB totales (4.4–5.7 MB cada uno)
- 2 PNG estáticos: ≈ 1.7 MB
- Total en `tauri/public/backdrops/`: ≈ 51 MB

## Integración en `DeviceBackdrop`

- `position: fixed`, `inset: 0`, `z-index: 0`, `object-fit: cover`, `pointer-events: none`
- Opacidad 0.18–0.24 para estados normales; 0.85 para E-stop
- Crossfade de 350 ms al cambiar de estado
- Solo se precarga el asset activo
- `prefers-reduced-motion: reduce` → muestra PNG estático de `sin-fondo/`, oculta GIFs

## Nota sobre `docs/HERO-ASSETS.md`

Ese documento nombra assets `hero-*.webp` que **no existen**. Los assets reales son los `IMG_16xx` de `HiPotBackRespurces` listados arriba. `HERO-ASSETS.md` está desactualizado respecto a lo implementado; este archivo (`BACKDROP-ASSETS.md`) es la fuente de verdad.
