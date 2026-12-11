CREATE TABLE "CanteenShift" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "openedById" TEXT,
    "closedById" TEXT,
    "teamId" TEXT,
    "openedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" DATETIME,
    "revision" INTEGER NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX "CanteenShift_active_key" ON "CanteenShift" ((1)) WHERE "closedAt" IS NULL;

CREATE TABLE "CanteenShiftMember" (
    "shiftId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    PRIMARY KEY ("shiftId", "userId"),
    CONSTRAINT "CanteenShiftMember_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "CanteenShift" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "CanteenShiftChange" (
    "shiftId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "roster" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("shiftId", "revision"),
    CONSTRAINT "CanteenShiftChange_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "CanteenShift" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

INSERT INTO "CanteenShift" ("id", "openedById", "openedAt")
SELECT 'legacy-open-shift',
       (SELECT u."id" FROM "User" u WHERE LOWER(u."email") = LOWER(s."updatedBy") ORDER BY u."id" LIMIT 1),
       COALESCE(s."openedAt", s."updatedAt")
FROM "CanteenSettings" s
WHERE s."id" = 'default' AND s."isOpen" = 1;

INSERT INTO "CanteenShiftMember" ("shiftId", "userId")
SELECT "id", "openedById" FROM "CanteenShift" WHERE "openedById" IS NOT NULL;
