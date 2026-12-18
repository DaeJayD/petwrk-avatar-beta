# Pets Room backend setup

Apply these files to the Petwrk checkout. The current Django image needs Node.js 24, npm and the Rive CLI. Authenticate Rive as the service user and check that the workspace has publishing quota.

Install the worker dependencies during the image build.

```sh
cd pounder_back_end/avatar_engine
npm ci --omit=dev
```

## Django

Set these on the server. Use the public HTTPS origin without `/api`.

```dotenv
GEMINI_API_KEY=<server secret>
PETWRK_SCENE_ORIGIN=https://api.example.org
PETWRK_ROOM_CACHE=rooms
PETWRK_REDIS_URL=<private Redis URL>
```

Add the `rooms` alias to Django’s `CACHES` setting. If you already have a shared cache that supports multi-megabyte files, set `PETWRK_ROOM_CACHE` to its alias and skip `PETWRK_REDIS_URL`.

```python
from django.conf.global_settings import CACHES as DEFAULT_CACHES

CACHES = DEFAULT_CACHES.copy()
CACHES["rooms"] = {
    "BACKEND": "django.core.cache.backends.redis.RedisCache",
    "LOCATION": os.environ["PETWRK_REDIS_URL"],
}
```

Use the same Django `SECRET_KEY` across replicas. Set `PETWRK_NODE` and `RIVE_BIN` only if the executables are outside the service user’s PATH.

## Web and mobile

Set `NEXT_PUBLIC_API_BASE_URL` and `EXPO_PUBLIC_API_BASE_URL` to `https://api.example.org/api`. Allow the web origin through CORS. Configure the proxy for 10 MiB photos plus multipart overhead and a timeout above 150 seconds.

To verify, sign in and upload a dog or cat photo. `POST /api/pets-room/avatars/` should return HTTP 201 and the personalized room should open.
