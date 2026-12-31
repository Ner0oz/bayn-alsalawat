import sharp from 'sharp';
for (const n of [16, 48, 128]) await sharp('docs/icon.svg', { density: 300 }).resize(n).png().toFile(`docs/icon-${n}.png`);
