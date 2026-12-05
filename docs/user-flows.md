# User flows

The [deployed frontend prototype](https://medilink.cseju.cloud/) demonstrates these flows; the Figma file is kept as a secondary design reference. All services in the prototype are simulations.

## 1. Medicine: search and reserve

```mermaid
flowchart LR
  A[Search brand or generic name, strength, quantity] --> B[Compare nearby pharmacies with full stock]
  B --> C[Reserve for pickup or order courier delivery]
  C --> D[Pharmacy accepts and prepares the order]
  D --> E[Patient tracks the order until completed]
```

- A partial match never silently satisfies a full-quantity request.
- Prescription-required products wait for pharmacist review.
- Cold-chain and restricted products are pickup-only.

## 2. Blood: request and match

```mermaid
flowchart LR
  A[Patient requests blood at a chosen hospital or blood bank] --> B[Institution verifies the request]
  B --> C[Nearby opted-in donors are alerted]
  C --> D[A donor accepts]
  D --> E[Facility screens and confirms the donation]
  E --> F[Request closes]
```

- Only verified, active requests are visible to donors.
- Donor identities and exact locations are never public.
- Urgent clinical needs must be directed to the hospital or emergency service. The app cannot guarantee blood availability.

## 3. Pharmacy: sell and restock

```mermaid
flowchart LR
  A[Sell at the POS or adjust stock] --> B[Inventory syncs, patients see it instantly]
  B --> C[Accept and fulfil online orders]
  C --> D[Restock from distributors through B2B]
```

- Available stock equals sellable on-hand stock minus active reservations.
- Expired stock is excluded from searchable availability.
