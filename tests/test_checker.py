import httpcore
import httpx
import pytest

from app.services import checker


def mock_http_client(monkeypatch, status_code=200, error=None, captured=None):
    monkeypatch.setattr(checker, "validate_monitor_url", lambda url: None)

    class FakeClient:
        def __init__(self, **kwargs):
            if captured is not None:
                captured.update(kwargs)

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc_value, traceback):
            return False

        def request(self, method, url):
            if error is not None:
                raise error
            return type(
                "FakeResponse",
                (),
                {"status_code": status_code},
            )()

    monkeypatch.setattr(checker.httpx, "Client", FakeClient)


def test_expected_status_returns_success(monkeypatch):
    mock_http_client(monkeypatch, status_code=200)
    result = checker.perform_check(
        "https://example.com/",
        "GET",
        5,
        200,
    )
    assert result[0] is True
    assert result[1] == 200
    assert result[2] >= 0
    assert result[3] is None


def test_unexpected_status_returns_failure(monkeypatch):
    mock_http_client(monkeypatch, status_code=503)
    result = checker.perform_check(
        "https://example.com/",
        "GET",
        5,
        200,
    )
    assert result[0] is False
    assert result[1] == 503
    assert result[3] == "Expected HTTP 200, received 503"


def test_server_error_returns_failure(monkeypatch):
    mock_http_client(monkeypatch, status_code=500)
    result = checker.perform_check(
        "https://example.com/",
        "GET",
        5,
        200,
    )
    assert result[0] is False
    assert result[1] == 500
    assert "received 500" in result[3]


def test_timeout_returns_failure(monkeypatch):
    mock_http_client(
        monkeypatch,
        error=httpx.ReadTimeout("Request timed out"),
    )
    result = checker.perform_check(
        "https://example.com/",
        "GET",
        5,
        200,
    )
    assert result[0] is False
    assert result[1] is None
    assert "timed out after 5 seconds" in result[3]


def test_connection_error_returns_failure(monkeypatch):
    mock_http_client(
        monkeypatch,
        error=httpx.ConnectError("Connection refused"),
    )
    result = checker.perform_check(
        "https://example.com/",
        "GET",
        5,
        200,
    )
    assert result[0] is False
    assert result[1] is None
    assert "Connection refused" in result[3]


def test_unsafe_url_returns_failure_without_http_request(monkeypatch):
    def reject_url(url):
        raise checker.UnsafeURLError(
            "Local network hostnames are not allowed"
        )

    monkeypatch.setattr(checker, "validate_monitor_url", reject_url)

    def unexpected_client(**kwargs):
        raise AssertionError(
            "HTTP client must not be created for unsafe URLs"
        )

    monkeypatch.setattr(checker.httpx, "Client", unexpected_client)

    result = checker.perform_check(
        "http://localhost:8000",
        "GET",
        5,
        200,
    )
    assert result[0] is False
    assert result[1] is None
    assert "Local network hostnames" in result[3]


def test_checker_disables_redirects_and_environment_proxies(monkeypatch):
    captured = {}
    mock_http_client(monkeypatch, captured=captured)

    result = checker.perform_check(
        "https://example.com/",
        "GET",
        5,
        200,
    )

    assert result[0] is True
    assert captured["follow_redirects"] is False
    assert captured["trust_env"] is False
    assert isinstance(
        captured["transport"],
        checker.PinnedHTTPTransport,
    )


def test_backend_connects_to_validated_ip(monkeypatch):
    import socket

    captured = {}

    def fake_getaddrinfo(host, port, type):
        return [
            (
                socket.AF_INET,
                socket.SOCK_STREAM,
                6,
                "",
                ("93.184.216.34", port),
            )
        ]

    def fake_connect_tcp(self, host, port, timeout=None, local_address=None, socket_options=None):
        captured["host"] = host
        captured["port"] = port
        return "connected"

    monkeypatch.setattr(
        checker,
        "resolve_public_addresses",
        lambda host, port: [
            __import__("ipaddress").ip_address("93.184.216.34")
        ],
    )
    monkeypatch.setattr(
        httpcore.SyncBackend,
        "connect_tcp",
        fake_connect_tcp,
    )

    backend = checker.PinnedDNSBackend()
    result = backend.connect_tcp("example.com", 443)

    assert result == "connected"
    assert captured["host"] == "93.184.216.34"
    assert captured["port"] == 443


def test_backend_rejects_private_ip_during_connection(monkeypatch):
    monkeypatch.setattr(
        checker,
        "resolve_public_addresses",
        lambda host, port: (_ for _ in ()).throw(
            checker.UnsafeURLError(
                "Monitor URL resolves to a non-public IP address"
            )
        ),
    )

    backend = checker.PinnedDNSBackend()

    with pytest.raises(httpcore.ConnectError):
        backend.connect_tcp("example.com", 443)
