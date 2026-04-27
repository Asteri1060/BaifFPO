import requests

BASE_URL = "http://127.0.0.1:5000/api/v1"
TENANT_ID = "127"
TIMEOUT = 30


def test_postapinotificationssend():
    # First, login to get a valid access token
    login_url = "http://127.0.0.1:5000/api/auth/login"
    login_payload = {
        "email": "testuser@example.com",
        "password": "TestPassword123!",
        "tenantId": TENANT_ID
    }
    try:
        login_resp = requests.post(login_url, json=login_payload, timeout=TIMEOUT)
        assert login_resp.status_code == 200, f"Login failed with status {login_resp.status_code}"
        tokens = login_resp.json()
        access_token = tokens.get("accessToken")
        refresh_token = tokens.get("refreshToken")
        assert access_token, "Access token missing in login response"
        assert refresh_token, "Refresh token missing in login response"
    except Exception as e:
        raise AssertionError(f"Authentication failed: {e}")

    headers = {
        "Authorization": f"Bearer {access_token}",
        "X-Tenant-Id": TENANT_ID,
        "Content-Type": "application/json"
    }

    send_url = f"{BASE_URL}/notifications/send"
    notification_payload = {
        "recipients": ["recipient1@example.com", "recipient2@example.com"],
        "templateId": "welcome_template_001",
        "payload": {
            "userName": "Test User",
            "welcomeMessage": "Welcome to BaifApp Notifications!"
        }
    }

    try:
        response = requests.post(send_url, headers=headers, json=notification_payload, timeout=TIMEOUT)
    except requests.RequestException as e:
        raise AssertionError(f"Request to send notification failed: {e}")

    assert response.status_code == 202, f"Expected status 202, got {response.status_code}"
    resp_json = response.json()
    job_id = resp_json.get("jobId")
    assert job_id is not None and isinstance(job_id, (str, int)), "jobId missing or invalid in response"


test_postapinotificationssend()