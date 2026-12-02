import "dotenv/config";
import { prisma } from "../lib/prisma";

async function main() {
  for (let i = 0; i < 3; i++) {
    const t = Date.now();
    await prisma.repository.findFirst();
    console.log("query", i + 1, "->", Date.now() - t, "ms");
  }
  await prisma.$disconnect();
}

main();