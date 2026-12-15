import time

import httpcore
import httpx

from app.services.url_security import (
    UnsafeURLError,
    resolve_public_addresses,
    validate_monitor_url,
)


class PinnedDNSBackend(httpcore.SyncBackend):
    def connect_tcp(
        self,
        host: str,
        port: int,
        timeout: float | None = None,
        local_address: str | None = None,
        socket_options=None,
    ):
        try:
            addresses = resolve_public_addresses(host, port)
        except UnsafeURLError as exc:
            raise httpcore.ConnectError(str(exc)) from exc

        last_error = None

        for address in addresses:
            try:
                return super().connect_tcp(
                    host=str(address),
                    port=port,
                    timeout=timeout,
                    local_address=local_address,
                    socket_options=socket_options,
                )
            except (httpcore.NetworkError, OSError) as exc:
                last_error = exc

        raise httpcore.ConnectError(
            f"Could not connect to any validated address for {host}"
        ) from last_error


class PinnedHTTPTransport(httpx.HTTPTransport):
    def __init__(self):
        super().__init__(
            trust_env=False,
            retries=0,
        )
        self._pool._network_backend = PinnedDNSBackend()


def perform_check(
    url: str,
    method: str,
    timeout_seconds: int,
    expected_status: int,
) -> tuple[bool, int | None, int, str | None]:
    started_at = time.perf_counter()
    status_code = None

    try:
        validate_monitor_url(url)

        with httpx.Client(
            transport=PinnedHTTPTransport(),
            timeout=timeout_seconds,
            follow_redirects=False,
            trust_env=False,
        ) as client:
            response = client.request(method, url)

        status_code = response.status_code
        response_time_ms = round(
            (time.perf_counter() - started_at) * 1000
        )
        is_success = status_code == expected_status

        error_message = None
        if not is_success:
            error_message = (
                f"Expected HTTP {expected_status}, "
                f"received {status_code}"
            )

    except UnsafeURLError as exc:
        response_time_ms = round(
            (time.perf_counter() - started_at) * 1000
        )
        is_success = False
        error_message = str(exc)

    except httpx.TimeoutException:
        response_time_ms = round(
            (time.perf_counter() - started_at) * 1000
        )
        is_success = False
        error_message = (
            f"Request timed out after {timeout_seconds} seconds"
        )

    except httpx.RequestError as exc:
        response_time_ms = round(
            (time.perf_counter() - started_at) * 1000
        )
        is_success = False
        error_message = str(exc)[:1000]

    return (
        is_success,
        status_code,
        response_time_ms,
        error_message,
    )
