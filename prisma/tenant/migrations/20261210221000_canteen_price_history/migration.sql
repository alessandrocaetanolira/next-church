CREATE TABLE "CanteenPriceChange" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "productId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "previousPrice" REAL NOT NULL,
    "price" REAL NOT NULL,
    "previousCost" REAL NOT NULL,
    "cost" REAL NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "CanteenPriceChange_createdAt_idx" ON "CanteenPriceChange"("createdAt");
CREATE INDEX "CanteenPriceChange_productId_createdAt_idx" ON "CanteenPriceChange"("productId", "createdAt");
