import prisma from "../src/prisma.js";

async function main() {
  const count = await prisma.chatMessage.count();
  const lastMessages = await prisma.chatMessage.findMany({ take: 5, orderBy: { createdAt: 'desc' } });
  console.log("Total Messages:", count);
  console.log("Last 5:", lastMessages);
}

main();
