import { deflateRawSync, inflateRawSync } from 'node:zlib'

/**
 * Phase 6 "Download my site": a small, dependency-free ZIP writer (and a reader for tests and
 * checks). Plain ZIP 2.0: stored or deflated entries, UTF-8 names, no ZIP64 (exports are far below
 * 4 GB; the bucket caps a file at 500 MB). Opens with the built-in unzip on phones and desktops.
 */
export type ZipEntry = { name: string; data: Buffer | string }

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** A safe entry name: forward slashes, no leading slash, no "..", no control characters. */
export function safeEntryName(name: string): boolean {
  if (!name || name.length > 240 || name.startsWith('/') || name.includes('\\')) return false
  if (/[\u0000-\u001f\u007f]/.test(name)) return false
  return name.split('/').every((p) => p !== '' && p !== '.' && p !== '..')
}

/** DOS date/time for the entry headers (local fields; we write UTC). */
function dosTime(d: Date): { time: number; date: number } {
  const year = Math.max(1980, d.getUTCFullYear())
  return {
    time: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | Math.floor(d.getUTCSeconds() / 2),
    date: ((year - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate(),
  }
}

/** Already-compressed formats are stored as they are; everything else is deflated. */
const STORE = /\.(webp|png|jpe?g|gif|avif|woff2|zip)$/i

export function createZip(entries: readonly ZipEntry[], when = new Date()): Buffer {
  const seen = new Set<string>()
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0
  const { time, date } = dosTime(when)
  for (const e of entries) {
    if (!safeEntryName(e.name)) throw new Error(`bad zip entry name: ${e.name}`)
    if (seen.has(e.name)) throw new Error(`duplicate zip entry: ${e.name}`)
    seen.add(e.name)
    const raw = typeof e.data === 'string' ? Buffer.from(e.data, 'utf8') : e.data
    const deflate = !STORE.test(e.name) && raw.length > 64
    const body = deflate ? deflateRawSync(raw, { level: 9 }) : raw
    const method = deflate ? 8 : 0
    const name = Buffer.from(e.name, 'utf8')
    const crc = crc32(raw)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)          // version needed
    local.writeUInt16LE(0x0800, 6)      // flags: UTF-8 names
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(time, 10)
    local.writeUInt16LE(date, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(body.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    locals.push(local, name, body)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(0x031e, 4)    // made by: Unix, 3.0
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt16LE(method, 10)
    central.writeUInt16LE(time, 12)
    central.writeUInt16LE(date, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(body.length, 20)
    central.writeUInt32LE(raw.length, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt16LE(0, 30)        // extra
    central.writeUInt16LE(0, 32)        // comment
    central.writeUInt16LE(0, 34)        // disk
    central.writeUInt16LE(0, 36)        // internal attrs
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38) // external attrs: a normal file, rw-r--r--
    central.writeUInt32LE(offset, 42)
    centrals.push(central, name)
    offset += local.length + name.length + body.length
  }
  const cd = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(cd.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, cd, end])
}

/** Reads a ZIP made by createZip (or any plain stored/deflated ZIP). Checks every CRC. */
export function readZip(zip: Buffer): Map<string, Buffer> {
  let eocd = -1
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 65535); i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('not a zip file')
  const count = zip.readUInt16LE(eocd + 10)
  let p = zip.readUInt32LE(eocd + 16)
  const out = new Map<string, Buffer>()
  for (let n = 0; n < count; n++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error('bad central directory')
    const method = zip.readUInt16LE(p + 10)
    const crc = zip.readUInt32LE(p + 16)
    const csize = zip.readUInt32LE(p + 20)
    const nlen = zip.readUInt16LE(p + 28), xlen = zip.readUInt16LE(p + 30), clen = zip.readUInt16LE(p + 32)
    const lho = zip.readUInt32LE(p + 42)
    const name = zip.subarray(p + 46, p + 46 + nlen).toString('utf8')
    const start = lho + 30 + zip.readUInt16LE(lho + 26) + zip.readUInt16LE(lho + 28)
    const body = zip.subarray(start, start + csize)
    const data = method === 8 ? inflateRawSync(body) : method === 0 ? Buffer.from(body) : null
    if (!data) throw new Error(`unsupported zip method ${method}`)
    if (crc32(data) !== crc) throw new Error(`bad crc for ${name}`)
    out.set(name, data)
    p += 46 + nlen + xlen + clen
  }
  return out
}
