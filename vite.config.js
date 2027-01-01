import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Starts the Rust indexer (port 4174) together with `npm run dev`.
const indexer = {
  name: 'tsukine-indexer',
  apply: 'serve',
  configureServer(server) {
    const child = spawn('cargo', ['run', '--release'], {
      cwd: fileURLToPath(new URL('./indexer', import.meta.url)),
      stdio: 'inherit',
      env: { ...process.env, AWS_LC_SYS_PREBUILT_NASM: '1' },
    });
    child.on('error', () => server.config.logger.error('Indexer not started: install Rust from https://rustup.rs, then run npm run dev again.'));
    server.httpServer?.once('close', () => child.kill());
  },
};

export default { plugins: [indexer], server: { watch: { ignored: ['**/indexer/**', '**/release/**', '**/src-tauri/**'] }, proxy: { '/api': 'http://127.0.0.1:4174' } } };
