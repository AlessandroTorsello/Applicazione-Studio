#!/usr/bin/env python3
"""Aggiunge <uses-permission> al manifest binario (AXML) di android/base senza ricompilarlo.

Uso: python3 android/aggiungi_permessi.py android/base/AndroidManifest.xml android.permission.RECORD_AUDIO ...
I permessi già presenti non si duplicano. Gli elementi vanno subito prima di <application>."""
import struct, sys

ANDROID_NS = 'http://schemas.android.com/apk/res/android'
ATTR_NAME = 0x01010003


def leggi_pool(b, off):
    _t, hsize, csize = struct.unpack_from('<HHI', b, off)
    nstr, nsty, flags, sstart, ystart = struct.unpack_from('<IIIII', b, off + 8)
    if nsty:
        sys.exit('pool con stili: non previsto')
    offs = struct.unpack_from('<%dI' % nstr, b, off + hsize)
    utf8 = bool(flags & 0x100)
    out = []
    for o in offs:
        p = off + sstart + o
        if utf8:
            def ln(p):
                return (((b[p] & 0x7f) << 8) | b[p + 1], p + 2) if b[p] & 0x80 else (b[p], p + 1)
            _c, p = ln(p); n, p = ln(p)
            out.append(b[p:p + n].decode('utf-8'))
        else:
            n = struct.unpack_from('<H', b, p)[0]; p += 2
            if n & 0x8000:
                n = ((n & 0x7fff) << 16) | struct.unpack_from('<H', b, p)[0]; p += 2
            out.append(b[p:p + 2 * n].decode('utf-16-le'))
    return out, flags, csize


def scrivi_pool(strs, flags):
    utf8 = bool(flags & 0x100)
    blob = bytearray(); offs = []
    for s in strs:
        offs.append(len(blob))
        if utf8:
            e = s.encode('utf-8')
            ln = lambda n: bytes([n]) if n < 0x80 else bytes([0x80 | (n >> 8), n & 0xff])
            blob += ln(len(s)) + ln(len(e)) + e + b'\0'
        else:
            e = s.encode('utf-16-le')
            blob += struct.pack('<H', len(s)) + e + b'\0\0'
    while len(blob) % 4:
        blob += b'\0'
    hsize = 28
    sstart = hsize + 4 * len(strs)
    csize = sstart + len(blob)
    return struct.pack('<HHIIIIII', 1, hsize, csize, len(strs), 0, flags, sstart, 0) + \
        struct.pack('<%dI' % len(strs), *offs) + bytes(blob)


def main(path, perms):
    b = open(path, 'rb').read()
    assert struct.unpack_from('<HH', b, 0) == (3, 8)
    pool_off = 8
    strs, flags, pool_size = leggi_pool(b, pool_off)
    rest = b[pool_off + pool_size:]
    # mappa delle risorse
    t, h, rsize = struct.unpack_from('<HHI', rest, 0)
    assert t == 0x0180
    resmap = list(struct.unpack_from('<%dI' % ((rsize - h) // 4), rest, h))
    i_name = next(i for i, r in enumerate(resmap) if r == ATTR_NAME)
    assert strs[i_name] == 'name'
    i_ns = strs.index(ANDROID_NS)
    # permessi già presenti
    nodes = rest[rsize:]
    presenti = set(); off = 0; ins_at = None
    while off < len(nodes):
        ct, ch, cs = struct.unpack_from('<HHI', nodes, off)
        if ct == 0x0102:
            name = strs[struct.unpack_from('<I', nodes, off + 20)[0]]
            if name == 'application' and ins_at is None:
                ins_at = off
            if name == 'uses-permission':
                a_start, a_size, a_count = struct.unpack_from('<HHH', nodes, off + 24)
                for k in range(a_count):
                    a = off + 16 + a_start + k * a_size
                    _ns, nm, raw = struct.unpack_from('<III', nodes, a)
                    if nm == i_name:
                        presenti.add(strs[raw])
        off += cs
    nuovi = [p for p in perms if p not in presenti]
    if not nuovi:
        print('niente da aggiungere'); return
    def idx(s):
        if s not in strs:
            strs.append(s)
        return strs.index(s)
    i_tag = idx('uses-permission')
    chunk = bytearray()
    for p in nuovi:
        iv = idx(p)
        chunk += struct.pack('<HHIII', 0x0102, 16, 36 + 20, 1, 0xFFFFFFFF)
        chunk += struct.pack('<IIHHHHHH', 0xFFFFFFFF, i_tag, 20, 20, 1, 0, 0, 0)
        chunk += struct.pack('<IIIHBBI', i_ns, i_name, iv, 8, 0, 0x03, iv)
        chunk += struct.pack('<HHIIIII', 0x0103, 16, 24, 1, 0xFFFFFFFF, 0xFFFFFFFF, i_tag)
    nodes = nodes[:ins_at] + bytes(chunk) + nodes[ins_at:]
    body = scrivi_pool(strs, flags) + rest[:rsize] + nodes
    out = struct.pack('<HHI', 3, 8, 8 + len(body)) + body
    open(path, 'wb').write(out)
    print('aggiunti:', ', '.join(nuovi))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
