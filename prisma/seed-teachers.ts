import bcrypt from 'bcryptjs';
import { UserRole } from '../src/generated/prisma/enums.js';
import { prisma } from '../src/lib/prisma.js';

interface TeacherSeedItem {
  userId: string;
  phone: string;
  orderIndex: number;
  nameEn: string;
  nameBn: string;
  designationEn: string;
  designationBn: string;
  qualification: string | null;
  department: string | null;
  institution: string | null;
  photoUrl: string | null;
  portfolioUrl: string | null;
  permissions: {
    canCollectFee: boolean;
    canTakeAttendance: boolean;
    canManageResults: boolean;
    canSendSms: boolean;
  };
}

const DEFAULT_PERMISSIONS = {
  canCollectFee: false,
  canTakeAttendance: true,
  canManageResults: false,
  canSendSms: false,
};

const TEACHERS_SEED: TeacherSeedItem[] = [
  {
    userId: 'TCH-001',
    phone: '01700000101',
    orderIndex: 1,
    nameEn: 'Monsur Ahmed',
    nameBn: 'মনসুর আহমেদ',
    designationEn: 'Principal',
    designationBn: 'অধ্যক্ষ',
    qualification: 'BSc. (Honors), MSc.',
    department: 'Geography and Environment',
    institution: 'Jahangirnagar University',
    photoUrl: null,
    portfolioUrl: null,
    permissions: {
      canCollectFee: true,
      canTakeAttendance: true,
      canManageResults: true,
      canSendSms: true,
    },
  },
  {
    userId: 'TCH-002',
    phone: '01700000102',
    orderIndex: 2,
    nameEn: 'Shaun Hossain',
    nameBn: 'শাউন হোসাইন',
    designationEn: 'Assistant Teacher',
    designationBn: 'সহকারী শিক্ষক',
    qualification: 'BSc. (Honors)',
    department: 'Information and Communication Engineering',
    institution: 'Noakhali Science and Technology University',
    photoUrl: null,
    portfolioUrl: null,
    permissions: {
      canCollectFee: false,
      canTakeAttendance: true,
      canManageResults: true,
      canSendSms: false,
    },
  },
  {
    userId: 'TCH-003',
    phone: '01700000103',
    orderIndex: 3,
    nameEn: 'Mousumi Akter',
    nameBn: 'মৌসুমী আক্তার',
    designationEn: 'Assistant Teacher',
    designationBn: 'সহকারী শিক্ষক',
    qualification: 'BA (Honors) & MA',
    department: 'English',
    institution: 'Dhaka Mohanagar Mohila College',
    photoUrl: null,
    portfolioUrl: null,
    permissions: DEFAULT_PERMISSIONS,
  },
  {
    userId: 'TCH-004',
    phone: '01700000104',
    orderIndex: 4,
    nameEn: 'Halima',
    nameBn: 'হালিমা',
    designationEn: 'Assistant Teacher',
    designationBn: 'সহকারী শিক্ষক',
    qualification: 'BSS (Honors) & MSS',
    department: 'Economics',
    institution: 'Jagannath University',
    photoUrl: null,
    portfolioUrl: null,
    permissions: DEFAULT_PERMISSIONS,
  },
  {
    userId: 'TCH-005',
    phone: '01700000105',
    orderIndex: 5,
    nameEn: 'Sohagi Akter',
    nameBn: 'সোহাগী আক্তার',
    designationEn: 'Assistant Teacher',
    designationBn: 'সহকারী শিক্ষক',
    qualification: 'BSc & MSc',
    department: 'Zoology',
    institution: 'Khilgaon Model College',
    photoUrl: null,
    portfolioUrl: null,
    permissions: DEFAULT_PERMISSIONS,
  },
  {
    userId: 'TCH-006',
    phone: '01700000106',
    orderIndex: 6,
    nameEn: 'Samina Jahan Iva',
    nameBn: 'সামিনা জাহান ইভা',
    designationEn: 'Assistant Teacher',
    designationBn: 'সহকারী শিক্ষক',
    qualification: 'BSS (Honors) & MSS',
    department: 'Sociology',
    institution: 'Eden Mohila College',
    photoUrl: null,
    portfolioUrl: null,
    permissions: DEFAULT_PERMISSIONS,
  },
  {
    userId: 'TCH-007',
    phone: '01700000107',
    orderIndex: 7,
    nameEn: 'Zannatul Naim Shathi',
    nameBn: 'জান্নাতুল নাঈম সাথী',
    designationEn: 'Assistant Teacher',
    designationBn: 'সহকারী শিক্ষক',
    qualification: 'BSS (Honors) & MSS',
    department: 'Sociology',
    institution: 'Eden Mohila College',
    photoUrl: null,
    portfolioUrl: null,
    permissions: DEFAULT_PERMISSIONS,
  },
  {
    userId: 'TCH-008',
    phone: '01700000108',
    orderIndex: 8,
    nameEn: 'Khadiza Akter',
    nameBn: 'খাদিজা আক্তার',
    designationEn: 'Assistant Teacher',
    designationBn: 'সহকারী শিক্ষক',
    qualification: "BSS & MSS; Master's in Library Science",
    department: 'Islamic Studies',
    institution: 'Govt. Tolaram College',
    photoUrl: null,
    portfolioUrl: null,
    permissions: DEFAULT_PERMISSIONS,
  },
  {
    userId: 'TCH-009',
    phone: '01700000109',
    orderIndex: 9,
    nameEn: 'Hafez Mohammad Rakibul Islam',
    nameBn: 'হাফেজ মোহাম্মদ রাকিবুল ইসলাম',
    designationEn: 'Assistant Teacher',
    designationBn: 'সহকারী শিক্ষক',
    qualification: 'Sharhe Beqaya Jamat',
    department: 'Islamic Studies',
    institution: 'Jamiya Ibrahimia Ujani Madrasha',
    photoUrl: null,
    portfolioUrl: null,
    permissions: DEFAULT_PERMISSIONS,
  },
  {
    userId: 'TCH-010',
    phone: '01700000110',
    orderIndex: 10,
    nameEn: 'Rabbi Khan',
    nameBn: 'রাব্বি খান',
    designationEn: 'Assistant Teacher',
    designationBn: 'সহকারী শিক্ষক',
    qualification: 'BBS & MBS (Ongoing)',
    department: 'Accounting',
    institution: 'Govt. Tolaram College',
    photoUrl: null,
    portfolioUrl: null,
    permissions: DEFAULT_PERMISSIONS,
  },
  {
    userId: 'TCH-011',
    phone: '01700000111',
    orderIndex: 11,
    nameEn: 'Momotaj Akter',
    nameBn: 'মমতাজ আক্তার',
    designationEn: 'Assistant Teacher',
    designationBn: 'সহকারী শিক্ষক',
    qualification: 'BSS & MSS',
    department: 'Political Science',
    institution: 'Govt. Tolaram College',
    photoUrl: null,
    portfolioUrl: null,
    permissions: DEFAULT_PERMISSIONS,
  },
  {
    userId: 'TCH-012',
    phone: '01700000112',
    orderIndex: 12,
    nameEn: 'Momena Akter Afroza',
    nameBn: 'মোমেনা আক্তার আফরোজা',
    designationEn: 'Assistant Teacher',
    designationBn: 'সহকারী শিক্ষক',
    qualification: 'BA (Honors)',
    department: null,
    institution: 'Chengarchar Govt. College',
    photoUrl: null,
    portfolioUrl: null,
    permissions: DEFAULT_PERMISSIONS,
  },
  {
    userId: 'TCH-013',
    phone: '01700000113',
    orderIndex: 13,
    nameEn: 'Trishna Rani Shil',
    nameBn: 'তৃষ্ণা রানী শীল',
    designationEn: 'Assistant Teacher',
    designationBn: 'সহকারী শিক্ষক',
    qualification: 'Bachelor of Science',
    department: null,
    institution: 'National University',
    photoUrl: null,
    portfolioUrl: null,
    permissions: DEFAULT_PERMISSIONS,
  },
];

