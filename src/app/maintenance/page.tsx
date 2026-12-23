import type { Metadata } from 'next';
import { MaintenancePage } from '@/components/site/MaintenancePage';
import { maintenanceMetadata } from '@/lib/maintenance';
import { getMaintenance } from '@/server/services/maintenance';

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  return maintenanceMetadata(await getMaintenance());
}

/** Always shows the maintenance page (with the saved text), so the owner can preview it from the CMS. */
export default async function Maintenance() {
  return <MaintenancePage m={await getMaintenance()} />;
}
