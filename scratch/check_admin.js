import prisma from "../src/prisma.js";

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: "admin" } });
  console.log("Admin User:", admin);
}

main();
