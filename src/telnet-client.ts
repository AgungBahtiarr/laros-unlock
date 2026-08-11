import net from 'node:net';

export interface UnlockOptions {
  ip: string;
  snKey: string; // 6 digit last SN
  macKey: string; // 6 digit last MAC
  preconfig?: string; // default: IDN_XL
  timeoutMs?: number; // default: 30000ms
  onLog?: (msg: string) => void;
  onData?: (data: string) => void;
}

/**
 * Filter Telnet IAC (Interpret As Command) sequences & ANSI Escape codes
 */
function filterIacAndAnsi(buffer: Buffer): string {
  const result: number[] = [];
  let i = 0;
  while (i < buffer.length) {
    if (buffer[i] === 255) {
      // IAC byte
      if (i + 1 < buffer.length) {
        const cmd = buffer[i + 1];
        if (cmd >= 251 && cmd <= 254) {
          // WILL, WONT, DO, DONT (3 bytes sequence)
          i += 3;
          continue;
        } else if (cmd === 250) {
          // Subnegotiation start (SB ... SE)
          i += 2;
          while (i < buffer.length && buffer[i] !== 240) {
            i++;
          }
          i++; // skip SE (240)
          continue;
        }
      }
      i += 2;
    } else {
      result.push(buffer[i]);
      i++;
    }
  }
  const text = Buffer.from(result).toString('utf-8');
  // Strip ANSI color / cursor escape codes
  return text.replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '');
}

export async function enableTelnetViaHttp(ip: string, snKey: string, onLog?: (msg: string) => void): Promise<boolean> {
  const url = `http://${ip}/telnet?enable=1&key=${snKey}`;
  onLog?.(`Mengirim HTTP Request: GET ${url}`);

  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(10000),
    });
    onLog?.(`HTTP Response Status: ${res.status} ${res.statusText}`);
    return true;
  } catch (err: any) {
    onLog?.(`HTTP Enable Warning: ${err.message || err} (tetap mencoba koneksi Telnet...)`);
    return false;
  }
}

export function executeUnlockOnu(options: UnlockOptions): Promise<void> {
  const { ip, snKey, macKey, preconfig = 'IDN_XL', timeoutMs = 30000, onLog, onData } = options;

  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let accumulatedText = '';
    let isClosed = false;

    const cleanup = () => {
      isClosed = true;
      socket.destroy();
    };

    const sendCmd = (cmd: string) => {
      if (isClosed) return;
      socket.write(cmd + '\r\n');
    };

    const waitFor = (pattern: RegExp | string, stepTimeout = timeoutMs): Promise<string> => {
      return new Promise((res, rej) => {
        const startTime = Date.now();

        const check = () => {
          if (isClosed) {
            return rej(new Error('Koneksi Telnet terputus.'));
          }

          const isMatch = typeof pattern === 'string'
            ? accumulatedText.toLowerCase().includes(pattern.toLowerCase())
            : pattern.test(accumulatedText);

          if (isMatch) {
            const matchedContent = accumulatedText;
            accumulatedText = ''; // Clear buffer for next prompt match
            return res(matchedContent);
          }

          if (Date.now() - startTime > stepTimeout) {
            const lastTextSnippet = accumulatedText.trim().slice(-300) || '(tidak ada teks diterima)';
            return rej(
              new Error(
                `Timeout (${stepTimeout}ms) menunggu respon '${pattern}'.\nTeks terakhir yang diterima dari ONU:\n"${lastTextSnippet}"`
              )
            );
          }

          setTimeout(check, 100);
        };

        check();
      });
    };

    socket.setTimeout(timeoutMs + 10000);

    socket.on('connect', async () => {
      onLog?.(`Koneksi Telnet terhubung ke ${ip}:23`);

      try {
        // Step 1: Wait for Username prompt
        onLog?.('Menunggu prompt Username/Login...');
        await waitFor(/Username:|login:|u:/i, timeoutMs);
        onLog?.('Mengirim username: gpon');
        sendCmd('gpon');

        // Step 2: Wait for Password prompt
        onLog?.('Menunggu prompt Password...');
        await waitFor(/Password:|p:/i, timeoutMs);
        const telnetPass = `Fh@${macKey}`;
        onLog?.(`Mengirim password Telnet: ${telnetPass}`);
        sendCmd(telnetPass);

        // Step 3: Wait for User Shell prompt (e.g. > or # or WAP>)
        onLog?.('Menunggu Shell Prompt...');
        await waitFor(/[>#$]/, timeoutMs);
        onLog?.('Mengirim command: en');
        sendCmd('en');

        // Step 4: Wait for Enable Password prompt
        onLog?.('Menunggu prompt Password Enable...');
        await waitFor(/Password:|p:/i, timeoutMs);
        onLog?.(`Mengirim password Enable: ${telnetPass}`);
        sendCmd(telnetPass);

        // Step 5: Wait for Privilege prompt (# or >)
        onLog?.('Menunggu Privileged Prompt (#)...');
        await waitFor(/[>#$]/, timeoutMs);
        onLog?.('Mengirim command: cd factorydir');
        sendCmd('cd factorydir');

        // Step 6: Wait for prompt after cd factorydir
        onLog?.('Menunggu prompt setelah cd factorydir...');
        await waitFor(/[>#$]/, timeoutMs);
        const loadCmd = `load preconfig ${preconfig}`;
        onLog?.(`Mengirim command: ${loadCmd}`);
        sendCmd(loadCmd);

        // Step 7: Wait for prompt after load preconfig (increase timeout for flashing)
        onLog?.(`Menunggu proses '${loadCmd}' selesai...`);
        await waitFor(/[>#$]/, Math.max(timeoutMs, 45000));
        onLog?.('Mengirim command: reboot');
        sendCmd('reboot');

        // Delay to allow reboot command to be transmitted
        await new Promise((r) => setTimeout(r, 1500));
        cleanup();
        resolve();
      } catch (error: any) {
        cleanup();
        reject(error);
      }
    });

    socket.on('data', (data) => {
      const cleanData = filterIacAndAnsi(data);
      accumulatedText += cleanData;
      if (onData) onData(cleanData);
    });

    socket.on('timeout', () => {
      onLog?.('Socket Timeout');
      cleanup();
      reject(new Error(`Koneksi Telnet Socket Timeout (${timeoutMs}ms).`));
    });

    socket.on('error', (err) => {
      cleanup();
      reject(new Error(`Gagal membuat koneksi Telnet: ${err.message}`));
    });

    socket.on('close', () => {
      isClosed = true;
    });

    onLog?.(`Menghubungkan ke Telnet ${ip}:23...`);
    socket.connect(23, ip);
  });
}
