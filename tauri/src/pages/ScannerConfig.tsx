/* Zebra DS3678 — configuración del escáner USB.
   Los códigos de barras son los del fabricante (PRG oficial DS36X8, códigos
   de parámetro Zebra): Code 128 con FNC3 al inicio y el código de parámetro
   como texto. Se verificaron contra los códigos oficiales del PRG. */

import React, { useEffect, useRef, useState } from 'react';

import './scanner-config.css';

/* ------------------------------------------------------------------ */
/* Code 128 — generador propio, sin dependencias.                     */
/* ------------------------------------------------------------------ */

/* Patrones de anchos (barras y espacios) del Code 128, valores 0..106.
   Cada patrón son 6 dígitos: barras y espacios alternando desde barra. */
const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

const CODE128_START_B = 104;
const CODE128_STOP = 106;
/** FNC3 en Code 128 (obligatorio al inicio de los códigos de parámetro Zebra). */
const CODE128_FNC3 = 96;

/** Valor de un carácter ASCII en el modo Code 128 B (32..126 → 0..94). */
const code128BValue = (char: string) => {
  const code = char.charCodeAt(0);
  if (code < 32 || code > 126) throw new Error(`Carácter fuera de Code 128 B: ${char}`);
  return code - 32;
};

/** Secuencia de anchos de módulos (1..4) de un símbolo Code 128 B con checksum. */
function buildCode128Modules(dataValues: number[]): number[] {
  let checksum = CODE128_START_B;
  dataValues.forEach((value, index) => { checksum += value * (index + 1); });
  checksum %= 103;
  const codes = [CODE128_START_B, ...dataValues, checksum, CODE128_STOP];
  const modules: number[] = [];
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    if (!pattern) throw new Error(`Patrón Code 128 desconocido: ${code}`);
    for (const digit of pattern) modules.push(Number(digit));
  }
  return modules;
}

/** Code 128 B normal (sin FNC3): para un texto de prueba legible. */
export function plainCode128Modules(text: string): number[] {
  return buildCode128Modules(Array.from(text).map(code128BValue));
}

/**
 * Código de parámetro Zebra: Code 128 B con FNC3 inicial y el payload
 * (p. ej. `A7` para el dígito 7 del Appendix H, `SXUAH20003` para USB HID
 * Keyboard, `20C1001` para <DATA> <SUFFIX 1>).
 */
export function zebraParameterModules(payload: string): number[] {
  return buildCode128Modules([CODE128_FNC3, ...Array.from(payload).map(code128BValue)]);
}

/* ------------------------------------------------------------------ */
/* Render SVG                                                          */
/* ------------------------------------------------------------------ */

function BarcodeSvg({
  modules,
  height = 88,
  quiet = 14,
  moduleWidth = 2,
  label,
}: {
  modules: number[];
  height?: number;
  quiet?: number;
  moduleWidth?: number;
  label?: string;
}) {
  const bodyWidth = modules.reduce((sum, value) => sum + value, 0) * moduleWidth;
  const width = bodyWidth + quiet * 2 * moduleWidth;
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = quiet * moduleWidth;
  modules.forEach((moduleCount, index) => {
    const size = moduleCount * moduleWidth;
    // Las posiciones pares son barras (el patrón empieza con barra).
    if (index % 2 === 0) bars.push({ x: cursor, w: size });
    cursor += size;
  });
  return (
    <svg
      className="zebra-barcode-svg"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={label ? `Código de barras ${label}` : 'Código de barras'}
    >
      <rect x="0" y="0" width={width} height={height} fill="#ffffff" />
      {bars.map((bar, index) => (
        <rect key={index} x={bar.x} y="0" width={bar.w} height={height} fill="#000000" />
      ))}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Códigos Zebra verificados                                           */
/* ------------------------------------------------------------------ */

type CodeDef = {
  key: string;
  label: string;
  payload: string;
  hint?: string;
  page: string;
};

const CODES: Record<string, CodeDef> = {
  usbHid: {
    key: 'usbHid',
    label: 'USB HID Keyboard',
    payload: 'SXUAH20003',
    hint: 'Tipo de dispositivo USB: el escáner se comporta como teclado USB.',
    page: 'PRG cap. 8 · USB Device Type',
  },
  enterKey: {
    key: 'enterKey',
    label: 'Add Enter Key (Carriage Return/Line Feed)',
    payload: 'N6S06201007S0680100DB0EB01',
    hint: 'Agrega Enter (CR + LF) después de cada lectura. Un solo código.',
    page: 'PRG 6-41 · Enter Key',
  },
  formatSuffix1: {
    key: 'formatSuffix1',
    label: 'Scan Data Transmission Format · <DATA> <SUFFIX 1>',
    payload: '20C1001',
    hint: 'Formato de envío: datos + sufijo 1 (valor 1).',
    page: 'PRG 6-43 · Parameter #235',
  },
  suffix1: {
    key: 'suffix1',
    label: 'Scan Suffix 1',
    payload: '50C0006',
    hint: 'Selecciona el sufijo 1 para programar su valor (paso previo a los 4 dígitos).',
    page: 'PRG 6-44 · Parameter #98',
  },
  cancelNumeric: {
    key: 'cancelNumeric',
    label: 'Cancel (valores numéricos)',
    payload: 'A-',
    hint: 'Cancela la captura de un valor de sufijo si se equivocó en un dígito.',
    page: 'Appendix H · pág. H-2',
  },
  cancelDataFormat: {
    key: 'cancelDataFormat',
    label: 'Data Format Cancel',
    payload: '6Q',
    hint: 'Cancela el cambio de formato de datos.',
    page: 'PRG 6-44',
  },
  restoreDefaults: {
    key: 'restoreDefaults',
    label: 'Restore Defaults',
    payload: '91',
    hint: 'Restaura los valores por defecto (revierte cambios previos).',
    page: 'PRG · Default Parameters',
  },
  setFactoryDefaults: {
    key: 'setFactoryDefaults',
    label: 'Set Factory Defaults',
    payload: '92',
    hint: 'Restaura los valores de fábrica.',
    page: 'PRG · Default Parameters',
  },
};

const digitCode = (digit: string): CodeDef => ({
  key: `digit${digit}`,
  label: `Dígito ${digit}`,
  payload: `A${digit}`,
  hint: `Código numérico del Appendix H para el dígito ${digit}.`,
  page: 'Appendix H · Numeric Barcodes',
});

const DIGIT_CODES: Record<string, CodeDef> = {
  '0': digitCode('0'), '1': digitCode('1'), '2': digitCode('2'), '3': digitCode('3'), '4': digitCode('4'),
  '5': digitCode('5'), '6': digitCode('6'), '7': digitCode('7'), '8': digitCode('8'), '9': digitCode('9'),
};

const SUFFIX_DIGITS = ['7', '0', '1', '3'];

/* ------------------------------------------------------------------ */
/* Asistente (popup) — códigos uno por uno                             */
/* ------------------------------------------------------------------ */

type WizardStep = { code?: CodeDef; verify?: boolean };

const WIZARD_MODES: Array<{ id: string; name: string; hint: string; steps: WizardStep[] }> = [
  {
    id: 'quick',
    name: 'Recomendado',
    hint: 'Dos códigos: tipo USB + tecla Enter. Luego prueba la lectura.',
    steps: [{ code: CODES.usbHid }, { code: CODES.enterKey }, { verify: true }],
  },
  {
    id: 'suffix',
    name: 'Sufijo 7013',
    hint: 'Método explícito: formato + sufijo 1 + los cuatro dígitos 7, 0, 1, 3.',
    steps: [
      { code: CODES.formatSuffix1 },
      { code: CODES.suffix1 },
      ...SUFFIX_DIGITS.map((d) => ({ code: DIGIT_CODES[d] })),
      { verify: true },
    ],
  },
  {
    id: 'factory',
    name: 'Valores de fábrica',
    hint: 'Reinicia la configuración del escáner antes de volver a configurar.',
    steps: [{ code: CODES.restoreDefaults }, { code: CODES.setFactoryDefaults }, { verify: true }],
  },
];

const ALL_REFERENCE_CODES: CodeDef[] = [
  CODES.usbHid,
  CODES.enterKey,
  CODES.formatSuffix1,
  CODES.suffix1,
  ...SUFFIX_DIGITS.map((d) => DIGIT_CODES[d]),
  CODES.cancelNumeric,
  CODES.cancelDataFormat,
  CODES.restoreDefaults,
  CODES.setFactoryDefaults,
];

const TEST_CODE = 'PRUEBA-123';

/* ------------------------------------------------------------------ */
/* Pantalla                                                            */
/* ------------------------------------------------------------------ */

function CodeCard({ code, large = false }: { code: CodeDef; large?: boolean }) {
  const modules = zebraParameterModules(code.payload);
  return (
    <div className={`zebra-code-card${large ? ' large' : ''}`}>
      <div className="zebra-code-label">{code.label}</div>
      <div className="zebra-code-canvas">
        <BarcodeSvg modules={modules} height={large ? 120 : 88} quiet={16} moduleWidth={large ? 2 : 2} label={code.label} />
      </div>
      {code.hint && <div className="zebra-code-hint">{code.hint}</div>}
      <div className="zebra-code-meta">
        <span>{code.page}</span>
        <code>{code.payload}</code>
      </div>
    </div>
  );
}

export function ScannerConfig() {
  const [value, setValue] = useState('');
  const [enterReceived, setEnterReceived] = useState<'si' | 'no' | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardMode, setWizardMode] = useState('quick');
  const [wizardStep, setWizardStep] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const mode = WIZARD_MODES.find((m) => m.id === wizardMode) ?? WIZARD_MODES[0];
  const steps = mode.steps;
  const currentStep = steps[Math.min(wizardStep, steps.length - 1)];
  const lastStep = wizardStep >= steps.length - 1;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!wizardOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setWizardOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [wizardOpen]);

  const openWizard = (modeId = 'quick', step = 0) => {
    setWizardMode(modeId);
    setWizardStep(step);
    setWizardOpen(true);
  };

  const finishWizard = () => {
    setWizardOpen(false);
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.keyCode === 13) {
      event.preventDefault();
      setEnterReceived('si');
    }
  };

  const testModules = plainCode128Modules(TEST_CODE);

  return (
    <div className="zebra-config">
      <div className="zebra-screen">
        <h2 className="page-title">Escáner Zebra DS3678</h2>
        <p className="zebra-lead">
          Configura el escáner para que envíe <b>Enter</b> después de cada código.
          Sin ese Enter, la app no puede pasar al siguiente paso sola. Los códigos de
          abajo son los del fabricante (PRG DS36X8) y se pueden escanear directo desde
          esta pantalla, uno a la vez.
        </p>

        <div className="zebra-actions">
          <button className="btn primary" type="button" onClick={() => openWizard('quick', 0)}>
            Configurar paso a paso
          </button>
          <button className="btn" type="button" onClick={() => openWizard('suffix', 0)}>
            Configurar con sufijo 7013
          </button>
          <button className="btn" type="button" onClick={() => window.print()}>
            Imprimir hoja de referencia
          </button>
        </div>

        <div className="zebra-steps">
          <div className="zebra-step">
            <div className="zebra-step-head">
              <span className="zebra-step-num">1</span>
              <div>
                <b>Conectar el escáner</b>
                <span className="zebra-page">PRG cap. 8 · Hardware</span>
              </div>
            </div>
            <div className="zebra-step-body">
              El DS3678 es inalámbrico: conecte el <b>cradle</b> (base) por USB al equipo y
              registre/empareje el escáner con su cradle. Pruebe que el equipo recibe el
              código antes de configurar nada más.
            </div>
          </div>

          <div className="zebra-step">
            <div className="zebra-step-head">
              <span className="zebra-step-num">2</span>
              <div>
                <b>Tipo de conexión: USB Keyboard (HID)</b>
                <span className="zebra-page">PRG cap. 8 · USB Device Type</span>
              </div>
            </div>
            <div className="zebra-step-body">
              El equipo debe ver el escáner como teclado USB. Escanee el código
              <b> USB HID Keyboard</b>; es el modo que envía el código como teclas y
              permite agregar el Enter como tecla final.
            </div>
          </div>

          <div className="zebra-step">
            <div className="zebra-step-head">
              <span className="zebra-step-num">3</span>
              <div>
                <b>Agregar la tecla Enter</b>
                <span className="zebra-page">PRG 6-41</span>
              </div>
            </div>
            <div className="zebra-step-body">
              Escanee una sola vez <b>Add Enter Key (Carriage Return/Line Feed)</b>:
              el escáner quedará enviando <b>Enter</b> después de cada lectura, que es lo
              que permite que la app avance sola al siguiente paso.
            </div>
          </div>

          <div className="zebra-step">
            <div className="zebra-step-head">
              <span className="zebra-step-num">4</span>
              <div>
                <b>Alternativa explícita: sufijo 7013</b>
                <span className="zebra-page">PRG 6-43 / 6-44 · Appendix H</span>
              </div>
            </div>
            <div className="zebra-step-body">
              Si prefiere fijarlo por partes:
              <br />
              1. <b>Scan Data Transmission Format</b> (Parameter #235) →{' '}
              <b>{'<DATA> <SUFFIX 1>'}</b> (valor 1).
              <br />
              2. <b>Scan Suffix 1</b> (Parameter #98).
              <br />
              3. Escanee, en orden y de uno en uno, los dígitos <b>7</b>, <b>0</b>,{' '}
              <b>1</b>, <b>3</b> → valor <b>7013</b> = <b>{'<CR><LF>'}</b> (la tecla Enter).
              <br />
              4. Si se equivoca en un dígito, escanee <b>Cancel</b> y repita.
            </div>
          </div>

          <div className="zebra-step">
            <div className="zebra-step-head">
              <span className="zebra-step-num">5</span>
              <div>
                <b>Reiniciar a valores de fábrica (si hace falta)</b>
                <span className="zebra-page">PRG · Default Parameters</span>
              </div>
            </div>
            <div className="zebra-step-body">
              <b>Restore Defaults</b> o <b>Set Factory Defaults</b> borran cualquier
              configuración previa. Úselo antes de empezar si el escáner quedó con
              parámetros de otro equipo.
            </div>
          </div>

          <div className="zebra-step">
            <div className="zebra-step-head">
              <span className="zebra-step-num">6</span>
              <div>
                <b>Verificar que Enter llega</b>
                <span className="zebra-page">Verificación en la app</span>
              </div>
            </div>
            <div className="zebra-step-body">
              Use el panel de prueba de esta pantalla: escanee cualquier código (o el
              código de prueba) y confirme que aparece <b>“Enter recibido”</b>. Con eso,
              la app avanza sola al paso siguiente (serie → batch → inicio de prueba).
              <span className="zebra-note">
                Los códigos de configuración los consume el escáner y no llegan como texto
                al equipo; los códigos de producto sí llegan al panel de prueba.
              </span>
            </div>
          </div>
        </div>

        <div className="card zebra-panel">
          <h3>Códigos de configuración (uno por tarjeta)</h3>
          <p>
            Escanee cada código de uno en uno. Para el método con sufijo 7013, respete el
            orden: formato, sufijo 1, y luego los dígitos 7, 0, 1, 3.
          </p>
          <div className="zebra-code-list">
            <CodeCard code={CODES.usbHid} />
            <CodeCard code={CODES.enterKey} />
          </div>
          <div className="zebra-subhead">Alternativa: sufijo 7013</div>
          <div className="zebra-code-list">
            <CodeCard code={CODES.formatSuffix1} />
            <CodeCard code={CODES.suffix1} />
            <div className="zebra-code-steps-label">Dígitos en orden: 7 · 0 · 1 · 3</div>
            <div className="zebra-digit-grid">
              {SUFFIX_DIGITS.map((digit) => (
                <CodeCard key={digit} code={DIGIT_CODES[digit]} />
              ))}
            </div>
            <div className="zebra-code-list zebra-code-list-cancels">
              <CodeCard code={CODES.cancelNumeric} />
              <CodeCard code={CODES.cancelDataFormat} />
            </div>
          </div>
          <div className="zebra-subhead">Reiniciar</div>
          <div className="zebra-code-list">
            <CodeCard code={CODES.restoreDefaults} />
            <CodeCard code={CODES.setFactoryDefaults} />
          </div>
        </div>

        <div className="card zebra-panel zebra-test-panel">
          <h3>Prueba de lectura</h3>
          <p>
            Escanee un código de producto cualquiera (o el código de prueba de abajo). Si
            el escáner está bien configurado, el texto aparece y la app recibe{' '}
            <b>Enter</b> detrás.
          </p>
          <input
            ref={inputRef}
            className="input zebra-test-input"
            value={value}
            placeholder="Escanee aquí para probar"
            onChange={(e) => {
              setValue(e.target.value);
              setEnterReceived(null);
            }}
            onKeyDown={handleKeyDown}
            aria-label="Prueba de escaneo"
          />
          <div className={`zebra-test-result ${enterReceived === 'si' ? 'ok' : enterReceived === 'no' ? 'bad' : ''}`}>
            {enterReceived === 'si'
              ? 'Enter recibido — el proceso avanza solo'
              : enterReceived === 'no'
                ? 'Sin Enter — revise el sufijo del escáner'
                : 'Esperando lectura…'}
          </div>
          <div className="zebra-test-value">
            Valor leído: <b>{value ? value.toUpperCase() : '—'}</b>
          </div>
          <div className="zebra-test-sample">
            <div className="zebra-code-label">Código de prueba ({TEST_CODE})</div>
            <div className="zebra-code-canvas">
              <BarcodeSvg modules={testModules} height={72} quiet={16} label="Código de prueba" />
            </div>
          </div>
        </div>

        <div className="zebra-links">
          <a
            href="https://www.zebra.com/content/dam/support-dam/en/documentation/unrestricted/guide/product/ds36x8-prg-en.pdf"
            target="_blank"
            rel="noreferrer"
          >
            Product Reference Guide oficial DS36X8 (PRG)
          </a>
          <span className="zebra-note">
            123Scan (utilidad oficial de Zebra) permite configurar el escáner desde PC por
            USB sin imprimir códigos.
          </span>
        </div>
      </div>

      {/* Hoja de impresión: un código por página para que el escáner no tome dos. */}
      <div className="zebra-print-sheet" aria-hidden="true">
        {ALL_REFERENCE_CODES.map((code) => (
          <div className="zebra-print-code" key={code.key}>
            <div className="zebra-print-title">{code.label}</div>
            <BarcodeSvg modules={zebraParameterModules(code.payload)} height={120} quiet={18} label={code.label} />
            <div className="zebra-print-meta">{code.page} · {code.payload}</div>
          </div>
        ))}
      </div>

      {wizardOpen && (
        <div
          className="zebra-wizard-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Asistente de configuración del escáner Zebra"
          onClick={(event) => { if (event.target === event.currentTarget) setWizardOpen(false); }}
        >
          <div className="zebra-wizard">
            <div className="zebra-wizard-head">
              <div>
                <b>Configurar escáner Zebra DS3678</b>
                <span>Escanee el código de esta pantalla, uno a la vez.</span>
              </div>
              <button className="zebra-wizard-close" type="button" onClick={() => setWizardOpen(false)} aria-label="Cerrar">×</button>
            </div>

            <div className="zebra-wizard-modes" role="tablist" aria-label="Método de configuración">
              {WIZARD_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={m.id === mode.id}
                  className={`zebra-wizard-mode${m.id === mode.id ? ' active' : ''}`}
                  onClick={() => { setWizardMode(m.id); setWizardStep(0); }}
                >
                  {m.name}
                </button>
              ))}
            </div>
            <div className="zebra-wizard-modehint">{mode.hint}</div>

            <div className="zebra-wizard-progress">
              {steps.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  className={`zebra-wizard-dot${index === wizardStep ? ' active' : ''}${index < wizardStep ? ' done' : ''}`}
                  aria-label={`Paso ${index + 1}`}
                  onClick={() => setWizardStep(index)}
                />
              ))}
            </div>

            <div className="zebra-wizard-body">
              <div className="zebra-wizard-step">
                Paso {wizardStep + 1} de {steps.length}
              </div>
              {currentStep?.code ? (
                <>
                  <div className="zebra-wizard-title">{currentStep.code.label}</div>
                  {currentStep.code.hint && <div className="zebra-wizard-hint">{currentStep.code.hint}</div>}
                  <div className="zebra-wizard-canvas">
                    <BarcodeSvg
                      modules={zebraParameterModules(currentStep.code.payload)}
                      height={150}
                      quiet={18}
                      label={currentStep.code.label}
                    />
                  </div>
                  <div className="zebra-wizard-meta">
                    <span>{currentStep.code.page}</span>
                    <code>{currentStep.code.payload}</code>
                  </div>
                </>
              ) : (
                <>
                  <div className="zebra-wizard-title">Verificar que Enter llega</div>
                  <div className="zebra-wizard-hint">
                    Cierre el asistente y escanee un código de producto en el panel de
                    prueba. Debe aparecer el texto y <b>“Enter recibido”</b>.
                  </div>
                  <div className="zebra-wizard-done">
                    <div className="zebra-wizard-done-ok">Listo para probar</div>
                  </div>
                </>
              )}
            </div>

            <div className="zebra-wizard-actions">
              <button
                className="btn"
                type="button"
                onClick={() => setWizardStep((s) => Math.max(0, s - 1))}
                disabled={wizardStep === 0}
              >
                Anterior
              </button>
              {lastStep ? (
                <button className="btn primary" type="button" onClick={finishWizard}>
                  Cerrar y probar
                </button>
              ) : (
                <button
                  className="btn primary"
                  type="button"
                  onClick={() => setWizardStep((s) => Math.min(steps.length - 1, s + 1))}
                >
                  Siguiente código
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ScannerConfig;
