const fs = require('fs');
const { decodePNG, encodePNG } = require('./png_utils.cjs');

const original = decodePNG('C:/Users/Administrator/.gemini/antigravity/brain/7cb8accd-dbcd-416b-b943-a57dd090e694/.user_uploaded/media_1793493947490_f61b8087.png');
const w = 32;
const h = 32;

function getPixel(buf, x, y) {
  if (x < 0 || x >= w || y < 0 || y >= h) return [0, 0, 0, 0];
  const idx = (y * w + x) * 4;
  return [buf[idx], buf[idx+1], buf[idx+2], buf[idx+3]];
}

function setPixel(buf, x, y, p) {
  if (x < 0 || x >= w || y < 0 || y >= h) return;
  const idx = (y * w + x) * 4;
  buf[idx] = p[0];
  buf[idx+1] = p[1];
  buf[idx+2] = p[2];
  buf[idx+3] = p[3];
}

function createUpperBody(dy) {
  const buf = Buffer.alloc(w * h * 4);
  for (let y = 0; y <= 21; y++) {
    for (let x = 0; x < w; x++) {
      const p = getPixel(original.rgba, x, y);
      if (p[3] > 20) {
        setPixel(buf, x, y + dy, p);
      }
    }
  }
  return buf;
}

function fixSeams(buf) {
  for (let y = 19; y <= 27; y++) {
    for (let x = 4; x <= 25; x++) {
      const p = getPixel(buf, x, y);
      if (p[3] < 20) {
        const above = getPixel(buf, x, y - 1);
        const below = getPixel(buf, x, y + 1);
        if (above[3] > 20 && below[3] > 20) {
          setPixel(buf, x, y, above);
        }
      }
    }
  }
}

// 0. IDLE (Base stance original)
const idleBuf = Buffer.from(original.rgba);

// =========================================================================
// FRAME 0: WALK_1 (Aterrissagem Passo Esquerdo) - Bob: +1 (compressão de pouso)
// =========================================================================
const walk1Buf = createUpperBody(1);
// Perna Esquerda: aterrissando à frente no chão (y = 30)
for (let y = 22; y <= 24; y++) {
  for (let x = 6; x <= 14; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk1Buf, x - 1, y + 1, p);
  }
}
for (let y = 25; y <= 27; y++) {
  for (let x = 6; x <= 14; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk1Buf, x - 1, y, p);
  }
}
for (let y = 28; y <= 30; y++) {
  for (let x = 6; x <= 11; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk1Buf, x - 1, y, p);
  }
}

// Perna Direita: chuta alto para trás (impulso de salto, pé suspenso 2px no ar: y = 26..28)
for (let y = 22; y <= 24; y++) {
  for (let x = 14; x <= 21; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk1Buf, x + 1, y + 1, p);
  }
}
for (let y = 25; y <= 27; y++) {
  for (let x = 15; x <= 21; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk1Buf, x + 2, y - 1, p);
  }
}
for (let y = 28; y <= 30; y++) {
  for (let x = 16; x <= 22; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk1Buf, x + 2, y - 2, p);
  }
}
fixSeams(walk1Buf);

// =========================================================================
// FRAME 1: WALK_2 (Saltito Apex A - Pulo / Joelho Alto) - Bob: -1 (corpo sobe 1px)
// =========================================================================
const walk2Buf = createUpperBody(-1);
// Perna esquerda estende empurrando o salto para cima
for (let y = 22; y <= 24; y++) {
  for (let x = 6; x <= 14; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk2Buf, x, y - 1, p);
  }
}
for (let y = 25; y <= 27; y++) {
  for (let x = 6; x <= 14; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk2Buf, x, y - 1, p);
  }
}
for (let y = 28; y <= 30; y++) {
  for (let x = 6; x <= 11; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk2Buf, x, y - 1, p);
  }
}

// Perna Direita: sobe BEM ALTO no saltito! Joelho erguido à frente, bota 3px acima do chão
for (let y = 22; y <= 24; y++) {
  for (let x = 14; x <= 20; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk2Buf, x - 1, y - 2, p);
  }
}
for (let y = 25; y <= 27; y++) {
  for (let x = 15; x <= 20; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk2Buf, x - 2, y - 2, p);
  }
}
for (let y = 28; y <= 30; y++) {
  for (let x = 16; x <= 22; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk2Buf, x - 2, y - 3, p);
  }
}
fixSeams(walk2Buf);

