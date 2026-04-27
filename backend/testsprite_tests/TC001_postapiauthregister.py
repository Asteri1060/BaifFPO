import requests
import uuid

BASE_URL = "http://127.0.0.1:5000/api"
TIMEOUT = 30
TENANT_ID = "127"
HEADERS = {
    "Content-Type": "application/json",
    "x-tenant-id": TENANT_ID
}

def test_postapiauthregister():
    url = f"{BASE_URL}/auth/register"
    # Use unique email and phone to avoid conflict if needed
    unique_id = str(uuid.uuid4())
    payload = {
        "email": f"user{unique_id}@example.com",
        "password": "ValidPass123!",
        "phone": f"999999{unique_id[:4]}",
        "tenantId": TENANT_ID
    }

    try:
        response = requests.post(url, json=payload, headers=HEADERS, timeout=TIMEOUT)
    except requests.RequestException as e:
        assert False, f"Request failed: {e}"

    assert response.status_code == 201, f"Expected status 201, got {response.status_code}"
    try:
        json_resp = response.json()
    except ValueError:
        assert False, "Response is not valid JSON"

    assert "userId" in json_resp, "'userId' not found in response"
    assert isinstance(json_resp["userId"], str) and json_resp["userId"].strip() != "", "'userId' should be a non-empty string"
    assert "otpSent" in json_resp, "'otpSent' flag not found in response"
    assert isinstance(json_resp["otpSent"], bool), "'otpSent' should be boolean"

test_postapiauthregister()