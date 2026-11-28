import prisma from '../../config/prisma.js';
import {
  getFallbackDiagnostics,
  getFallbackDiagnosticCategories,
} from '../../utils/demoFallback.js';

export const searchDiagnosticTests = async ({
  query,
  category,
  city,
  maxPrice,
  sortBy = 'price_asc',
}) => {
  try {
    const where = {
      available: true,
      ...(query ? { testName: { contains: query, mode: 'insensitive' } } : {}),
      ...(category ? { category: { equals: category } } : {}),
      ...(maxPrice ? { price: { lte: maxPrice } } : {}),
      ...(city ? { hospital: { city: { contains: city, mode: 'insensitive' } } } : {}),
    };

    let orderBy = { price: 'asc' };
    if (sortBy === 'price_desc') orderBy = { price: 'desc' };
    else if (sortBy === 'turnaround_asc') orderBy = { turnaroundHours: 'asc' };
    else if (sortBy === 'name_asc') orderBy = { testName: 'asc' };

    const rows = await prisma.diagnosticTest.findMany({
      where,
      orderBy,
      include: {
        hospital: {
          select: {
            id: true,
            name: true,
            address: true,
            city: true,
            contactPhone: true,
            emergencyContact: true,
            latitude: true,
            longitude: true,
          },
        },
      },
    });
    if (rows.length > 0 || query || category || city || maxPrice) return rows;
  } catch {
    // Fallback when DB is unavailable
  }
  return getFallbackDiagnostics({ query, category, city, maxPrice, sortBy });
};

export const getDiagnosticCategories = async () => {
  try {
    const tests = await prisma.diagnosticTest.findMany({
      select: { category: true },
      distinct: ['category'],
    });
    if (tests.length > 0) return tests.map((t) => t.category);
  } catch {
    // Fallback when DB is unavailable
  }
  return getFallbackDiagnosticCategories();
};

export const compareTestPrices = async (testName) => {
  return await prisma.diagnosticTest.findMany({
    where: {
      testName: { contains: testName },
      available: true,
    },
    include: {
      hospital: {
        select: {
          id: true,
          name: true,
          city: true,
          address: true,
          contactPhone: true,
        },
      },
    },
    orderBy: { price: 'asc' },
  });
};

export const createDiagnosticTest = async (data) => {
  return await prisma.diagnosticTest.create({
    data,
    include: {
      hospital: { select: { id: true, name: true, city: true } },
    },
  });
};