// =========================================================================
// FRAME 2: WALK_3 (Aterrissagem Passo Direito) - Bob: +1 (compressão de pouso)
// =========================================================================
const walk3Buf = createUpperBody(1);
// Perna Direita: aterrissando à frente no chão (y = 30)
for (let y = 22; y <= 24; y++) {
  for (let x = 14; x <= 21; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk3Buf, x - 1, y + 1, p);
  }
}
for (let y = 25; y <= 27; y++) {
  for (let x = 15; x <= 21; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk3Buf, x - 1, y, p);
  }
}
for (let y = 28; y <= 30; y++) {
  for (let x = 16; x <= 22; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk3Buf, x - 1, y, p);
  }
}

// Perna Esquerda: chuta alto para trás (impulso de salto, pé suspenso 2px no ar: y = 26..28)
for (let y = 22; y <= 24; y++) {
  for (let x = 6; x <= 14; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk3Buf, x + 1, y + 1, p);
  }
}
for (let y = 25; y <= 27; y++) {
  for (let x = 6; x <= 14; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk3Buf, x + 2, y - 1, p);
  }
}
for (let y = 28; y <= 30; y++) {
  for (let x = 6; x <= 12; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk3Buf, x + 2, y - 2, p);
  }
}
fixSeams(walk3Buf);

// =========================================================================
// FRAME 3: WALK_4 (Saltito Apex B - Pulo / Joelho Alto) - Bob: -1 (corpo sobe 1px)
// =========================================================================
const walk4Buf = createUpperBody(-1);
// Perna direita estende empurrando o salto para cima
for (let y = 22; y <= 24; y++) {
  for (let x = 14; x <= 22; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk4Buf, x, y - 1, p);
  }
}
for (let y = 25; y <= 27; y++) {
  for (let x = 14; x <= 22; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk4Buf, x, y - 1, p);
  }
}
for (let y = 28; y <= 30; y++) {
  for (let x = 15; x <= 22; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk4Buf, x, y - 1, p);
  }
}

// Perna Esquerda: sobe BEM ALTO no saltito! Joelho erguido à frente, bota 3px acima do chão
for (let y = 22; y <= 24; y++) {
  for (let x = 6; x <= 14; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk4Buf, x + 1, y - 2, p);
  }
}
for (let y = 25; y <= 27; y++) {
  for (let x = 6; x <= 14; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk4Buf, x + 2, y - 2, p);
  }
}
for (let y = 28; y <= 30; y++) {
  for (let x = 6; x <= 12; x++) {
    const p = getPixel(original.rgba, x, y);
    if (p[3] > 20) setPixel(walk4Buf, x + 2, y - 3, p);
  }
}
fixSeams(walk4Buf);

// Export PNGs to public/
if (!fs.existsSync('public')) fs.mkdirSync('public');
fs.writeFileSync('public/player_idle.png', encodePNG(w, h, idleBuf));
fs.writeFileSync('public/player_walk_1.png', encodePNG(w, h, walk1Buf));
fs.writeFileSync('public/player_walk_2.png', encodePNG(w, h, walk2Buf));
fs.writeFileSync('public/player_walk_3.png', encodePNG(w, h, walk3Buf));
fs.writeFileSync('public/player_walk_4.png', encodePNG(w, h, walk4Buf));

// Generate player_sprites_base64.ts
const idleB64 = encodePNG(w, h, idleBuf).toString('base64');
const walk1B64 = encodePNG(w, h, walk1Buf).toString('base64');
const walk2B64 = encodePNG(w, h, walk2Buf).toString('base64');
const walk3B64 = encodePNG(w, h, walk3Buf).toString('base64');
const walk4B64 = encodePNG(w, h, walk4Buf).toString('base64');

const tsContent = `export const PLAYER_SPRITE_DATA = {
  IDLE: "data:image/png;base64,${idleB64}",
  WALK_1: "data:image/png;base64,${walk1B64}",
  WALK_2: "data:image/png;base64,${walk2B64}",
  WALK_3: "data:image/png;base64,${walk3B64}",
  WALK_4: "data:image/png;base64,${walk4B64}",
} as const;
`;

fs.writeFileSync('src/data/player_sprites_base64.ts', tsContent);
console.log('Successfully updated player sprites with bouncy saltitos animation!');
