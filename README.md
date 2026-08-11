# 🔓 FiberHome ONU Unlocker CLI (Bun)

Tools CLI interaktif untuk unlock ONU FiberHome menggunakan runtime [Bun](https://bun.sh).

## 🚀 Fitur

- **Interactive Prompts**: Input IP ONU, SN (Serial Number), dan MAC Address dengan validasi otomatis.
- **Auto Extract Key**: Otomatis mengekstrak 6 digit terakhir dari SN dan MAC Address (meskipun dimasukkan SN/MAC lengkap dengan format titik dua `:` atau strip `-`).
- **HTTP Enable Telnet**: Mengaktifkan service Telnet via HTTP endpoint ONU (`/telnet?enable=1&key=XXXXXX`).
- **Automated Telnet Session**: Otomatis login `gpon`, masuk mode `en`, pindah ke `cd factorydir`, jalankan `load preconfig IDN_XL`, dan `reboot`.

## 📦 Cara Penggunaan

### 1. Jalankan Langsung dengan Bun

```bash
bun start
# atau
bun run index.ts
```

### 2. (Opsional) Link Global CLI

```bash
bun link
onu-unlock
```

---

## 🛠️ Langkah-Langkah Otomasi

1. HTTP GET ke `http://[IP]/telnet?enable=1&key=[6 DIGIT SN]`
2. Telnet ke `[IP]:23`
3. Username: `gpon`
4. Password: `Fh@[6 DIGIT MAC]`
5. Command: `en`
6. Password: `Fh@[6 DIGIT MAC]`
7. Command: `cd factorydir`
8. Command: `load preconfig IDN_XL`
9. Command: `reboot`
