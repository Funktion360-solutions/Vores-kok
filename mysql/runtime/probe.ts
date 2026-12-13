import { getStagingPool, closeStagingPool, checkFoundation } from './database.ts';
import { StagingConfigError } from './config.ts';
try {
  const result = await checkFoundation(getStagingPool());
  console.log(JSON.stringify(result, null, 2));
  if (!result.ready) process.exitCode = 1;
} catch (error) {
  // Do not dump driver errors or connection options; they may contain private data.
  console.error('MySQL staging probe failed:', error instanceof StagingConfigError ? error.message : ((error as {code?:string}).code ?? 'CONFIG_OR_QUERY_ERROR'));
  process.exitCode = 1;
} finally {
  await closeStagingPool();
}
