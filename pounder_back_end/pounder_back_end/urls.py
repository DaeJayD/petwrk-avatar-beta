from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

# Assuming pounder_api is a sibling app and its views are directly used or imported
from pounder_api import views as pounder_api_views

# If separate urls.py is true, for pounder_api app, then import it like this:
# from pounder_api import urls as pounder_api_urls


router = DefaultRouter()

# Register ViewSets from pounder_api.views
router.register(r"users", pounder_api_views.UserView, basename="user")
router.register(r"threads", pounder_api_views.ThreadViewSet, basename="thread")
router.register(r"comments", pounder_api_views.CommentViewSet, basename="comment")
router.register(r"tags", pounder_api_views.TagViewSet, basename="tag")
router.register(r"pets", pounder_api_views.PetViewSet, basename="pet")
router.register(
    r"pet-photos", pounder_api_views.PetPhotosViewSet, basename="pet-photos"
)
router.register(
    r"pets-of-the-week",
    pounder_api_views.PetsOfTheWeekViewSet,
    basename="pets-of-the-week",
)
router.register(r"blog-posts", pounder_api_views.BlogPostViewSet, basename="blog-posts")
router.register(r"events", pounder_api_views.EventViewSet, basename="event")
router.register(
    r"conversations", pounder_api_views.ConversationViewSet, basename="conversation"
)
router.register(r"messages", pounder_api_views.MessageViewSet, basename="message")
router.register(r"reports", pounder_api_views.ReportViewSet, basename="report")
router.register(r"blocks", pounder_api_views.BlockViewSet, basename="block")
# Matchmaking ViewSets
router.register(r"swipes", pounder_api_views.SwipeViewSet, basename="swipe")
router.register(r"matches", pounder_api_views.MatchViewSet, basename="match")
router.register(r"shop-items", pounder_api_views.ShopItemViewSet, basename="shop-item")
router.register(r"inventory", pounder_api_views.InventoryViewSet, basename="inventory")
# Resource Library
router.register(
    r"animal-types", pounder_api_views.AnimalTypeViewSet, basename="animal-type"
)
router.register(
    r"resource-library",
    pounder_api_views.ResourceLibraryItemViewSet,
    basename="resource-library",
)

router.register(r"broadcasts", pounder_api_views.BroadcastViewSet, basename="broadcast")
# Premium management for the admin panel (staff with PremiumPeriod permissions)
router.register(
    r"admin/premium/members",
    pounder_api_views.AdminPremiumMemberViewSet,
    basename="admin-premium-member",
)
router.register(
    r"admin/premium/periods",
    pounder_api_views.AdminPremiumPeriodViewSet,
    basename="admin-premium-period",
)
router.register(
    r"admin/premium/reminders",
    pounder_api_views.AdminPremiumReminderViewSet,
    basename="admin-premium-reminder",
)
router.register(
    r"admin/premium/spotlight",
    pounder_api_views.AdminSpotlightViewSet,
    basename="admin-premium-spotlight",
)

