# Pets Room integration

The web route is /pets-room. Mobile opens Pets Room from the pet leaderboard or the preview welcome screen. Both bundled demo animals work without the generation endpoint. Photo generation requires a backend endpoint.

## Backend handoff

Set NEXT_PUBLIC_API_BASE_URL (Next) and EXPO_PUBLIC_API_BASE_URL (Expo) to the API root including /api. Use an HTTPS host reachable from the phone. Keep provider credentials on the server.

Both apps use their existing API client and send POST /pets-room/avatars/ relative to that root. The multipart fields are species (dog or cat) and photo (one binary image). Use the authenticated account for ownership. Decide whether to support guests before enabling generation for them. Validate decoded format, dimensions and upload size independently of filenames. Keep uploads private and define expiry for photos and generated assets.

Return HTTP 200 or 201 with the completed room within the 180-second client timeout.

```json
{
  "id": "pet_42",
  "species": "cat",
  "version": 33,
  "sceneUrl": "https://assets.example.org/rooms/pet_42.riv"
}
```

- Return a stable, nonempty string ID per pet, the requested species and numeric version 33. A queued job would require client polling changes.
- Serve a runtime-compatible signed Rive binary at the HTTPS URL. The asset fetch uses no API authorization header. Use a scoped expiring URL and allow browser GET from the app origin. Preserve query parameters and allow enough time for download and retry.
- Preserve the v33 Pets Room artboard, Pets Room interactions state machine and default view model from the bundled dog.riv and cat.riv. Keep command, motion, careSnapshot, stats, bond, welcome and furnishing bindings. Personalization must preserve script signatures. Test with a genuinely different coat and eye color for each species.
- Return non-2xx for invalid input, denied access, quota or service errors. Clients currently show a generic retry message. Avoid logging photos or signed URLs.
- Care and bond state are device-local, keyed by owner, species and avatar ID. The generated scene URL is held in memory. Cross-device sync and reopening a saved avatar need a lookup and URL renewal API plus client wiring.

## Clean checks

From pounder-fe run pnpm install --frozen-lockfile and pnpm exec tsc --noEmit. Start pnpm dev and open /pets-room.

For Android use Node 24, JDK 17, Android SDK 36, NDK 28.2.13676358 and CMake 3.31.6. Use a short checkout path on Windows. From a fresh pounder-rn checkout in PowerShell run

```powershell
npm.cmd ci
$env:EXPO_PUBLIC_PETS_PREVIEW = "1"
$env:EXPO_PUBLIC_API_BASE_URL = "https://staging.example.org/api"
$env:ANDROID_HOME = "$env:LOCALAPPDATA/Android/Sdk"
$env:CMAKE_VERSION = "3.31.6"
$env:NODE_ENV = "production"
npx.cmd expo prebuild -p android --no-install
Set-Location android
./gradlew.bat :app:assembleRelease '-PreactNativeArchitectures=arm64-v8a,x86_64' --max-workers=1 '-Pkotlin.compiler.execution.strategy=in-process'
```

Replace the example URL before building. The local release variant uses a debug signing key. The local preview uses com.petwrk.petwrk.preview and skips Firebase setup. For production omit the preview flag, supply normal Firebase and signing configuration and regenerate native files in a fresh checkout.

On both clients, open each demo, try Feed and Walk, and reopen to check care. With the backend connected, upload each species, confirm the personalized room appears, then test unavailable service, expired URL and mismatched version. Verify one owner cannot retrieve another owner's room.
