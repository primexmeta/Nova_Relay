#!/usr/bin/env node
// Runs before `npm start`, `npm run dev` and `npm run build`: an older Node fails later with errors that hide the cause
// (Node 18: "ReferenceError: File is not defined" from undici; Node 20: node:sqlite missing).
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
    console.error(`\n\x1b[31m✗ Nova Relay needs Node.js 22.13 or newer; this is ${process.version}.\x1b[0m`);
    console.error("  Debian/Ubuntu: curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs");
    console.error("  nvm:           nvm install 22 && nvm use 22");
    console.error("  Then:          rm -rf node_modules && npm run setup\n");
    process.exit(1);
}