urlpatterns = [
    path("api/pets-room/", include("avatar_engine.urls")),
    path("admin/", admin.site.urls),  # Admin path
    path("ckeditor5/", include("django_ckeditor_5.urls")),  # CKEditor 5 URLs
    # --- Google SSO Endpoint ---
    path(
        "api/auth/google/",
        pounder_api_views.GoogleLoginView.as_view(),
        name="google_login",
    ),
    # Auth & Tokens
    path(
        "api/token/",
        pounder_api_views.MyTokenObtainPairView.as_view(),
        name="token_obtain_pair",
    ),
    path("api/token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path(
        "api/register/", pounder_api_views.RegisterView.as_view(), name="auth_register"
    ),
    path("api/users/me/", pounder_api_views.UserMeView.as_view(), name="user-me"),
    path(
        "api/profiles/me/", pounder_api_views.ProfileMeView.as_view(), name="profile-me"
    ),
    path("api/streaks/", pounder_api_views.StreaksView.as_view(), name="user-streaks"),
    path(
        "api/getting-started/",
        pounder_api_views.GettingStartedView.as_view(),
        name="getting-started",
    ),
    path(
        "api/virtual-pet/",
        pounder_api_views.VirtualPetView.as_view(),
        name="virtual-pet",
    ),
    path(
        "api/virtual-pet/interactions/",
        pounder_api_views.VirtualPetInteractionsView.as_view(),
        name="virtual-pet-interactions",
    ),
    path(
        "api/virtual-pet/interact/",
        pounder_api_views.VirtualPetInteractView.as_view(),
        name="virtual-pet-interact",
    ),
    path(
        "api/profiles/",
        pounder_api_views.ProfileListView.as_view(),
        name="profile-list",
    ),
    path(
        "api/profiles/<int:pk>/",
        pounder_api_views.ProfileView.as_view(),
        name="profile-detail",
    ),
    # Image upload endpoint for rich content
    path(
        "api/upload-thread-image/",
        pounder_api_views.upload_thread_image,
        name="upload-thread-image",
    ),
    # Image/video upload endpoint for resource library (admin only)
    path(
        "api/upload-resource-library-media/",
        pounder_api_views.upload_resource_library_media,
        name="upload-resource-library-media",
    ),
    path(
        "api/password_reset/",
        pounder_api_views.PasswordResetEmailView.as_view(),
        name="password-reset-email",
    ),
    path(
        "api/password_reset/confirm/",
        pounder_api_views.SetNewPasswordView.as_view(),
        name="password-reset-confirm",
    ),
    path(
        "api/users/change-password/",
        pounder_api_views.ChangePasswordView.as_view(),
        name="change-password",
    ),
    # FCM Device Registration
    path(
        "api/fcm/register-device/",
        pounder_api_views.FCMRegisterDeviceView.as_view(),
        name="fcm-register-device",
    ),
    # Premium memberships
    path("api/premium/", pounder_api_views.PremiumStatusView.as_view(), name="premium"),
    path(
        "api/premium/profiles/",
        pounder_api_views.PremiumProfilesView.as_view(),
        name="premium-profiles",
    ),
    path(
        "api/premium/pets/",
        pounder_api_views.PremiumPetsView.as_view(),
        name="premium-pets",
    ),
    path(
        "api/premium/spotlight/",
        pounder_api_views.SpotlightProfilesView.as_view(),
        name="premium-spotlight",
    ),
    path(
        "api/premium/spotlight/past/",
        pounder_api_views.PastSpotlightsView.as_view(),
        name="premium-spotlight-past",
    ),
    path(
        "api/premium/plans/",
        pounder_api_views.PremiumPlansView.as_view(),
        name="premium-plans",
    ),
    path(
        "api/premium/stripe/checkout/",
        pounder_api_views.StripeCheckoutView.as_view(),
        name="premium-stripe-checkout",
    ),
    path(
        "api/premium/stripe/portal/",
        pounder_api_views.StripePortalView.as_view(),
        name="premium-stripe-portal",
    ),
    path("api/premium/stripe/webhook/", pounder_api_views.stripe_webhook),
    path(
        "api/premium/apple/verify/",
        pounder_api_views.AppleVerifyPurchaseView.as_view(),
        name="premium-apple-verify",
    ),
    path("api/premium/apple/notifications/", pounder_api_views.apple_iap_notification),
    path(
        "api/premium/google/verify/",
        pounder_api_views.GoogleVerifyPurchaseView.as_view(),
        name="premium-google-verify",
    ),
    path(
        "api/premium/google/notifications/",
        pounder_api_views.google_play_notification,
    ),
    # Apple server notification endpoint
    path("api/auth/apple/notifications/", pounder_api_views.apple_server_notification),
    path("api/auth/apple/", pounder_api_views.AppleLogin.as_view(), name="apple_login"),
    path(
        "api/auth/apple/mobile/",
        pounder_api_views.AppleMobileLogin.as_view(),
        name="apple_mobile_login",
    ),
    # Required by dj-rest-auth social login (provides socialaccount_signup and other reverse URLs)
    path("api/accounts/", include("allauth.urls")),
    # IMPORTANT: Include all router-managed API endpoints under the 'api/' prefix FIRST
    path(
        "api/", include(router.urls)
    ),  # This line now includes all router URLs under /api/
]

# Static and Media file serving for local development (if needed and DEBUG is True)
if settings.DEBUG:
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
