"""Run from pounder_back_end with python -m unittest avatar_engine.test_api."""
import os
from types import SimpleNamespace
from unittest import TestCase, mock
from urllib.parse import urlsplit

from django.conf import settings

if not settings.configured and not os.getenv("DJANGO_SETTINGS_MODULE"):
    import django

    settings.configure(
        SECRET_KEY="unit-test-only", ROOT_URLCONF=__name__,
        INSTALLED_APPS=["django.contrib.auth", "django.contrib.contenttypes", "rest_framework"],
        ALLOWED_HOSTS=["testserver"],
    )
    django.setup()

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import include, path
from rest_framework.test import APIClient

urlpatterns = [path("api/pets-room/", include("avatar_engine.urls"))]


@mock.patch.dict(os.environ, PETWRK_SCENE_ORIGIN="https://testserver",
                 PETWRK_ROOM_CACHE="default", GEMINI_API_KEY="unit-test-only")
class AvatarTests(TestCase):
    url = "/api/pets-room/avatars/"

    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(SimpleNamespace(pk=123, is_authenticated=True))
        cache.delete("throttle_petwrk-avatar_123")

    def post(self, species):
        return self.client.post(self.url, {
            "species": species, "photo": SimpleUploadedFile("pet.jpg", b"photo"),
        }, format="multipart")

    @mock.patch("avatar_engine.urls.render", return_value=b"RIVE-test")
    def test_both_clients(self, render):
        for species in ("dog", "cat"):
            response = self.post(species)
            self.assertEqual(response.status_code, 201)
            render.assert_called_with(species, b"photo")
            body = response.json()
            self.assertEqual((body["species"], body["version"]), (species, 33))
            url = urlsplit(body["sceneUrl"])
            self.assertEqual(url.scheme, "https")
            public = APIClient()
            self.assertEqual(public.get(url.path).content, b"RIVE-test")
            self.assertEqual(public.get(url.path.replace(".riv", "x.riv")).status_code, 404)
            cache.delete("petwrk:scene:" + body["id"])
            self.assertEqual(public.get(url.path).status_code, 404)

    def test_rejections(self):
        self.assertEqual(self.post("bird").status_code, 400)
        with mock.patch.dict(os.environ, GEMINI_API_KEY=""):
            self.assertEqual(self.post("dog").status_code, 503)
        self.client = APIClient()
        self.assertIn(self.post("dog").status_code, (401, 403))

    def test_invalid_photo_through_worker(self):
        self.assertEqual(self.post("cat").status_code, 422)
