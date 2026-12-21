import { prisma } from "../src/lib/db";

async function main() {
  const posts = await prisma.post.findMany({
    select: { id: true, title: true, image: true },
    take: 15,
    orderBy: { createdAt: "desc" },
  });
  console.table(
    posts.map((x) => ({
      id: x.id,
      title: x.title?.slice(0, 25),
      image: x.image?.slice(0, 55),
    }))
  );
  await prisma.$disconnect();
}

main();
