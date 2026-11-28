import prisma from '../../config/prisma.js';
import {
  getFallbackInsuranceProviders,
  getFallbackInsuranceCheck,
} from '../../utils/demoFallback.js';

export const getProviders = async () => {
  try {
    const rows = await prisma.insuranceProvider.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: { hospitals: true },
        },
      },
    });
    if (rows.length > 0) return rows;
  } catch {
    // Fallback when DB is unavailable
  }
  return getFallbackInsuranceProviders();
};

export const checkCoverage = async ({ hospitalId, providerId, isCashless }) => {
  try {
    const where = {
      ...(hospitalId ? { hospitalId } : {}),
      ...(providerId ? { insuranceProviderId: providerId } : {}),
      ...(isCashless !== undefined ? { isCashless } : {}),
    };

    const rows = await prisma.hospitalInsurance.findMany({
      where,
      include: {
        hospital: {
          select: {
            id: true,
            name: true,
            city: true,
            address: true,
            contactPhone: true,
            emergencyContact: true,
          },
        },
        insuranceProvider: true,
      },
      orderBy: { hospital: { name: 'asc' } },
    });
    if (rows.length > 0 || hospitalId || providerId) return rows;
  } catch {
    // Fallback when DB is unavailable
  }
  return getFallbackInsuranceCheck({ hospitalId, providerId, isCashless });
};
