import { type PropsWithChildren, useEffect, useRef, useState } from 'react';

import { SplashView } from '@/components/animated-icon';
import { LEGACY_MIGRATION_VERSION, migrateLegacyData } from '@/migration/migrate-legacy-data';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectLegacyMigrationVersion } from '@/store/migration-slice';

// Holds the app (splash with a spinner) until the migration has finished, so screens never see the pre-migration state
export function LegacyMigrationGate({ children }: PropsWithChildren) {
  const dispatch = useAppDispatch();
  const migratedVersion = useAppSelector(selectLegacyMigrationVersion);
  const [isDone, setIsDone] = useState(migratedVersion >= LEGACY_MIGRATION_VERSION);
  // The migration changes `migratedVersion` (re-running the effect) and StrictMode runs effects twice: it must start
  // once, from the version saved at launch
  const hasStarted = useRef(false);

  useEffect(() => {
    if (isDone || hasStarted.current) {
      return;
    }

    hasStarted.current = true;
    dispatch(migrateLegacyData(migratedVersion)).finally(() => setIsDone(true));
  }, [dispatch, isDone, migratedVersion]);

  if (!isDone) {
    return <SplashView />;
  }

  return children;
}
