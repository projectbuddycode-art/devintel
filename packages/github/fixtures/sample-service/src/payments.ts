export async function tokenizeCard(pan: string): Promise<string> {
  return `tok_${pan.slice(-4)}`;
}

export const GATEWAY_URL = "https://payments.example/tokenize";
