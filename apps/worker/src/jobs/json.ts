import type { Json } from "@devintel/database";

export function asJson(value: unknown): Json {
  return JSON.parse(JSON.stringify(value)) as Json;
}
