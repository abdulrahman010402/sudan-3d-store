Bounded contexts (doc 4.1). Phase 1 implements iam, shipping (policy) and inventory (reservation).
catalog, orders, payments, notifications are empty on purpose; they arrive in later phases.
Modules talk through interfaces (see InventoryDb), never through each other's tables.
