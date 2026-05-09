-- CreateTable
CREATE TABLE "Analytics" (
    "id" SERIAL NOT NULL,
    "totalViews" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Analytics_pkey" PRIMARY KEY ("id")
);