async function main() {
  const initialPasswordHash = await bcrypt.hash(
    process.env.SEED_TEACHER_PASSWORD ?? 'Teacher@1234',
    10,
  );

  for (const teacher of TEACHERS_SEED) {
    const user = await prisma.user.upsert({
      where: { userId: teacher.userId },
      update: {
        isActive: true,
      },
      create: {
        userId: teacher.userId,
        phone: teacher.phone,
        passwordHash: initialPasswordHash,
        role: UserRole.TEACHER,
        isActive: true,
      },
    });

    await prisma.teacherPermission.upsert({
      where: { userId: user.id },
      update: teacher.permissions,
      create: {
        userId: user.id,
        ...teacher.permissions,
      },
    });

    await prisma.teacherProfile.upsert({
      where: { userId: user.id },
      update: {
        nameEn: teacher.nameEn,
        nameBn: teacher.nameBn,
        designationEn: teacher.designationEn,
        designationBn: teacher.designationBn,
        qualification: teacher.qualification,
        department: teacher.department,
        institution: teacher.institution,
        photoUrl: teacher.photoUrl,
        portfolioUrl: teacher.portfolioUrl,
        orderIndex: teacher.orderIndex,
        isPublic: true,
      },
      create: {
        userId: user.id,
        nameEn: teacher.nameEn,
        nameBn: teacher.nameBn,
        designationEn: teacher.designationEn,
        designationBn: teacher.designationBn,
        qualification: teacher.qualification,
        department: teacher.department,
        institution: teacher.institution,
        photoUrl: teacher.photoUrl,
        portfolioUrl: teacher.portfolioUrl,
        orderIndex: teacher.orderIndex,
        isPublic: true,
      },
    });
  }

  console.log(`Seeded/verified ${TEACHERS_SEED.length} teachers idempotently.`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });