/* Zebra DS3678 — configuración del escáner USB.
   Datos verificados en el Product Reference Guide oficial DS36X8
   (ds36x8-prg-en.pdf). Los payloads de los códigos de parámetro del
   fabricante NO se inventan: se indica nombre exacto y página del PRG. */

import React, { useEffect, useRef, useState } from 'react';

import './scanner-config.css';

/* ------------------------------------------------------------------ */
/* Code 128 (subconjunto B) — generador propio, sin dependencias.     */
/* ------------------------------------------------------------------ */

/* Patrones de anchos (barras y espacios) del Code 128, valores 0..106.
   Cada patrón son 6 dígitos: los primeros 3 de barras, los últimos 3 de
   espacios, alternando barra/espacio empezando por barra. */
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

/** Valor de un carácter ASCII en el modo Code 128 B (32..126 → 0..94). */
const code128BValue = (char: string) => {
  const code = char.charCodeAt(0);
  if (code < 32 || code > 126) throw new Error(`Carácter fuera de Code 128 B: ${char}`);
  return code - 32;
};

/**
 * Devuelve la secuencia de anchos de módulos (números 1..4) de un símbolo
 * Code 128 B, con su checksum. `barWidth` es el ancho en píxeles de un módulo.
 */
export function code128BModules(text: string): number[] {
  const values = Array.from(text).map(code128BValue);
  let checksum = CODE128_START_B;
  values.forEach((value, index) => { checksum += value * (index + 1); });
  checksum %= 103;

  const codes = [CODE128_START_B, ...values, checksum, CODE128_STOP];
  const modules: number[] = [];
  codes.forEach((code, index) => {
    const pattern = CODE128_PATTERNS[code];
    if (!pattern) throw new Error(`Patrón Code 128 desconocido: ${code}`);
    for (const digit of pattern) modules.push(Number(digit));
    // Entre símbolos de datos no hay separación; el patrón Stop ya cierra.
    void index;
  });
  return modules;
}

/** Ancho total en módulos del símbolo (suma de barras y espacios). */
export function code128BWidth(text: string): number {
  return code128BModules(text).reduce((sum, width) => sum + width, 0);
}

/**
 * Code 128 con checksum: los dígitos 0..9 usan el valor Code B + 16.
 * Checksum = (104 + suma(valor * posición)) mod 103.
 */
export function code128BDigits(digits: string): { modules: number[]; checksum: number } {
  const values = Array.from(digits).map((digit) => {
    if (!/^\d$/.test(digit)) throw new Error(`Solo dígitos: ${digit}`);
    return 16 + Number(digit);
  });
  let checksum = CODE128_START_B;
  values.forEach((value, index) => { checksum += value * (index + 1); });
  checksum %= 103;
  const codes = [CODE128_START_B, ...values, checksum, CODE128_STOP];
  const modules: number[] = [];
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    if (!pattern) throw new Error(`Patrón Code 128 desconocido: ${code}`);
    for (const digit of pattern) modules.push(Number(digit));
  }
  return { modules, checksum };
}

/* ------------------------------------------------------------------ */
/* Render SVG                                                          */
/* ------------------------------------------------------------------ */

