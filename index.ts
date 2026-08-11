#!/usr/bin/env bun
import { intro, outro, text, spinner, cancel, isCancel, confirm } from '@clack/prompts';
import pc from 'picocolors';
import { extractSnKey, extractMacKey, isValidIp } from './src/utils';
import { enableTelnetViaHttp, executeUnlockOnu } from './src/telnet-client';

async function main() {
  console.clear();

  intro(pc.bgCyan(pc.black(' 🔓 FIBERHOME ONU UNLOCKER CLI (BUN) ')));

  // Check CLI arguments for debug flag
  const isDebug = process.argv.includes('--debug') || process.argv.includes('-v');

  // 1. Prompt Input IP
  const ipInput = await text({
    message: 'Masukkan IP Address ONU:',
    placeholder: '192.168.1.1',
    defaultValue: '192.168.1.1',
    validate(value) {
      if (value && !isValidIp(value)) return 'Format IP Address tidak valid! (contoh: 192.168.1.1)';
    },
  });

  if (isCancel(ipInput)) {
    cancel('Proses dibatalkan.');
    process.exit(0);
  }

  // 2. Prompt Input SN
  const snInput = await text({
    message: 'Masukkan Serial Number (SN) ONU atau 6 digit terakhir SN:',
    placeholder: 'contoh: FHTT12345678 atau 345678',
    validate(value) {
      if (!value || value.trim().length < 6) return 'SN / Key harus memiliki minimal 6 digit!';
    },
  });

  if (isCancel(snInput)) {
    cancel('Proses dibatalkan.');
    process.exit(0);
  }

  // 3. Prompt Input MAC
  const macInput = await text({
    message: 'Masukkan MAC Address ONU atau 6 digit terakhir MAC:',
    placeholder: 'contoh: A1:B2:C3:D4:E5:F6 atau D4E5F6',
    validate(value) {
      const clean = value.replace(/[^a-zA-Z0-9]/g, '');
      if (!clean || clean.length < 6) return 'MAC Address harus memiliki minimal 6 karakter alfanumerik!';
    },
  });

  if (isCancel(macInput)) {
    cancel('Proses dibatalkan.');
    process.exit(0);
  }

  // Process Keys
  const targetIp = (ipInput as string).trim();
  const snKey = extractSnKey(snInput as string);
  const macKey = extractMacKey(macInput as string);
  const preconfig = 'IDN_XL';

  console.log('\n' + pc.gray('─'.repeat(45)));
  console.log(pc.bold(pc.yellow('📋 Ringkasan Parameter:')));
  console.log(`  • IP ONU           : ${pc.cyan(targetIp)}`);
  console.log(`  • 6 Digit SN Key   : ${pc.cyan(snKey)}`);
  console.log(`  • 6 Digit MAC Key  : ${pc.cyan(macKey)}`);
  console.log(`  • Password Telnet  : ${pc.cyan('Fh@' + macKey)}`);
  console.log(`  • Preconfig Profile: ${pc.cyan(preconfig)}`);
  console.log(pc.gray('─'.repeat(45)) + '\n');

  const s = spinner();

  // Step 1: Enable Telnet via HTTP
  s.start(`[1/2] Mengirim permintaan HTTP untuk mengaktifkan Telnet (${targetIp})...`);
  await enableTelnetViaHttp(targetIp, snKey, (msg) => {
    s.message(`[1/2] ${msg}`);
  });
  s.stop(pc.green('✔ Permintaan HTTP Enable Telnet terkirim.'));

  // Step 2: Telnet unlock process
  s.start(`[2/2] Membuka Telnet & mengeksekusi script unlock ONU...`);

  try {
    await executeUnlockOnu({
      ip: targetIp,
      snKey,
      macKey,
      preconfig,
      timeoutMs: 45000, // Increased timeout to 45 seconds per step
      onLog: (msg) => {
        s.message(`[2/2] ${msg}`);
      },
      onData: (data) => {
        if (isDebug) {
          process.stdout.write(pc.dim(data));
        }
      },
    });

    s.stop(pc.green('✔ Eksekusi command Telnet berhasil!'));

    outro(
      pc.bgGreen(pc.black(' 🎉 UNLOCK BERHASIL! ')) +
      '\n' +
      pc.green(`ONU FiberHome pada ${targetIp} sedang diproses reboot dengan preconfig ${preconfig}.`)
    );
  } catch (err: any) {
    s.stop(pc.red('❌ Eksekusi Telnet Gagal!'));
    console.error('\n' + pc.red(`Detail Error:\n${err.message || err}`));
    if (!isDebug) {
      console.log(pc.gray('\nTip: Jalankan dengan flag --debug untuk melihat log respon Telnet secara detail:'));
      console.log(pc.cyan('bun start -- --debug\n'));
    }
    cancel('Proses unlock gagal.');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(pc.red('Fatal error:'), err);
  process.exit(1);
});