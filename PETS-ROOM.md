# Pets Room integration

The web route is /pets-room. Mobile opens Pets Room from the pet leaderboard or the preview welcome screen. Both bundled demo animals work without the generation endpoint.

## Generation backend

This review contains changed files only. Apply them to the Petwrk checkout. Django mounts avatar_engine.urls at /api/pets-room/. Guests can use both demos. Signed-in clients send multipart POST /api/pets-room/avatars/ with species (dog or cat) and photo (one binary image up to 10 MiB). The engine checks decoded images, normalizes them and sends a resized photo to Gemini. Notify owners before enabling uploads.

### Server configuration

1. Provision Node 24, npm and an authenticated Rive CLI with signing allowance in the Django runtime. The current Python-only Docker image needs those tools added by the deployment team. In pounder_back_end/avatar_engine run npm ci --omit=dev on the target OS. Keep designs, src and web alongside worker.mts. Run npm test to compile and inspect both species with simulated analysis and no publish. From pounder_back_end run python -m unittest avatar_engine.test_api in an isolated test environment.
2. Supply GEMINI_API_KEY as a backend secret. Optional PETWRK_GEMINI_MODEL and PETWRK_GEMINI_FALLBACK select enabled Gemini model IDs. PETWRK_NODE and RIVE_BIN can specify executable paths. Do not expose credentials in client builds. Each successful generation invokes Rive local signing and can consume publishing allowance.
3. Set PETWRK_SCENE_ORIGIN to the public HTTPS origin serving Django, e.g. https://api.example.org without /api. Set PETWRK_ROOM_CACHE to a configured shared Django cache alias. For example, with redis installed and a private Redis URL, add this to settings after defining CACHES and importing os.

```python
CACHES["rooms"] = {
    "BACKEND": "django.core.cache.backends.redis.RedisCache",
    "LOCATION": os.environ["PETWRK_REDIS_URL"],
}
```

Use PETWRK_ROOM_CACHE=rooms for that example. Allow multi-megabyte binary values and use the same Django secret across replicas. Configure CORS for the web origin, permit multipart overhead, and allow more than 150 seconds at the proxy. The worker times out at 150 seconds and both clients at 180. Requests are throttled to five per user per hour with one render per process. Use shared throttle storage and enforce provider budgets at deployment.

4. Point NEXT_PUBLIC_API_BASE_URL and EXPO_PUBLIC_API_BASE_URL at the API root including /api. Verify both species with real credentials on staging. Successful HTTP 201 responses look like

```json
{"id":"<generation-id>","species":"cat","version":33,"sceneUrl":"https://api.example.org/api/pets-room/scenes/<signed-token>.riv"}
```

The scene URL is a bearer link valid for 15 minutes. Rive downloads it without JWT. Redact paths from logs. The server deletes temporary projects after rendering. Care and bond remain device-local and each generation gets a new ID. Permanent storage, account sync and link renewal are separate work.

Errors include 400/413/422 for uploads, 401/403 for access, 429 for load or throttling, 502 for export failure, 503 for configuration, provider or signing issues, and 504 for timeout. A missing or expired scene returns 404.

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
