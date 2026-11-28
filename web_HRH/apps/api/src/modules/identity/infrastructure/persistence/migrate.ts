import { ejecutarMigraciones } from '../../../../shared/database/migrate';

export { ejecutarMigraciones };

if (require.main === module) {
  ejecutarMigraciones().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
