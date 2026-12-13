# Meterix V1.6 Startup Port Recovery Fix

## Problem reproduced
The previous startup fix correctly detected port 5173 as occupied, but stopped the entire launch and required the user to close the process manually. This commonly happens when a previous Vite/Nest development process is still running.

## Fix
- Added `scripts/reclaim-meterix-ports.mjs`.
- `START_METERIX.bat` now runs the recovery script before database startup.
- If port 4000 responds as the Meterix/Phoenix API (`/api/health`, service `phoenix-api`, PS `SIH26036`), the existing listener is stopped and the launcher waits for the port to become free.
- If port 5173 serves the Meterix web title/metadata, the existing listener is stopped and the launcher waits for the port to become free.
- If either port belongs to an unknown application, Meterix refuses to terminate it and prints the listener PID when available.
- Added `STOP_METERIX.bat` using the same identity-safe cleanup logic.

## Regression loop performed
1. Simulated Meterix API on 4000 + Meterix web on 5173. Recovery succeeded.
2. Repeated the same stale-process recovery three consecutive times. Both listeners were cleared on every iteration.
3. Tested the free-port path. It passed without modification.
4. Tested an unrelated process on 5173. Recovery correctly refused to kill it and returned an error.
5. `node --check scripts/reclaim-meterix-ports.mjs` passed.

The recovery script changes startup/process handling only. Authentication, admin setup code behavior, database schema, regulatory rules, and application workflows were not modified.
