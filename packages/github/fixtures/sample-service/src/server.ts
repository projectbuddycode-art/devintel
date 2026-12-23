import express from "express";
import { tokenizeCard } from "./payments";
import { listOrders } from "./orders";

export const app = express();

app.get("/health", (_request, response) => {
  response.json({ ok: true });
});

app.post("/payments/tokenize", async (request, response) => {
  const token = await tokenizeCard(String(request.body.card));
  response.json({ token });
});

app.get("/orders", async (_request, response) => {
  response.json(await listOrders());
});

export function startServer(): void {
  app.listen(3001);
}
