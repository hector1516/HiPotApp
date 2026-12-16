# Clave privada de firma Tauri (updater)

## Ubicación local (no commiteada)

- Clave privada: `C:\Users\ECCSAia\.tauri\hopot.key`
- Clave pública: `C:\Users\ECCSAia\.tauri\hopot.key.pub`
- Contraseña: vacía (empty)

> ⚠️ Seguridad: los archivos `.key` están en `.gitignore` y **no se commitean** al repositorio. Nunca subir el valor de la clave privada a Git ni a ningún archivo versionado.

## Uso

```bash
export TAURI_SIGNING_PRIVATE_KEY_PATH="$HOME/.tauri/hopot.key"
export TAURI_SIGNING_PRIVATE_KEY_PASSWORD=""
npx tauri signer sign <archivo-a-firmar> --app-version 1.5.0
```

o mediante variable de entorno:

```bash
export TAURI_SIGNING_PRIVATE_KEY="$(cat ~/.tauri/hopot.key)"
npx tauri signer sign <archivo-a-firmar>
```

## Clave pública configurada en la app

`tauri/src-tauri/tauri.conf.json` (línea 70):

```
dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDNGN0ZCMzY2MDU4MTk5MTEKUldRUm1ZRUZack4vUDhybjlQenJXR24xalYrYnhma3Y3YUJLa3EzVGNKa3o3RzlJY0ZWUVVNMSsK
```

Esta clave pública coincide con el contenido de `hopot.key.pub`.

## Cómo generar de nuevo (si se pierde)

```bash
npx tauri signer generate -w ~/.tauri/hopot.key
```

Esto crea `hopot.key` (privada) y `hopot.key.pub` (pública). La pública debe actualizarse en `tauri.conf.json`.

## Historial

- Generada originalmente con `npx tauri signer generate -w ~/.tauri/hopot.key`
- Usada para firmar `HiPotApp_1.5.0_x64-setup.exe` el 2026-12-16
- Archivo de firma: `tauri/src-tauri/target/release/bundle/nsis/HiPotApp_1.5.0_x64-setup.exe.sig`
