-- CreateTable
CREATE TABLE "TeacherProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameBn" TEXT NOT NULL,
    "designationEn" TEXT NOT NULL DEFAULT 'Assistant Teacher',
    "designationBn" TEXT NOT NULL DEFAULT 'সহকারী শিক্ষক',
    "qualification" TEXT,
    "department" TEXT,
    "institution" TEXT,
    "photoUrl" TEXT,
    "portfolioUrl" TEXT,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeacherProfile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TeacherProfile_userId_key" ON "TeacherProfile"("userId");

-- CreateIndex
CREATE INDEX "TeacherProfile_isPublic_orderIndex_idx" ON "TeacherProfile"("isPublic", "orderIndex");

-- CreateIndex
CREATE INDEX "TeacherProfile_department_idx" ON "TeacherProfile"("department");

-- AddForeignKey
ALTER TABLE "TeacherProfile" ADD CONSTRAINT "TeacherProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
