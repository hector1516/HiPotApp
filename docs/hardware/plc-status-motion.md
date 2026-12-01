# plc-status · movimiento y estados

Motor: CSS dentro de `plc-status.svg`. La app solo cambia atributos en la raíz
(`data-state`, `data-diag`, `data-maint`) y clases `.on` en los bornes de salida.
No hay JavaScript de animación propio, y `prefers-reduced-motion` apaga el movimiento.

- Easing de marca: `cubic-bezier(.22, 1, .36, 1)`
- Ciclo base: 1.5 – 2.4 s
- Regla: nunca animar todo el PLC. Como máximo un LED y el puerto.

## Tabla estado → LED → color → animación → texto

| `data-state` | LED RUN/STOP | LED ERROR | LED MAINT | Ethernet | Animación | Chip / texto |
|---|---|---|---|---|---|---|
| `offline` | gris `#6b7a89` | gris | gris | gris + puerto con contorno rojo `#991b1b` (fuera del filtro de desaturación) | ninguna. PLC al 72 % de saturación | `SIN CONEXIÓN`, punto rojo `#991b1b` |
| `connecting` | gris | gris | gris | LED de actividad ámbar, pulso lento 1.8 s | `eth-slow`: opacidad .15 → 1 | `CONECTANDO`, punto azul `#1e40af` |
| `run` | verde `#2f9e5f`, halo al 30 % | gris | gris (o según `data-maint`) | enlace azul `#1e40af`, actividad ámbar intermitente 2 s | halo 2.4 s (opacidad .55 → 1); bus DB100 con flujo discontinuo 3 s | `EN LÍNEA`, chip MODO `RUN` verde `#166534` |
| `stop` | ámbar `#c07d10`, halo 24 % | gris | gris | enlace azul | sin pulso | `EN LÍNEA`, chip MODO `STOP` ámbar `#92400e` |
| `startup` | alterna verde/ámbar cada 1.2 s | gris | gris | enlace azul | `startup-core` en `steps(1,end)`, 2.4 s | `EN LÍNEA`, chip MODO `STARTUP` |
| `error` | ámbar `#c07d10` tenue | rojo `#b72020`, halo 30 % | gris | enlace azul | `pulse-error` 1.5 s: dos destellos cortos y silencio | `EN LÍNEA`, chip MODO rojo `#991b1b`, chip DIAG con barra roja |
| `maintenance` | ámbar tenue | gris | ámbar `#c07d10`, halo 28 % | enlace azul | halo 2.2 s lento | `EN LÍNEA`, chip MODO ámbar, chip MAINT |
| `unknown` | gris | gris | gris | azul solo si hay enlace, actividad solo si hay dato | ninguna | `SIN DATO`, chips `N/D` |

## Anulación por dato

| Atributo | Efecto |
|---|---|
| `data-maint="on"` | LED MAINT ámbar fijo, sin importar el estado base |
| `data-maint="blink"` | LED MAINT ámbar con pulso 2.2 s |
| `data-diag="info" \| "warning" \| "error"` | barra del chip DIAGNÓSTICO en `#1e40af`, `#92400e`, `#991b1b` |
| `rect.dq-led.on` | borne de salida en ámbar `#d0911f`. Solo si el bit viene de DB100; nunca inventado |

## Reglas de precedencia al elegir `data-state`

1. `connection = offline` → `offline`
2. `connection = connecting` → `connecting`
3. `connection = error` → `error`
4. `cpu_mode = RUN` con `led_error` encendido o `diag_severity = error` → `error`
5. `cpu_mode = RUN` → `run`
6. `cpu_mode = STOP` → `stop` (si hay error activo → `error`)
7. `cpu_mode = STARTUP` → `startup`
8. `cpu_mode = ERROR` → `error`
9. `led_maint` encendido y CPU en RUN → `maintenance`
10. cualquier otro caso → `unknown` (sin LEDs verdes)

## Movimiento reducido

```css
@media (prefers-reduced-motion: reduce){
  #plc-status *{ animation:none !important; transition:none !important }
  #plc-status[data-state="startup"] #led-run .led-core{ fill:#2f9e5f }
}
```

Con movimiento reducido el estado se sigue distinguiendo por color fijo + texto del chip.
`startup` queda en verde fijo porque el parpadeo es la única señal de ese estado.

## Duraciones

| Animación | Duración | Easing |
|---|---|---|
| `pulse-soft` (RUN, MAINT) | 2400 ms / 2200 ms | cubic-bezier(.22,1,.36,1) |
| `pulse-error` | 1500 ms | cubic-bezier(.22,1,.36,1) |
| `eth-act` | 2000 ms | `steps(1,end)` |
| `eth-slow` | 1800 ms | cubic-bezier(.22,1,.36,1) |
| `startup-core` / `startup-halo` | 2400 ms | `steps(1,end)` |
| `dashflow` (bus DB100) | 3000 ms | linear |
| hover / focus del PLC | 180 ms | ease |

## Interacción

- `#plc-hit` es el área táctil completa del PLC (foco con `tabindex="0"`, rol `button`).
- `:hover` y `:focus-visible` muestran un anillo punteado ámbar; sin escala ni sombra.
- `:active` desplaza 1 px: respuesta de pulsación, no animación decorativa.
- Área táctil mínima a 420 px de ancho ≈ 308 × 240 px, muy por encima de 44 × 44.
