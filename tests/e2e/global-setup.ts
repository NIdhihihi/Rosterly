import { seedAndGenerateDecember } from './helpers/db';

export default async function globalSetup(): Promise<void> {
  await seedAndGenerateDecember();
}
