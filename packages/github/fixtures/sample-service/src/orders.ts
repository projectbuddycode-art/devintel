export type Order = {
  id: string;
  status: "open" | "paid";
};

export async function listOrders(): Promise<Order[]> {
  return [];
}

export class OrderService {
  find(id: string): Order | null {
    return id ? null : null;
  }
}
