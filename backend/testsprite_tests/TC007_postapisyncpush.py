import requests
import uuid

BASE_URL = "http://localhost:5000/api"
TENANT_ID = "127"
TIMEOUT = 30

def login_get_token(email, password, tenant_id):
    url = f"{BASE_URL}/auth/login"
    payload = {
        "email": email,
        "password": password,
        "tenantId": tenant_id
    }
    response = requests.post(url, json=payload, timeout=TIMEOUT)
    response.raise_for_status()
    data = response.json()
    return data["accessToken"]

def postapisyncpush():
    # Step1: login to get access token
    test_email = "testuser@example.com"
    test_password = "TestPassword123"
    
    access_token = login_get_token(test_email, test_password, TENANT_ID)
    
    headers = {
        "Authorization": f"Bearer {access_token}",
        "X-Tenant-Id": TENANT_ID,
        "Content-Type": "application/json"
    }
    
    url = f"{BASE_URL}/sync/push"
    
    test_changes = [
        {
            "entity": "shg",
            "id": str(uuid.uuid4()),
            "operation": "update",
            "payload": {
                "name": "Updated SHG Name"
            }
        }
    ]
    client_sync_id = str(uuid.uuid4())
    
    payload = {
        "changes": test_changes,
        "clientSyncId": client_sync_id
    }
    
    response = requests.post(url, json=payload, headers=headers, timeout=TIMEOUT)
    
    assert response.status_code == 200, f"Expected status code 200, got {response.status_code}"
    response_json = response.json()
    
    assert "syncLogIds" in response_json, "Response missing 'syncLogIds'"
    assert isinstance(response_json["syncLogIds"], list), "'syncLogIds' should be a list"
    assert response_json.get("status") == "PENDING", f"Expected status 'PENDING', got {response_json.get('status')}"

postapisyncpush()
