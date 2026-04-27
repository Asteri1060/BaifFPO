import requests

BASE_URL = "http://127.0.0.1:5000/api/v1"
TENANT_ID = "127"
TIMEOUT = 30

def test_postapishgs():
    # Step 1: Login to get Authorization token (password login prioritized)
    login_url = f"{BASE_URL}/auth/login"
    login_payload = {
        "email": "1234567890@example.com",
        "password": "TestPassword123!",
        "tenantId": TENANT_ID
    }
    login_resp = requests.post(login_url, json=login_payload, timeout=TIMEOUT)
    assert login_resp.status_code == 200, f"Login failed: {login_resp.text}"
    tokens = login_resp.json()
    access_token = tokens.get("accessToken")
    assert access_token, "No accessToken received after login"

    # Step 2: Create a Self-Help Group with required fields
    shg_url = f"{BASE_URL}/shgs"
    headers = {
        "Authorization": f"Bearer {access_token}",
        "X-Tenant-Id": TENANT_ID
    }
    shg_payload = {
        "name": "Test SHG",
        "hindiName": "टेस्ट SHG",
        "leaderId": "leader-unique-id-1234"
    }

    response = requests.post(shg_url, headers=headers, json=shg_payload, timeout=TIMEOUT)
    assert response.status_code == 201, f"Creation of SHG failed: {response.text}"
    data = response.json()
    shg_id = data.get("shgId")
    assert shg_id, "SHG creation response missing 'shgId'"

test_postapishgs()