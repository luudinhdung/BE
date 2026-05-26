import prisma from "../src/prisma.js";

async function main() {
  const result = await prisma.chatMessage.updateMany({
    where: { receiverId: 1 },
    data: { receiverId: 2 }
  });
  console.log("Updated messages count:", result.count);
}

main();
