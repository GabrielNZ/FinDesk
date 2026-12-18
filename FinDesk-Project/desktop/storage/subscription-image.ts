import { inflateSync } from 'node:zlib';
import { MAX_SUBSCRIPTION_PNG } from '../../application/subscription-creation';

/** PNG estático limitado: dimensões, chunks/CRC e saída descomprimida validados no worker. */
export function subscriptionPng(value: string): Buffer {
  if (value.length > Math.ceil(MAX_SUBSCRIPTION_PNG / 3) * 4)
    throw new RangeError('Imagem muito grande.');
  const bytes = Buffer.from(value, 'base64');
  if (
    bytes.toString('base64') !== value ||
    bytes.length > MAX_SUBSCRIPTION_PNG ||
    !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    throw new RangeError('PNG inválido.');
  let offset = 8,
    width = 0,
    height = 0,
    channels = 0,
    ended = false;
  const compressed: Buffer[] = [];
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset),
      end = offset + 12 + length;
    if (end > bytes.length || ended) throw new RangeError('PNG truncado.');
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    let crc = 0xffffffff;
    for (const byte of bytes.subarray(offset + 4, end - 4)) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    if ((crc ^ 0xffffffff) >>> 0 !== bytes.readUInt32BE(end - 4))
      throw new RangeError('PNG corrompido.');
    if (offset === 8) {
      if (type !== 'IHDR' || length !== 13) throw new RangeError('Cabeçalho inválido.');
      width = bytes.readUInt32BE(offset + 8);
      height = bytes.readUInt32BE(offset + 12);
      const color = bytes[offset + 17];
      channels = color === 6 ? 4 : color === 2 ? 3 : 0;
      if (
        !width ||
        !height ||
        width > 512 ||
        height > 512 ||
        bytes[offset + 16] !== 8 ||
        !channels ||
        bytes[offset + 18] !== 0 ||
        bytes[offset + 19] !== 0 ||
        bytes[offset + 20] !== 0
      )
        throw new RangeError('Dimensões ou formato inválidos.');
    } else if (type === 'IDAT') compressed.push(bytes.subarray(offset + 8, end - 4));
    else if (type === 'IEND' && length === 0) ended = true;
    else throw new RangeError('Chunk PNG não permitido.');
    offset = end;
  }
  if (!ended || offset !== bytes.length || !compressed.length)
    throw new RangeError('PNG incompleto.');
  const stride = width * channels + 1,
    expected = stride * height;
  const raw = inflateSync(Buffer.concat(compressed), { maxOutputLength: expected });
  if (raw.length !== expected) throw new RangeError('Pixels inválidos.');
  for (let row = 0; row < height; row++)
    if (raw[row * stride]! > 4) throw new RangeError('Filtro inválido.');
  return bytes;
}
