import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  const password = await bcrypt.hash('password123', 10);

  const user1 = await prisma.user.create({
    data: {
      username: 'testuser1',
      email: 'test1@example.com',
      passwordHash: password,
    },
  });

  const user2 = await prisma.user.create({
    data: {
      username: 'testuser2',
      email: 'test2@example.com',
      passwordHash: password,
    },
  });

  console.log('Created test users:', { user1, user2 });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });