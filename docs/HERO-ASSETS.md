# Assets del hero full bleed

> Especificación para las imágenes del `STATION` (pantalla principal).
> La imagen es la capa visual; los valores, PASS/FAIL y el tiempo siguen siendo
> HTML para poder actualizarlos en tiempo real.

## Regla principal

No poner números, texto, PASS/FAIL, marcas ni valores dentro de la imagen.
Todo eso se dibuja encima como HTML. La imagen solo aporta la escena, la
máquina, la iluminación y la textura.

## Estados visuales

| Estado de la app | Asset | Contenido |
|---|---|---|
| `IDLE` | `hero-idle.webp` | Estación apagada, ambiente lento, sin alta tensión |
| `LOADED` | `hero-idle.webp` | Igual, pero con overlay de receta/serie |
| `HIPOT_RAMP` | `hero-hipot.webp` | Hipot encendido, rampa, brillo naranja |
| `HIPOT_DWELL` | `hero-hipot.webp` | Hipot en dwell, pulso estable |
| `HIPOT_PASS` | `hero-hipot.webp` + tinte verde | PASS |
| `HIPOT_FAIL` | `hero-hipot.webp` + tinte rojo | FAIL |
| `ELECTRICAL` | `hero-electrical.webp` | PLC/consumo, líneas de corriente |
| `RESULT_GOOD` | `hero-result-good.webp` | Cierre verde, unidad aprobada |
| `RESULT_BAD` | `hero-result-bad.webp` | Cierre rojo, unidad rechazada |

Se pueden reutilizar las mismas imágenes con tinte CSS para PASS/FAIL; no es
obligatorio generar una imagen por cada color.

## Tamaño y formato

- Relación: `16:9`.
- Resolución recomendada: `1920 × 1080`.
- Alternativa: `2560 × 1440`.
- Formato: WebP con transparencia o fondo oscuro.
- Peso objetivo: menos de 1.5 MB por imagen.
- Sin texto, sin números, sin logo.
- Fondo compatible con el tema oscuro.
- Centro limpio: al menos 45% del área central sin detalles importantes.
- Evitar bordes con información crítica: la UI puede recortar.
- Evitar imágenes con marcas de agua externas.

## Composición

```
┌────────────────────────────────────────────┐
│  ambiente / máquina a la izquierda         │
│                                            │
│            ZONA CENTRAL LIMPIA             │
│         (valores Hipot en HTML)            │
│                                            │
│  cables / iluminación / máquina derecha    │
└────────────────────────────────────────────┘
```

La zona central debe permitir leer:

- `1.50 kV`
- `4.216 mA`
- `PASS` / `FAIL`
- tiempo en reversa

## Animación

Preferencia:

1. Imagen base + capas CSS:
   - brillo;
   - pulso;
   - líneas de corriente;
   - partículas;
   - scanline;
   - viñeta.
2. Si se requiere movimiento interno complejo:
   - secuencia de 3 a 6 WebP;
   - o sprite sheet;
   - reproducir solo en el estado correspondiente.

No usar GIF pesado.

## Transiciones

- `idle → hipot`: crossfade de 350–500 ms.
- `hipot → electrical`: crossfade de 350 ms.
- `electrical → result`: crossfade + pulso de color.
- `PASS`: verde; sin destello agresivo.
- `FAIL`: rojo; sin animación epiléptica.
- Respetar `prefers-reduced-motion`.

## Qué evitar

- No poner valores o textos en la imagen.
- No usar fondos blancos que rompan el contraste.
- No tapar la zona central con tubos, cables o brillos.
- No usar animaciones rápidas o intermitentes.
- No incluir marcas de terceros.
- No generar una imagen distinta por cada componente; el nombre del componente
  va como overlay.

## Overlay HTML

Sobre la imagen se dibuja:

- estado;
- voltaje;
- corriente;
- tiempo;
- receta;
- serie;
- lote;
- resultado PASS/FAIL;
- iconos discretos.

## Nombres sugeridos

```text
hero-idle.webp
hero-hipot.webp
hero-electrical.webp
hero-result-good.webp
hero-result-bad.webp
```

## Si se generan con IA

Prompt base:

> Industrial electrical test station, dark navy environment, HiPot tester
> machine, clean central negative space for UI values, cinematic rim light,
> orange accents, green/red status light, no text, no numbers, no logos,
> 16:9, high detail, realistic industrial illustration, centered composition,
> empty middle area.

Variantes:

- idle: softer light, machine off, calm.
- hipot: high-voltage glow, cables, orange rim light.
- electrical: energized panel, subtle current lines, cool blue/orange contrast.
- result good/bad: same base with green/red atmospheric light.

## Integración futura

- Precargar las imágenes al iniciar.
- Cambiar por estado con crossfade.
- Mantener los valores en HTML.
- No bloquear la UI mientras carga.
- Si una imagen falta, usar el fondo oscuro actual como fallback.
- En `prefers-reduced-motion`, mostrar imagen estática.
