import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const source = await readFile(path.join(root, "public/icons/icon.svg"));
const outDir = path.join(root, "public/icons");
await mkdir(outDir, { recursive: true });

const targets = [
  { name: "icon-192.png", size: 192 },
  { name: "icon-512.png", size: 512 },
  { name: "icon-maskable-512.png", size: 512, padding: 0.12 },
  { name: "apple-touch-icon.png", size: 180 },
  { name: "favicon-32.png", size: 32 },
  { name: "favicon-16.png", size: 16 },
];

for (const target of targets) {
  const inner = target.padding ? Math.round(target.size * (1 - target.padding * 2)) : target.size;
  const rendered = await sharp(source, { density: 600 })
    .resize(inner, inner, { fit: "contain", background: { r: 253, g: 251, b: 246, alpha: 1 } })
    .png()
    .toBuffer();
  const image = target.padding
    ? sharp({
        create: {
          width: target.size,
          height: target.size,
          channels: 4,
          background: { r: 253, g: 251, b: 246, alpha: 1 },
        },
      }).composite([{ input: rendered, gravity: "center" }])
    : sharp(rendered);
  await image.png({ compressionLevel: 9 }).toFile(path.join(outDir, target.name));
}

// ICO container with the 32px PNG payload (accepted by every modern browser).
const png32 = await readFile(path.join(outDir, "favicon-32.png"));
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);
header.writeUInt8(32, 6);
header.writeUInt8(32, 7);
header.writeUInt8(0, 8);
header.writeUInt8(0, 9);
header.writeUInt16LE(1, 10);
header.writeUInt16LE(32, 12);
header.writeUInt32LE(png32.length, 14);
header.writeUInt32LE(22, 18);
await writeFile(path.join(outDir, "favicon.ico"), Buffer.concat([header, png32]));

console.log("Icons generated in public/icons");
