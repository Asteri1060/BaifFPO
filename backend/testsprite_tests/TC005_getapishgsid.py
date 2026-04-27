import requests
import uuid

BASE_URL = "http://127.0.0.1:5000/api/v1"
TENANT_ID = "127"
TIMEOUT = 30

def test_get_shg_details_by_id():
    # Step 1: Login to get access token using 'password' method with tenant header
    login_url = f"{BASE_URL}/auth/login"
    login_payload = {
        "email": "test@example.com",
        "password": "TestPassword123!",
        "tenantId": TENANT_ID
    }
    try:
        login_resp = requests.post(login_url, json=login_payload, timeout=TIMEOUT)
        assert login_resp.status_code == 200, f"Login failed: {login_resp.text}"
        tokens = login_resp.json()
        access_token = tokens.get("accessToken")
        assert access_token, "No accessToken in login response"

        headers = {
            "Authorization": f"Bearer {access_token}",
            "X-Tenant-Id": TENANT_ID
        }

        # Step 2: Create a new SHG to get valid SHG ID
        create_shg_url = f"{BASE_URL}/shgs"
        shg_payload = {
            "name": f"Test SHG {uuid.uuid4()}",
            "hindiName": "टेस्ट समूह",
            "leaderId": str(uuid.uuid4())
        }

        create_resp = requests.post(create_shg_url, json=shg_payload, headers=headers, timeout=TIMEOUT)
        assert create_resp.status_code == 201, f"SHG creation failed: {create_resp.text}"
        shg_id = create_resp.json().get("shgId")
        assert shg_id, "No shgId returned after creation"

        # Step 3: Fetch SHG details by ID
        get_shg_url = f"{BASE_URL}/shgs/{shg_id}"
        get_resp = requests.get(get_shg_url, headers=headers, timeout=TIMEOUT)
        assert get_resp.status_code == 200, f"Fetching SHG details failed: {get_resp.text}"

        shg_details = get_resp.json()
        # Assert details contain expected keys
        assert "name" in shg_details
        assert "hindiName" in shg_details
        assert "leaderId" in shg_details
        assert "members" in shg_details and isinstance(shg_details["members"], list)

    finally:
        # Cleanup: Delete the created SHG
        if 'access_token' in locals() and 'shg_id' in locals():
            delete_url = f"{BASE_URL}/shgs/{shg_id}"
            headers = {
                "Authorization": f"Bearer {access_token}",
                "X-Tenant-Id": TENANT_ID
            }
            try:
                requests.delete(delete_url, headers=headers, timeout=TIMEOUT)
            except Exception:
                pass

test_get_shg_details_by_id()