function BarcodeSvg({ modules, height = 64, quiet = 10 }: { modules: number[]; height?: number; quiet?: number }) {
  const moduleWidth = 2;
  const width = modules.reduce((sum, value) => sum + value, 0) * moduleWidth + quiet * 2 * moduleWidth;
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = quiet * moduleWidth;
  modules.forEach((moduleWidthCount, index) => {
    const size = moduleWidthCount * moduleWidth;
    // Las posiciones impares son barras (el patrón empieza con barra).
    if (index % 2 === 0) bars.push({ x: cursor, w: size });
    cursor += size;
  });
  return (
    <svg
      className="zebra-barcode-svg"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Código de barras"
    >
      <rect x="0" y="0" width={width} height={height} fill="#ffffff" />
      {bars.map((bar, index) => (
        <rect key={index} x={bar.x} y="0" width={bar.w} height={height} fill="#000000" />
      ))}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Pasos (verificados en el PRG oficial)                               */
/* ------------------------------------------------------------------ */

const STEPS: { title: string; detail: React.ReactNode; page: string }[] = [
  {
    title: 'Conectar el escáner',
    detail: (
      <>
        El DS3678 es inalámbrico: conecte el <b>cradle</b> (base) por USB al equipo y
        registre/empareje el escáner con su cradle. Pruebe que el equipo recibe el
        código antes de configurar nada más.
      </>
    ),
    page: 'PRG cap. 8 · Hardware',
  },
  {
    title: 'Tipo de conexión: USB Keyboard (HID)',
    detail: (
      <>
        El equipo debe ver el escáner como teclado USB. En el PRG el parámetro de
        dispositivo USB es <b>USB Keyboard (HID)</b>, que es el modo que envía el
        código como teclas y permite agregar el Enter como tecla final.
      </>
    ),
    page: 'PRG cap. 8 · USB Device Type',
  },
  {
    title: 'Agregar la tecla Enter',
    detail: (
      <>
        En el PRG, página <b>6-41</b>, está el código de barras
        {' '}<b>“Add Enter Key (Carriage Return/Line Feed)”</b>. Escanéelo una sola vez:
        el escáner quedará enviando <b>Enter</b> después de cada lectura, que es lo que
        permite que la app avance sola al siguiente paso.
        <br />
        <span className="zebra-note">
          Este código es del fabricante y su contenido no es un texto: se obtiene del
          PRG impreso o de 123Scan. La app no lo reimprime para no generar un código
          inválido.
        </span>
      </>
    ),
    page: 'PRG 6-41',
  },
  {
    title: 'Alternativa explícita: sufijo 7013',
    detail: (
      <>
        Para fijar el sufijo de forma determinista:
        <br />
        1. <b>Scan Data Transmission Format</b> (Parameter #235) →{' '}
        <b>{'<DATA> <SUFFIX 1>'}</b> (valor 1).
        <br />
        2. <b>Scan Suffix 1</b> (Parameter #98).
        <br />
        3. Escanée los cuatro códigos numéricos del <b>Appendix H</b>:{' '}
        <b>7</b>, <b>0</b>, <b>1</b>, <b>3</b> → valor <b>7013</b> = <b>{'<CR><LF>'}</b>{' '}
        (la tecla Enter).
        <br />
        4. Si se equivoca en un dígito, escanee <b>Cancel</b> (Appendix H, pág. H-2) y
        repita.
        <br />
        Los cuatro dígitos se pueden imprimir desde aquí (abajo): el Appendix H del PRG
        los muestra con el dígito legible, o sea que el dato codificado es el propio
        dígito.
      </>
    ),
    page: 'PRG 6-43 / 6-44 · Appendix H',
  },
  {
    title: 'Reiniciar a valores de fábrica (si hace falta)',
    detail: (
      <>
        <b>Restore Factory Defaults</b> (Appendix L, Attribute #6001, valor 1 = Restore
        Factory Defaults) borra cualquier configuración previa. Úselo antes de empezar
        si el escáner quedó con parámetros de otro equipo.
      </>
    ),
    page: 'PRG Appendix L · #6001',
  },
  {
    title: 'Verificar que Enter llega',
    detail: (
      <>
        Use el panel de prueba de esta pantalla: escanee cualquier código y confirme
        que aparece <b>“Enter recibido”</b>. Con eso, la app avanza sola al paso
        siguiente (serie → batch → inicio de prueba).
      </>
    ),
    page: 'Verificación en la app',
  },
];

const DIGITS = ['7', '0', '1', '3'];

export function ScannerConfig() {
  const [value, setValue] = useState('');
  const [enterReceived, setEnterReceived] = useState<'si' | 'no' | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.keyCode === 13) {
      event.preventDefault();
      setEnterReceived('si');
    }
  };

  const digitCodes = DIGITS.map((digit) => {
    const { modules, checksum } = code128BDigits(digit);
    return { digit, modules, checksum };
  });

  return (
    <div className="zebra-config">
      <h2 className="page-title">Escáner Zebra DS3678</h2>
      <p className="zebra-lead">
        Configura el escáner para que envíe <b>Enter</b> después de cada código.
        Sin ese Enter, la app no puede pasar al siguiente paso sola.
      </p>

      <div className="zebra-steps">
        {STEPS.map((step, index) => (
          <div key={step.title} className="zebra-step">
            <div className="zebra-step-head">
              <span className="zebra-step-num">{index + 1}</span>
              <div>
                <b>{step.title}</b>
                <span className="zebra-page">{step.page}</span>
              </div>
            </div>
            <div className="zebra-step-body">{step.detail}</div>
          </div>
        ))}
      </div>

      <div className="card zebra-panel">
        <h3>Códigos numéricos imprimibles (Appendix H)</h3>
        <p>
          Escanee estos cuatro códigos, en orden, después de <b>Scan Suffix 1</b>.
          El valor resultante es <b>7013</b> = <b>{'<CR><LF>'}</b> (Enter).
        </p>
        <div className="zebra-digit-grid">
          {digitCodes.map(({ digit, modules, checksum }) => (
            <div key={digit} className="zebra-digit">
              <BarcodeSvg modules={modules} />
              <b>{digit}</b>
              <small>checksum {checksum}</small>
            </div>
          ))}
        </div>
        <div className="zebra-print-actions">
          <button className="btn" type="button" onClick={() => window.print()}>Imprimir hoja de referencia</button>
        </div>
      </div>

      <div className="card zebra-panel">
        <h3>Prueba de lectura</h3>
        <p>
          Escanee un código cualquiera. Si el escáner está bien configurado, el texto
          aparece y la app recibe <b>Enter</b> detrás.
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
  );
}

export default ScannerConfig;
