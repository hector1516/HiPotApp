# HiPotRoseources · paneles de instrumentos HiPotApp

> Integrado en HiPotApp: los módulos viven en `tauri/src/components/instruments/`
> y el mapeo de datos en `tauri/src/hardware/statusModels.ts`. Esta copia conserva
> el contrato y las decisiones del entregable original.

Dos módulos visuales con el mismo lenguaje para la app Tauri/React de pruebas HiPot:

1. **PLC S7-1200** — puente de E/S por DB100, vertical, con LEDs, terminales y riel Weidmüller.
2. **Hipot 3865** — probador de rigidez dieléctrica horizontal, con pantalla de resumen,
   indicador de alta tensión, terminales HV/RETURN y enlace serial.

Ambos son SVG propio, fondo transparente, sin imágenes raster, y se controlan por
atributos en la raíz y textos con `data-field`. Ningún dato ausente se inventa: `N/D`
en valores y `—` en secundarios.

## Archivos

| Archivo | Qué es |
|---|---|
| `plc-status.svg` | Maestro PLC, 1200 × 1400, IDs estables |
| `hipot-status.svg` | Maestro Hipot, 1600 × 900, IDs estables |
| `previews/plc-status-<estado>@2x.png` | 6 estados PLC, 2400 × 2800, alfa |
| `previews/hipot-status-<estado>@2x.png` | 9 estados Hipot, 3200 × 1800, alfa |
| `previews/legibility-420w.png` | PLC a 420 px de ancho |
| `previews/hipot-legibility-420w.png` | Hipot a 420 px de ancho |
| `mockups/mockup-*.png` | PLC en Live: 1920×1080, 1366×768, 1280×800 |
| `mockups/hipot-mockup-*.png` | Hipot + PLC juntos en Live, tres resoluciones |
| `tokens.json` | Colores, medidas, estados y movimiento. Claves PLC en la raíz, Hipot en `hipot` |
| `plc-status-motion.md` | Estados, animación y precedencia del PLC |
| `hipot-status-motion.md` | Estados, animación y regla de seguridad del HV |
| `PlcStatus.tsx` / `HipotStatus.tsx` | Componentes React tipados con Framer Motion |
| `tools/render.mjs` / `tools/render-hipot.mjs` | Exportan previews y mockups |

Los PNG de `previews/` y `mockups/` llevan **datos de ejemplo** (5.00 kV, 2.35 mA,
12.0 s) para mostrar la pieza en uso. Los SVG arrancan en `unknown` con `N/D`.

## Uso

```tsx
import PlcStatus from './HiPotRoseources/PlcStatus';
import HipotStatus from './HiPotRoseources/HipotStatus';

<div className="live-panels">
  <HipotStatus data={hipot} onOpenDetail={() => setHipotOpen(true)} />
  <PlcStatus data={plc} onOpenDetail={() => setPlcOpen(true)} />
</div>
```

```tsx
// Datos mínimos del Hipot; cualquier lectura puede ser null.
const hipot = {
  connection: 'online', port: 'COM3', baud: 38400, latency_ms: 21,
  model: '3865', serial: '3A9C-88F0', firmware: '1.24', calibration_date: '2025-11-04',
  test_state: 'DWELL', step_type: 'ACW', step_number: 1,
  voltage_kv: 5.0, current_ma: 2.35, current_ua: null, time_s: 8.4,
  hv_present: true, last_status_text: null, diag_code: null,
  last_update: '14:32:12', data_source: 'serial',
} as const;
```

Ambos componentes importan su SVG con `?raw` (Vite). Si el bundler no lo soporta:

```ts
declare module '*.svg?raw' {
  const content: string;
  export default content;
}
```

Los componentes inyectan el SVG una vez y escriben `data-field`, `data-state`,
`data-conn`, `data-diag`, `data-maint`, `data-hv` y la clase `.on` de cada salida.
**Una instancia por vista**: los IDs del SVG son estables y no deben duplicarse.

### Sin React

Copia el SVG; el CSS vive dentro del archivo. Controla los mismos atributos desde
Rust/Tauri o JS plano.

## Contratos

### PLC (`#plc-status`)

