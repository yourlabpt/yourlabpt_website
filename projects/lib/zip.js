/** A .zip of a few files, for «Descarregar»: no dependency for sixty lines of a format that never changes. */
const zlib = require('zlib');
const TABELA = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = TABELA[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** @param ficheiros [{ nome, bytes }] */
function fazerZip(ficheiros) {
  const partes = [];
  const indice = [];
  let onde = 0;
  for (const { nome, bytes } of ficheiros) {
    const n = Buffer.from(nome, 'utf8');
    const apertado = zlib.deflateRawSync(bytes);
    const comum = Buffer.alloc(26);
    comum.writeUInt16LE(20, 0); comum.writeUInt16LE(0x0800, 2); comum.writeUInt16LE(8, 4); comum.writeUInt16LE(0, 6); comum.writeUInt16LE(0x21, 8);
    comum.writeUInt32LE(crc32(bytes), 10); comum.writeUInt32LE(apertado.length, 14); comum.writeUInt32LE(bytes.length, 18); comum.writeUInt16LE(n.length, 22);
    const cabeca = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), comum, n]);
    const fim = Buffer.alloc(14);
    fim.writeUInt32LE(onde, 10);
    indice.push(Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), comum, fim, n]));
    partes.push(cabeca, apertado);
    onde += cabeca.length + apertado.length;
  }
  const dir = Buffer.concat(indice);
  const fecho = Buffer.alloc(22);
  fecho.writeUInt32LE(0x06054b50, 0); fecho.writeUInt16LE(indice.length, 8); fecho.writeUInt16LE(indice.length, 10); fecho.writeUInt32LE(dir.length, 12); fecho.writeUInt32LE(onde, 16);
  return Buffer.concat([...partes, dir, fecho]);
}
module.exports = { fazerZip };
