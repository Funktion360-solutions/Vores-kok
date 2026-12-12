# Development Preview 0.4.1 — permanent local Mambeno service

Implementation is in the separate private [mambeno-api repository at 8d19dbad](https://github.com/Funktion360-solutions/mambeno-api/commit/8d19dbadc0637a59453abba2f0ed94fbb863c6b1), including its install/stop/start/restart/status/uninstall/backup tool, operator documentation and pure Python tests. No Vores Kok runtime code or MySQL schema changed by this documentation commit. Shopping 2.3 remains frozen, local installation not confirmed.

Existing server port 3100, Mambeno loopback 5105, SQLite, existing local master settings and Keychain standard key are retained. The API uses a separate login-session LaunchAgent; not a public deployment or a boot-time root daemon. No automatic recipe sync, no new key provisioning, no source changes to the upstream .NET application. Existing key expires 90 days after issuance; rotation not part of this milestone. Original license and content rights gate unchanged.

Acceptance on the Mac: follow the Mambeno operator instructions; stop manual API, fast-forward update, test and build Release, back up existing SQLite with quick_check, install and start LaunchAgent, check status, restart and verify status. From the existing Vores Kok checkout at mysql/runtime run:

    VK_MAMBENO_PROBE_CONFIRM=EMPTY_LOCAL_CATALOG_ONLY npm run mambeno:probe-empty

The existing probe must verify catalog empty, no anonymous access, standard key catalog read, denied administration, never-synced 503. Confirm owner status UI if installed. After closing the terminal verify status again; verify restart after unexpected process termination and after macOS reboot/login as a separate local acceptance step. No need to update the Vores Kok runtime for this operational milestone. Python tests alone do not prove launchd, Keychain or actual database behavior.

0.4.2 will address common recipe data model; 0.4.3 search/catalog; 0.4.4 authorized sync; 0.5.0 actual recipes only with independently verified content permissions and deployment scope. AkselsMad integration deferred, not removed.

## Local acceptance — 2026-12-12
Operator output confirms hotfix 88bcc41241d388b7d3515270642829c4481eeaab: 7/7 service tests, verified SQLite backup, LaunchAgent installed and loaded, managed loopback 5105, explicit stop/start restart verified, and existing Keychain probe verified (503 unsynced, auth required, admin denied, zero recipes/categories/imported, live integration false). Previous 4/4 tests, Release build and 6/6 Vores Kok targeted tests also passed. 0.4.1 accepted for current logged-in staging operation. Crash recovery and full macOS reboot/login still not tested; shopping 2.3 deployment remains unconfirmed. No rights or synchronization activation.
