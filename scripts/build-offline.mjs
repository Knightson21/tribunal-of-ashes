#!/usr/bin/env node
// ============================================================================
// Builds a 100% Offline, Self-Contained Windows Build of Tribunal of Ashes:
//   - dist/Tribunal-of-Ashes-Offline.html  (Zero external CDN, works on file://)
//   - dist/PLAY_OFFLINE.bat                (Windows native-window app launcher)
//   - dist/CARA_MAIN_OFFLINE.txt           (Indonesian/English Windows guide)
// ============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

const MODULE_ORDER = [
  'js/data/rosterAndClasses.js',
  'js/data/stages.js',
  'js/engine/sfxEngine.js',
  'js/ui/portraits.js',
  'js/state/gameState.js',
  'js/engine/tacticalEngine.js',
  'js/engine/canvasRenderer.js',
  'js/ui/draftModal.js',
  'js/ui/hud.js',
  'js/ui/coronationModal.js',
  'js/main.js'
];

function stripModuleSyntax(source) {
  // Remove single-line and multi-line ES import statements
  let out = source.replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '');
  // Strip `export ` prefixes from declarations
  out = out.replace(/^export\s+(?=(const|let|var|function|class|async\s+function)\b)/gm, '');
  return out.trim();
}

function buildOfflineHtml() {
  fs.mkdirSync(DIST, { recursive: true });

  const rawHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const rawCss = fs.readFileSync(path.join(ROOT, 'styles/main.css'), 'utf8');

  const bundledModules = MODULE_ORDER.map((relPath) => {
    const src = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    return `  // ---- ${relPath} ----\n${stripModuleSyntax(src)}`;
  }).join('\n\n');

  const inlineScript = `<script>\n(function () {\n  'use strict';\n\n${bundledModules}\n})();\n</script>`;

  let offlineHtml = rawHtml
    // Remove external Google Fonts links so zero network calls occur offline
    .replace(/^\s*<link\s+rel="preconnect"[^>]*>\s*$/gm, '')
    .replace(/^\s*<link\s+href="https:\/\/fonts\.googleapis\.com[^>]*>\s*$/gm, '')
    // Inline main.css
    .replace(
      /<link\s+rel="stylesheet"\s+href="styles\/main\.css"\s*\/?>/,
      `<style>\n${rawCss}\n  </style>`
    )
    // Inline bundled classic JS (safe on file:// in Windows browsers)
    .replace(
      /<script\s+type="module"\s+src="js\/main\.js"><\/script>/,
      inlineScript
    );

  const outHtmlPath = path.join(DIST, 'Tribunal-of-Ashes-Offline.html');
  fs.writeFileSync(outHtmlPath, offlineHtml, 'utf8');
  const launcherEmbedPath = path.join(ROOT, 'cmd', 'launcher', 'game.html');
  fs.mkdirSync(path.dirname(launcherEmbedPath), { recursive: true });
  fs.writeFileSync(launcherEmbedPath, offlineHtml, 'utf8');

  // Create Windows 1-click native-window launcher (.bat with CRLF endings)
  const batLines = [
    '@echo off',
    'title Tribunal of Ashes - Offline Launcher',
    'setlocal',
    'set "GAME_FILE=%~dp0Tribunal-of-Ashes-Offline.html"',
    'if not exist "%GAME_FILE%" (',
    '  echo File Tribunal-of-Ashes-Offline.html tidak ditemukan di folder ini!',
    '  pause',
    '  exit /b 1',
    ')',
    'set "GAME_URL=file:///%GAME_FILE:\\=/%"',
    '',
    'REM 1. Coba buka sebagai jendela aplikasi mandiri via Microsoft Edge (bawaan Windows 10/11)',
    'where msedge >nul 2>&1',
    'if %errorlevel%==0 (',
    '  start "" msedge --app="%GAME_URL%" --window-size=1360,820',
    '  exit /b 0',
    ')',
    'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (',
    '  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app="%GAME_URL%" --window-size=1360,820',
    '  exit /b 0',
    ')',
    'if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" (',
    '  start "" "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" --app="%GAME_URL%" --window-size=1360,820',
    '  exit /b 0',
    ')',
    '',
    'REM 2. Coba Google Chrome mode aplikasi mandiri',
    'if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (',
    '  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app="%GAME_URL%" --window-size=1360,820',
    '  exit /b 0',
    ')',
    'if exist "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" (',
    '  start "" "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" --app="%GAME_URL%" --window-size=1360,820',
    '  exit /b 0',
    ')',
    '',
    'REM 3. Fallback: buka di browser default Windows (tetap 100% offline)',
    'start "" "%GAME_FILE%"',
    'exit /b 0'
  ];
  fs.writeFileSync(path.join(DIST, 'PLAY_OFFLINE.bat'), batLines.join('\r\n') + '\r\n', 'utf8');

  // Create Windows offline README in Indonesian
  const readmeLines = [
    '============================================================',
    '  TRIBUNAL OF ASHES (Fire Emblem Turbo) — WINDOWS OFFLINE',
    '============================================================',
    '',
    'CARA BERMAIN OFFLINE DI WINDOWS (100% Tanpa Internet & Tanpa Install):',
    '',
    '1. CARA PALING MUDAH (Tampilan Jendela Game Mandiri):',
    '   - Ekstrak semua file ke satu folder di PC Windows Anda.',
    '   - Klik ganda file: PLAY_OFFLINE.bat',
    '   - Game otomatis terbuka dalam jendela desktop bersih (tanpa tab browser)',
    '     menggunakan Microsoft Edge / Chrome bawaan Windows.',
    '',
    '2. CARA ALTERNATIF (Langsung File Tunggal):',
    '   - Klik ganda langsung file: Tribunal-of-Ashes-Offline.html',
    '   - Bisa dijalankan di Microsoft Edge, Chrome, Firefox, atau Brave secara offline.',
    '',
    'FITUR AUTO-SAVE OFFLINE:',
    '- Progres 16 warga, pilihan kelas, skor Charisma 4 Kandidat, dan turn battle',
    '  otomatis tersimpan secara lokal di PC Anda (localStorage).',
    '- Untuk memulai campaign baru dari awal, klik "Roster" -> "New Run".',
    '',
    'KONTROL CEPAT:',
    '- Klik Kiri  : Pilih unit / pindah / serang / heal',
    '- Klik Kanan : Batalkan pilihan / Undo langkah',
    '- Tombol S   : Aktifkan Skill Kelas',
    '- Tombol W   : Wait (selesaikan aksi unit)',
    '- Tombol Tab : Pindah cepat ke unit yang belum bergerak',
    '- Spasi      : End Turn (akhiri giliran)',
    '- Tombol 1/2 : Kecepatan animasi 1x / 2x',
    '- Tombol A   : Tampilkan / sembunyikan Aura Kandidat',
    '============================================================'
  ];
  fs.writeFileSync(
    path.join(DIST, 'CARA_MAIN_OFFLINE.txt'),
    readmeLines.join('\r\n') + '\r\n',
    'utf8'
  );

  const stats = fs.statSync(outHtmlPath);
  console.log(
    `Built offline bundle cleanly:\n  - ${outHtmlPath} (${(stats.size / 1024).toFixed(1)} KB)\n  - ${path.join(DIST, 'PLAY_OFFLINE.bat')}\n  - ${path.join(DIST, 'CARA_MAIN_OFFLINE.txt')}`
  );
}

buildOfflineHtml();
