export type LogFields = Record<string, string | number | boolean | null>;

function write(level: "info" | "warn" | "error", message: string, fields: LogFields): void {
  const payload = {
    level,
    message,
    timestamp: new Date().toISOString(),
    ...fields,
  };

  const line = `${JSON.stringify(payload)}\n`;
  if (level === "error") {
    process.stderr.write(line);
    return;
  }
  process.stdout.write(line);
}

export const logger = {
  info(message: string, fields: LogFields = {}): void {
    write("info", message, fields);
  },
  warn(message: string, fields: LogFields = {}): void {
    write("warn", message, fields);
  },
  error(message: string, fields: LogFields = {}): void {
    write("error", message, fields);
  },
};
