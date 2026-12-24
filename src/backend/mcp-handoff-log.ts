import type { McpServerConfig } from "@openbot/contracts/ipc";
import { type McpValueNames, mcpModelTextValues, mcpSecretValues, mcpValueNames } from "./mcp-redaction";

export class McpHandoffLog {
  readonly #names = new Set<string>();
  readonly #values = new Set<string>();
  readonly #modelTextValues = new Set<string>();
  readonly #plainValues = new Set<string>();
  readonly #secretValues = new Set<string>();
  #modelTextRevision = 0;

  record(configs: readonly McpServerConfig[]): McpServerConfig[] {
    for (const config of configs) this.#names.add(config.name);
    for (const value of mcpSecretValues(configs)) this.#values.add(value);
    for (const value of mcpModelTextValues(configs)) this.#addModelTextValue(this.#modelTextValues, value);
    const { plain, secret } = mcpValueNames(configs);
    for (const value of plain) this.#addModelTextValue(this.#plainValues, value);
    for (const value of secret) this.#addModelTextValue(this.#secretValues, value);
    return [...configs];
  }

  recordSecret(value: string): void {
    if (value.length < 4) return;
    this.#values.add(value);
    this.#addModelTextValue(this.#modelTextValues, value);
    this.#addModelTextValue(this.#secretValues, value);
  }

  #addModelTextValue(values: Set<string>, value: string): void {
    if (values.has(value)) return;
    values.add(value);
    this.#modelTextRevision += 1;
  }

  modelTextRevision(): number {
    return this.#modelTextRevision;
  }

  names(): string[] {
    return [...this.#names];
  }

  values(): string[] {
    return [...this.#values];
  }

  modelTextValues(): string[] {
    return [...this.#modelTextValues];
  }

  valueNames(): McpValueNames {
    return { plain: this.#plainValues, secret: this.#secretValues };
  }
}
