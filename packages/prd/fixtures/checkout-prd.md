# Checkout Edge PRD

Returning customers should complete payment without handling raw card data.

## Business objectives

- OBJ-1 Reduce checkout drop-off for returning customers.
- OBJ-2 Support saved payment methods without storing PAN data in our systems.

## Requirements

- REQ-1 The checkout service shall tokenize cards through the payment gateway.
- REQ-2 The checkout service shall not persist raw card numbers.
- REQ-3 Returning customers shall complete payment in two clicks.

## Acceptance criteria

- REQ-1: Given a valid card, when the shopper submits payment, then a token is stored instead of PAN.
- REQ-2: Given a payment request, when persistence occurs, then no PAN fields are written.

## Business rules

- BR-1 Refunds over 500 require a supervisor approval.
- BR-2 Guest checkout is allowed only for digital goods.

## Workflows

1. Shopper reviews cart
2. Shopper authenticates or continues as guest
3. Shopper submits payment
4. Gateway returns a token
5. Order is confirmed

## Dependencies

- DEP-1 Payment gateway tokenization API
- DEP-2 Identity service session tokens

## Open questions

- TBD: Whether Apple Pay is in scope for v1.
