-- CreateEnum
CREATE TYPE "OverrideState" AS ENUM ('INHERIT', 'ALLOW', 'DENY');

-- CreateTable
CREATE TABLE "PermissionModule" (
    "id" TEXT NOT NULL,
    "moduleKey" TEXT NOT NULL,
    "moduleName" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "subSection" TEXT,
    "description" TEXT,
    "availableActions" JSONB,
    "isLocked" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PermissionModule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeePermissionOverride" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "moduleKey" TEXT NOT NULL,
    "viewState" "OverrideState" NOT NULL DEFAULT 'INHERIT',
    "createState" "OverrideState" NOT NULL DEFAULT 'INHERIT',
    "editState" "OverrideState" NOT NULL DEFAULT 'INHERIT',
    "deleteState" "OverrideState" NOT NULL DEFAULT 'INHERIT',
    "exportState" "OverrideState" NOT NULL DEFAULT 'INHERIT',
    "manageState" "OverrideState" NOT NULL DEFAULT 'INHERIT',
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeePermissionOverride_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PermissionModule_moduleKey_key" ON "PermissionModule"("moduleKey");

-- CreateIndex
CREATE INDEX "PermissionModule_category_idx" ON "PermissionModule"("category");

-- CreateIndex
CREATE INDEX "PermissionModule_displayOrder_idx" ON "PermissionModule"("displayOrder");

-- CreateIndex
CREATE INDEX "EmployeePermissionOverride_userId_idx" ON "EmployeePermissionOverride"("userId");

-- CreateIndex
CREATE INDEX "EmployeePermissionOverride_moduleKey_idx" ON "EmployeePermissionOverride"("moduleKey");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeePermissionOverride_userId_moduleKey_key" ON "EmployeePermissionOverride"("userId", "moduleKey");

-- AddForeignKey
ALTER TABLE "EmployeePermissionOverride" ADD CONSTRAINT "EmployeePermissionOverride_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
