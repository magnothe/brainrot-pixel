// Roda o Vitest a partir da pasta com a letra do drive em maiúscula.
// No Windows, o terminal do VS Code abre a pasta como "c:\..." (minúscula); com isso o Vitest carrega
// duas cópias de si mesmo e todo teste quebra no `describe` com
// "Cannot read properties of undefined (reading 'config')".
import { spawn } from 'node:child_process';
import { join } from 'node:path';

const cwd = process.cwd().replace(/^[a-z](?=:[\\/])/, (d) => d.toUpperCase());
const bin = join(cwd, 'node_modules', 'vitest', 'vitest.mjs');
const child = spawn(process.execPath, [bin, ...process.argv.slice(2)], { cwd, stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 1));
