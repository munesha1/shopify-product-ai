-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ProductDraft" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "features" JSONB,
    "seoTags" JSONB,
    "variants" JSONB NOT NULL,
    "price" REAL NOT NULL DEFAULT 0,
    "images" JSONB,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_ProductDraft" ("createdAt", "description", "features", "id", "seoTags", "status", "title", "updatedAt", "variants") SELECT "createdAt", "description", "features", "id", "seoTags", "status", "title", "updatedAt", "variants" FROM "ProductDraft";
DROP TABLE "ProductDraft";
ALTER TABLE "new_ProductDraft" RENAME TO "ProductDraft";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
