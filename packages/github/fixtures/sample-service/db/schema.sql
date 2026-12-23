create table if not exists public.orders (
  id uuid primary key,
  status text not null
);

create table if not exists public.payment_tokens (
  id uuid primary key,
  order_id uuid not null references public.orders (id)
);