| Atributo | Valores |
|---|---|
| `data-state` | `offline` · `connecting` · `run` · `stop` · `startup` · `error` · `maintenance` · `unknown` |
| `data-diag` | `none` · `info` · `warning` · `error` |
| `data-maint` | `off` · `on` · `blink` |
| `[data-field]` | `model`, `role`, `connection-text`, `mode`, `cycle`, `cycle-range`, `diag-text`, `diag-code`, `count`, `diag-count`, `ip-rack-slot`, `last-update`, `firmware-serial`, `latency-source` |
| Salidas | `rect.dq-led[data-q="q0.0"…"q1.7"]`, clase `.on` |

### Hipot (`#hipot-status`)

| Atributo | Valores |
|---|---|
| `data-state` | `offline` · `connecting` · `ready` · `ramp` · `dwell` · `delay` · `pass` · `fail` · `abort` · `unknown` |
| `data-conn` | `online` · `offline` · `connecting` · `error` |
| `data-hv` | `off` · `on` (solo si `hv_present === true` y estado `ramp`/`dwell`/`delay`) |
| `[data-field]` | `model`, `connection-text`, `connection-value`, `state`, `voltage`, `current`, `time`, `screen-mode`, `screen-step`, `screen-state`, `screen-voltage`, `screen-current`, `screen-time`, `serial-fw`, `calibration`, `port-baud`, `update-source` |

IDs requeridos del Hipot: `hipot-body`, `hipot-front`, `screen`, `screen-content`,
`hv-lamp`, `test-lamp`, `serial-led`, `hv-terminal`, `return-terminal`, `labels-model`,
`labels-serial`, `chip-connection`, `chip-state`, `chip-voltage`, `chip-current`, `chip-time`.

## Decisiones de diseño

- **Mismo lenguaje en ambos paneles.** Chips blancos con barra de acento, cifras
  tabulares, navy/ácido/ámbar, un LED animado como máximo por estado.
- **S7-1200 genérico**: no se dibuja una CPU 1214C/1215C porque el modelo no está
  confirmado. El Hipot sí es 3865, con proporción real 2.44:1 (horizontal, no torre).
- **A1–A4 son Weidmüller externos** al PLC, bajo leyenda explícita.
- **Alta tensión con color y texto, no con efectos.** El terminal HV se ilumina rojo
  solo con `hv_present === true` durante `ramp`/`dwell`/`delay`; PASS, FAIL, ABORT,
  READY y UNKNOWN lo apagan también por CSS, aunque el dato llegue obsoleto.
- **Nada inventado.** `resistance_mohm` no se pinta: el 3865 no entrega IR. Si no hay
  lectura, `N/D`; si no hay puerto o serial, `—`.
- **Botones quietos.** TEST y RESET nunca se animan como pulsados por la app; solo se
  enciende la lámpara interna del TEST durante la prueba.
- **Tipografía de operador.** Mínimo 56 px en el SVG del Hipot (14,7 px a 420 px) y
  40 px en el del PLC (14 px a 420 px).

## Regenerar

```powershell
cd HiPotRoseources
node tools/render.mjs          # previews + mockups del PLC
node tools/render-hipot.mjs    # previews + mockups del Hipot (incluye ambos paneles)
```

Requiere Node 20+ y Playwright con Edge (`npx playwright install msedge` si falta).

## Verificación

- 420 px de ancho: PLC y Hipot legibles (`previews/*legibility-420w.png`).
- Hipot: 3200 × 1800 RGBA, sin raster; mínimo de fuente 56 px; sin IDs duplicados.
- PLC: 2400 × 2800 RGBA, sin raster; mínimo de fuente 40 px.
- PASS apaga HV; FAIL y ABORT no dejan HV encendido; offline y unknown sin PASS ni HV.
- Sin solapes: medido con `getBBox` contra los contenedores en `tools/render-hipot.mjs`.
- Los PNG 2x son la única salida raster; el SVG escala sin pérdida.

## Límites conocidos

- No sustituye el diagnóstico real de ninguno de los dos equipos.
- Solo tema claro; una variante oscura requiere duplicar los tokens de superficie.
- El panel trasero del Hipot (REMOTE, calibración, tierra) no se dibuja: el módulo
  prioriza el frente operativo. Está documentado como detalle secundario.
- Los previews usan datos de ejemplo; no son lecturas de planta.
