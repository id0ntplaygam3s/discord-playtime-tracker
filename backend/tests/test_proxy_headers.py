"""H2 regression: behind the compose nginx proxy, uvicorn must honour
X-Forwarded-For so the per-IP auth rate limiter keys on the REAL client, not
the shared nginx container IP.

The production Dockerfile CMD passes --proxy-headers --forwarded-allow-ips "*",
which makes uvicorn wrap the app in ProxyHeadersMiddleware. This test wraps the
same app the same way and asserts per-XFF limiter isolation: exhausting the
5-per-60s login limit for one forwarded IP must not affect another.
"""

from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware
from fastapi.testclient import TestClient

from app.main import app


def _proxy_client(db_session):
    """TestClient over the app with proxy-header support, like uvicorn CMD."""
    from app.db.session import get_db

    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    wrapped = ProxyHeadersMiddleware(app, trusted_hosts="*")
    return TestClient(wrapped, raise_server_exceptions=False)


def test_login_rate_limiter_keys_on_forwarded_ip(client, db_session):
    # Keep the L3 admin lockout (default: lock after 5 failed attempts) out of
    # this test's way — it exercises the IP rate limiter, not account lockout.
    from app.models import AppSetting

    db_session.add(AppSetting(key='auth_max_failed_login_attempts', value_json=100))
    db_session.commit()

    # Sanity: without proxy headers everything comes from "testclient" and the
    # limiter is shared — the 6th request in the window is rejected.
    for _ in range(5):
        resp = client.post('/api/auth/login', json={'username': 'admin', 'password': 'wrong'})
        assert resp.status_code == 401
    blocked = client.post('/api/auth/login', json={'username': 'admin', 'password': 'wrong'})
    assert blocked.status_code == 429

    # With X-Forwarded-For honoured (the deployed CMD), each forwarded IP gets
    # its own limiter bucket: exhausting IP A must not block IP B.
    with _proxy_client(db_session) as proxied:
        for _ in range(5):
            resp = proxied.post(
                '/api/auth/login',
                json={'username': 'admin', 'password': 'wrong'},
                headers={'X-Forwarded-For': '203.0.113.10'},
            )
            assert resp.status_code == 401
        still_blocked = proxied.post(
            '/api/auth/login',
            json={'username': 'admin', 'password': 'wrong'},
            headers={'X-Forwarded-For': '203.0.113.10'},
        )
        assert still_blocked.status_code == 429

        other_ip = proxied.post(
            '/api/auth/login',
            json={'username': 'admin', 'password': 'wrong'},
            headers={'X-Forwarded-For': '203.0.113.11'},
        )
        assert other_ip.status_code == 401  # not 429: separate bucket

        # And the real credentials still work through the proxy.
        ok = proxied.post(
            '/api/auth/login',
            json={'username': 'admin', 'password': 'password'},
            headers={'X-Forwarded-For': '203.0.113.11'},
        )
        assert ok.status_code == 200
        assert 'access_token' in ok.json()