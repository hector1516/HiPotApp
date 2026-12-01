# hipot-status · movimiento y estados

Motor: CSS dentro de `hipot-status.svg`. La app solo cambia tres atributos en la raíz
(`data-state`, `data-conn`, `data-hv`) y los textos con `data-field`.
No hay JavaScript de animación ni simulación de comandos seriales.

- Easing: `cubic-bezier(.22, 1, .36, 1)`
- Ciclo base: 1.5 – 2.4 s
- Regla: un solo elemento animado por estado. Nunca animar botones TEST/RESET.
- La app controla por serial (38400 8N1); el panel no "pulsa" controles físicos.

## Tabla estado → color → animación → texto → dato

| `data-state` | Pantalla | Lámpara TEST | HV (terminal + lámpara) | Animación | Texto | Dato que la origina |
|---|---|---|---|---|---|---|
| `offline` | `OFFLINE` gris | apagada | apagado | ninguna. Equipo al 78 % de saturación | `SIN CONEXIÓN`, chips `N/D` | `connection = offline` |
| `connecting` | `ENLACE` gris | apagada | apagado | halo del LED serial, 1.8 s | `CONECTANDO` | `connection = connecting` |
| `ready` | `READY` azul claro | apagada | apagado | ninguna | chip ESTADO `READY`, `ACW` | `test_state = READY \| IDLE` |
| `ramp` | `RAMP` ámbar | tenue | **rojo con pulso 1.8 s** | `hv-pulse` en halo y lámpara | voltaje actual subiendo por dato | `test_state = RAMP` + `hv_present = true` |
| `dwell` | `DWELL` ámbar | encendida suave | **rojo fijo** | ninguna (brillo estable) | V, I y t actuales | `test_state = DWELL` + `hv_present = true` |
| `delay` | `DELAY` ámbar | encendida suave | **rojo fijo** | ninguna | V, I y t actuales | `test_state = DELAY` + `hv_present = true` |
| `pass` | `PASS` verde | apagada | **apagado** | destello verde único, 2.4 s, una iteración | V, I, t del último paso | `test_state = PASS` |
| `fail` | `FAIL` rojo | apagada | **apagado** | latido rojo corto cada 1.5 s (marco de pantalla) | V, I, t del último paso | `test_state = FAIL \| ERROR` |
| `abort` | `ABORT` ámbar | apagada | **apagado** | marco ámbar fijo | `ABORT` | `test_state = ABORT` |
| `unknown` | `N/D` gris | apagada | **apagado** | ninguna | todo `N/D` | sin dato o `test_state = UNKNOWN` |

## Regla de seguridad de la alta tensión

`data-hv="on"` se escribe **solo** si `hv_present === true` y el estado es `ramp`, `dwell` o `delay`.
Además el SVG apaga el HV por CSS en `pass`, `fail`, `abort`, `ready`, `idle` y `unknown`:

```css
#hipot-status[data-state="pass"] #hv-terminal .hv-glow,
#hipot-status[data-state="pass"] #hv-lamp .lamp-glow,
/* … fail, abort, ready, unknown */
{ opacity: 0 }
```

Así un `hv_present` obsoleto no deja el terminal rojo tras un PASS, un FAIL o un ABORT.

## Reglas de datos

- Sin lectura → `N/D` en voltaje, corriente, tiempo y estado; `—` en puerto, fecha de
  calibración, serial y firmware. Nunca `0`.
- `corriente`: usa `current_ma`; si falta, `current_ua` con unidad `µA`.
- `resistance_mohm` **no se muestra**: el 3865 no entrega resistencia de aislamiento.
  El campo existe para un futuro 3870; el panel no lo pinta.
- Offline fuerza `N/D` en todo valor y la pantalla dice `OFFLINE`.

## Duraciones

| Animación | Duración | Iteración | Easing |
|---|---|---|---|
| `hv-pulse` (RAMP) | 1800 ms | infinita | cubic-bezier(.22,1,.36,1) |
| `pass-bloom` (PASS) | 2400 ms | 1 | cubic-bezier(.22,1,.36,1) |
| `fail-pulse` (FAIL) | 1500 ms | infinita, dos destellos cortos | cubic-bezier(.22,1,.36,1) |
| `pulse-soft` (LED serial en CONNECTING) | 1800 ms | infinita | cubic-bezier(.22,1,.36,1) |

## Movimiento reducido

```css
@media (prefers-reduced-motion: reduce){
  #hipot-status *{ animation:none !important; transition:none !important }
  #pass-flash{ opacity:0 }
  #fail-pulse{ opacity:.45 }
  #hipot-status[data-hv="on"] #hv-lamp .lamp-glow{ opacity:.6 }
  #hipot-status[data-hv="on"] #hv-terminal .hv-glow{ opacity:.8 }
}
```

El estado sigue siendo inequívoco: color + palabra en pantalla + chip ESTADO.

## Lámpara TEST

La lámpara interna del botón TEST se enciende solo en `ramp`, `dwell` y `delay`:
es cuando el instrumento está ejecutando una prueba con continuidad dentro de límites.
No se enciende en `ready` ni en `unknown` porque el dato de continuidad no existe en el contrato.
Los botones nunca se animan como si la app los presionara.

## Interacción

El SVG es informativo: no tiene áreas de toque propias. El detalle de diagnóstico se abre
desde la tarjeta que lo contiene. Si se necesita, se puede envolver el SVG en un botón
con foco visible; el SVG no incluye estados hover para no sugerir controles falsos.
