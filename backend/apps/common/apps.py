from django.apps import AppConfig


class CommonConfig(AppConfig):
    name = "apps.common"
    label = "common"

    def ready(self) -> None:
        from django.core.checks import register

        from .checks import check_google_oauth_credentials, check_private_storage_root

        register(check_private_storage_root)
        register(check_google_oauth_credentials)
