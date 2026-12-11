import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, UserRole } from '../src/generated/prisma/client.js';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({ adapter });

async function main() {
  const adminUserId = 'ADM-001';
  const adminPhone = '01700000000';
  const defaultPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@1234';
  const passwordHash = await bcrypt.hash(defaultPassword, 10);

  const adminUser = await prisma.user.upsert({
    where: { userId: adminUserId },
    update: {},
    create: {
      userId: adminUserId,
      phone: adminPhone,
      passwordHash,
      role: UserRole.ADMIN,
      isActive: true,
    },
  });

  const existingSetting = await prisma.institutionSetting.findFirst();
  if (!existingSetting) {
    await prisma.institutionSetting.create({
      data: {
        nameEn: 'Iqra Model Academy',
        nameBn: 'ইকরা মডেল একাডেমি',
        addressEn: 'Chandpur, Bangladesh',
        addressBn: 'চাঁদপুর, বাংলাদেশ',
        phone: adminPhone,
        smsAutoAttendanceEnabled: true,
      },
    });
  }

  console.log('✅ Seed completed:', {
    adminUserId: adminUser.userId,
    adminPhone: adminUser.phone,
  });
}

main()
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });