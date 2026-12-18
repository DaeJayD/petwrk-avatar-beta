"""HTTP adapter for the v33 Rive worker. Enable only on provisioned servers."""
import os
import subprocess
import tempfile
from pathlib import Path
from threading import BoundedSemaphore
from urllib.parse import urlsplit
from uuid import uuid4

from django.core import signing
from django.core.cache import InvalidCacheBackendError, caches
from django.http import HttpResponse
from django.urls import path, reverse
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

ROOT = Path(__file__).resolve().parent
TTL = 900
SALT = "petwrk.room.v33"
SLOT = BoundedSemaphore(1)


class GenerationRate(UserRateThrottle):
    rate = "5/hour"
    scope = "petwrk-avatar"


class GenerationError(Exception):
    def __init__(self, status, message):
        self.status = status
        super().__init__(message)


def render(species, photo):
    with tempfile.TemporaryDirectory(prefix="petwrk-") as work:
        result = subprocess.run(
            [os.getenv("PETWRK_NODE", "node"), "--import", "tsx", "worker.mts", species, work],
            cwd=ROOT, input=photo, timeout=150, stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL, check=False,
        )
        if result.returncode == 2:
            raise GenerationError(422, "Choose a clear photo of one matching pet.")
        if result.returncode == 3:
            raise GenerationError(503, "Room signing is unavailable.")
        if result.returncode == 4:
            raise GenerationError(503, "Photo analysis is unavailable.")
        if result.returncode:
            raise GenerationError(502, "Room export failed.")
        data = (Path(work) / "pets-room.riv").read_bytes()
        if not data.startswith(b"RIVE"):
            raise GenerationError(502, "Invalid room export.")
        return data


def scene_cache():
    try:
        return caches[os.environ["PETWRK_ROOM_CACHE"]]
    except (InvalidCacheBackendError, KeyError) as exc:
        raise GenerationError(503, "Room cache is not configured.") from exc


class GenerateAvatar(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser]
    throttle_classes = [GenerationRate]

    def post(self, request):
        species = request.data.get("species")
        photos = request.FILES.getlist("photo")
        if species not in ("dog", "cat") or len(photos) != 1 or not photos[0].size:
            return Response({"detail": "Choose dog or cat and one photo."}, status=400)
        if photos[0].size > 10 * 1024 * 1024:
            return Response({"detail": "Photo exceeds 10 MB."}, status=413)
        origin = os.getenv("PETWRK_SCENE_ORIGIN", "").rstrip("/")
        url = urlsplit(origin)
        if (url.scheme != "https" or not url.hostname or url.path or url.query or url.fragment
                or not os.getenv("GEMINI_API_KEY") or not os.getenv("PETWRK_ROOM_CACHE")):
            return Response({"detail": "Generation is not configured."}, status=503)
        if not SLOT.acquire(blocking=False):
            return Response({"detail": "Generation is busy."}, status=429, headers={"Retry-After": "30"})
        try:
            cache = scene_cache()
            data = render(species, photos[0].read())
            pet_id = uuid4().hex
            key = "petwrk:scene:" + pet_id
            cache.set(key, data, timeout=TTL)
            if cache.get(key) != data:
                raise GenerationError(503, "Room storage is unavailable.")
            token = signing.dumps(pet_id, salt=SALT)
            route = reverse("petwrk-scene", kwargs={"token": token})
            return Response(
                {"id": pet_id, "species": species, "version": 33, "sceneUrl": origin + route},
                status=201, headers={"Cache-Control": "no-store"},
            )
        except GenerationError as exc:
            return Response({"detail": str(exc)}, status=exc.status)
        except subprocess.TimeoutExpired:
            return Response({"detail": "Generation timed out."}, status=504)
        except (OSError, KeyError):
            return Response({"detail": "Room service unavailable."}, status=503)
        finally:
            SLOT.release()


class DownloadScene(APIView):
    # Rive requests the signed link directly without the owner's JWT.
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, token):
        try:
            pet_id = signing.loads(token, salt=SALT, max_age=TTL)
            data = scene_cache().get("petwrk:scene:" + pet_id)
        except (signing.BadSignature, GenerationError):
            data = None
        if not data:
            return Response({"detail": "Room unavailable or expired."}, status=404)
        return HttpResponse(data, content_type="application/octet-stream", headers={
            "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
        })


urlpatterns = [
    path("avatars/", GenerateAvatar.as_view(), name="petwrk-avatar"),
    path("scenes/<str:token>.riv", DownloadScene.as_view(), name="petwrk-scene"),
]
