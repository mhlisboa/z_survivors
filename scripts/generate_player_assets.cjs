const fs = require('fs');

const idle = fs.readFileSync('public/player_idle.png').toString('base64');
const walk1 = fs.readFileSync('public/player_walk_1.png').toString('base64');
const walk2 = fs.readFileSync('public/player_walk_2.png').toString('base64');

const content = `export const PLAYER_SPRITE_DATA = {
  IDLE: "data:image/png;base64,${idle}",
  WALK_1: "data:image/png;base64,${walk1}",
  WALK_2: "data:image/png;base64,${walk2}",
} as const;
`;

fs.writeFileSync('src/data/player_sprites_base64.ts', content);
console.log('src/data/player_sprites_base64.ts generated successfully!');
