import * as fs from "fs";
import * as path from "path";

// ANSI color codes for terminal output
export const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    dim: '\x1b[2m',
    
    // Text colors
    black: '\x1b[30m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[37m',
    gray: '\x1b[90m',
    
    // Background colors
    bgBlack: '\x1b[40m',
    bgRed: '\x1b[41m',
    bgGreen: '\x1b[42m',
    bgYellow: '\x1b[43m',
    bgBlue: '\x1b[44m',
    bgMagenta: '\x1b[45m',
    bgCyan: '\x1b[46m',
    bgWhite: '\x1b[47m',
};

// Get timestamp in HH:MM:SS format
const getTimestamp = () => {
    const now = new Date();
    return `${colors.gray}[${now.toTimeString().split(' ')[0]}]${colors.reset}`;
};

// Helper functions for colorful logging with timestamps
export const log = {
    success: (msg: string) => console.log(`${getTimestamp()} ${colors.green}✓ ${msg}${colors.reset}`),
    error: (msg: string) => console.log(`${getTimestamp()} ${colors.red}✗ ${msg}${colors.reset}`),
    warning: (msg: string) => console.log(`${getTimestamp()} ${colors.yellow}⚠ ${msg}${colors.reset}`),
    info: (msg: string) => console.log(`${getTimestamp()} ${colors.cyan}ℹ ${msg}${colors.reset}`),
    debug: (msg: string) => console.log(`${getTimestamp()} ${colors.gray}${msg}${colors.reset}`),
    header: (msg: string) => console.log(`\n${colors.bright}${colors.blue}═══ ${msg} ═══${colors.reset}\n`),
    subheader: (msg: string) => console.log(`${colors.bright}${colors.cyan}─── ${msg} ───${colors.reset}`),
    whatsapp: (msg: string) => console.log(`${getTimestamp()} ${colors.green}📱 ${msg}${colors.reset}`),
    api: (msg: string) => console.log(`${getTimestamp()} ${colors.cyan}🌐 ${msg}${colors.reset}`),
    database: (msg: string) => console.log(`${getTimestamp()} ${colors.magenta}💾 ${msg}${colors.reset}`),
    scheduler: (msg: string) => console.log(`${getTimestamp()} ${colors.blue}⏰ ${msg}${colors.reset}`),
    campaign: (msg: string) => console.log(`${getTimestamp()} ${colors.yellow}📢 ${msg}${colors.reset}`),
    message: (msg: string) => console.log(`${getTimestamp()} ${colors.green}  → ${msg}${colors.reset}`),
};

// ---------------------------------------------------------------------------
// Debug trace logger
// ---------------------------------------------------------------------------

export interface DebugTrace {
    from: string;
    messageBody: string;
    inboxMessageId?: string;
    startedAt: string;
    steps: { step: string; result: string; data?: unknown }[];
    outcome: "sent" | "skipped" | "error" | "pending";
    error?: string;
    finishedAt?: string;
}

export const addDebugStep = (debugModeOn: boolean, trace: DebugTrace, step: string, result: string, data?: unknown) => {
    trace.steps.push({ step, result, data });
    if (debugModeOn) {
        const dataSummary = data !== undefined
            ? ` | data: ${JSON.stringify(data).slice(0, 120)}`
            : "";
        log.info(`[AutoWA:DEBUG] [${step}] ${result}${dataSummary}`);
    }
};

export const writeDebugReport = (debugModeOn: boolean, trace: DebugTrace) => {
    if (!debugModeOn) return;
    try {
        trace.finishedAt = new Date().toISOString();
        const dir = path.join(process.cwd(), "debug-logs");
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

        const slug = trace.from.replace(/[^a-z0-9]/gi, "_");
        const ts = trace.startedAt.replace(/[:.]/g, "-");
        const filePath = path.join(dir, `wa-automation-${ts}-${slug}.md`);

        const statusIcon = trace.outcome === "sent" ? "✅" : trace.outcome === "skipped" ? "⏭️" : trace.outcome === "error" ? "❌" : "⏳";

        let md = `# WhatsApp Automation Debug Report ${statusIcon}\n\n`;
        md += `| Field | Value |\n|---|---|\n`;
        md += `| **From** | \`${trace.from}\` |\n`;
        md += `| **Inbox Message ID** | \`${trace.inboxMessageId ?? "none"}\` |\n`;
        md += `| **Started At** | ${trace.startedAt} |\n`;
        md += `| **Finished At** | ${trace.finishedAt} |\n`;
        md += `| **Outcome** | ${statusIcon} ${trace.outcome.toUpperCase()} |\n\n`;

        md += `## Message\n\`\`\`\n${trace.messageBody}\n\`\`\`\n\n`;

        if (trace.error) {
            md += `## ❌ Error\n\`\`\`\n${trace.error}\n\`\`\`\n\n`;
        }

        md += `## Execution Steps\n\n`;
        trace.steps.forEach((s, i) => {
            md += `### Step ${i + 1}: ${s.step}\n`;
            md += `- **Result:** ${s.result}\n`;
            if (s.data !== undefined) {
                md += `- **Data:**\n\`\`\`json\n${JSON.stringify(s.data, null, 2)}\n\`\`\`\n`;
            }
            md += "\n";
        });

        fs.writeFileSync(filePath, md, "utf-8");
        log.info(`[AutoWA:DEBUG] Report written → debug-logs/${path.basename(filePath)}`);
    } catch (err) {
        log.error(`[AutoWA:DEBUG] Failed to write debug report: ${err instanceof Error ? err.message : String(err)}`);
    }
};
